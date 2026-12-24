/**
 * Air controls: the air mouse and the motion patterns (swipe, circle).
 * Pure logic on MediaPipe hand landmarks, so it runs in the worker and in tests.
 */

const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_MCP = 5;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;
const PINKY_MCP = 17;
const FOLDED_FINGERS = [[12, 10], [16, 14], [20, 18]]; // middle, ring, pinky: [tip, pip]

const CURSOR_GRACE_MS = 400; // keep the cursor through a few badly recognised frames
const RELEASE_MS = 90; // one bad frame must not end a drag and start a click
const CIRCLE_MS = 1600;
const MIN_CIRCLE_POINTS = 8;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y); // depth is too noisy to use

const handSize = (lm) => Math.max(dist(lm[WRIST], lm[MIDDLE_MCP]), dist(lm[INDEX_MCP], lm[PINKY_MCP]), 1e-6);

/** Index finger out, the other three folded, in any direction */
export const isPointing = (lm) =>
  dist(lm[INDEX_TIP], lm[WRIST]) > dist(lm[6], lm[WRIST]) * 1.1 &&
  FOLDED_FINGERS.every(([tip, pip]) => dist(lm[tip], lm[WRIST]) < dist(lm[pip], lm[WRIST]));

/** Thumb-to-index gap in hand sizes; Infinity for a fist, where the tips also sit close together */
export const pinchGap = (lm) =>
  dist(lm[INDEX_TIP], lm[WRIST]) > dist(lm[INDEX_MCP], lm[WRIST]) * 1.05
    ? dist(lm[THUMB_TIP], lm[INDEX_TIP]) / handSize(lm)
    : Infinity;

/** True when the latest points close a round loop */
export const isCircle = (points, minRadius) => {
  // ponytail: tries every start point; at most ~40 points at 24 fps
  for (let start = points.length - MIN_CIRCLE_POINTS; start >= 0; start -= 1) {
    const loop = points.slice(start);
    const cx = loop.reduce((sum, p) => sum + p.x, 0) / loop.length;
    const cy = loop.reduce((sum, p) => sum + p.y, 0) / loop.length;
    const radii = loop.map((p) => Math.hypot(p.x - cx, p.y - cy));
    const radius = radii.reduce((sum, r) => sum + r, 0) / radii.length;
    if (radius < minRadius) continue;
    const spread = Math.sqrt(radii.reduce((sum, r) => sum + (r - radius) ** 2, 0) / radii.length);
    if (spread > radius * 0.3) continue;
    let turned = 0;
    for (let i = 1; i < loop.length; i += 1) {
      const step = Math.atan2(loop[i].y - cy, loop[i].x - cx) - Math.atan2(loop[i - 1].y - cy, loop[i - 1].x - cx);
      turned += Math.atan2(Math.sin(step), Math.cos(step));
    }
    if (Math.abs(turned) > (330 * Math.PI) / 180) return true;
  }
  return false;
};

/**
 * @param {Object} config - gestureConfig.airControls
 * @param {{update: Function, reset: Function}} filter - smooths the cursor position
 */
export const createAirControls = (config, filter) => {
  let cursorSeenAt = -Infinity;
  let cursor = null;
  let down = false;
  let pinchedAt = -Infinity;
  let tipTrail = [];
  let palmTrail = [];
  let handSeenAt = -Infinity;
  let handArrivedAt = 0;
  let openPalmAt = -Infinity;
  let quietUntil = 0; // no new pattern until then, e.g. while the hand swings back

  const dropCursor = () => {
    cursor = null;
    down = false;
    tipTrail = [];
    filter.reset();
  };

  const fire = (pattern, now) => {
    tipTrail = [];
    palmTrail = [];
    quietUntil = now + config.patternCooldown;
    return pattern;
  };

  const trackSwipe = (hands, now) => {
    if (hands.length !== 1) {
      if (hands.length > 1) palmTrail = [];
      return null;
    }
    const [{ landmarks, gesture }] = hands;
    if (gesture === 'Open_Palm') openPalmAt = now;
    // A hand moving into the picture is not a swipe
    if (now < quietUntil || now - handArrivedAt < 250) return null;
    const palm = { x: 1 - landmarks[MIDDLE_MCP].x, y: landmarks[MIDDLE_MCP].y, t: now };
    palmTrail = [...palmTrail.filter((p) => now - p.t <= config.swipeMs), palm];
    if (now - openPalmAt > config.swipeMs) return null;
    const from = palmTrail.find(
      (p) => Math.abs(palm.x - p.x) > config.swipeDistance && Math.abs(palm.y - p.y) < Math.abs(palm.x - p.x) * 0.5,
    );
    if (!from) return null;
    return fire(palm.x < from.x ? 'SWIPE_LEFT' : 'SWIPE_RIGHT', now);
  };

  /**
   * @param {{landmarks: Object[], gesture: string}[]} hands
   * @param {number} now - milliseconds
   * @returns {{cursor: {x: number, y: number, down: boolean}|null, pattern: string|null}}
   */
  const update = (hands, now) => {
    if (hands.length) {
      if (now - handSeenAt > 250) handArrivedAt = now;
      handSeenAt = now;
    }

    const pinchLimit = down ? config.pinchRelease : config.pinchPress;
    const pinching = cursor && hands.find((h) => pinchGap(h.landmarks) < pinchLimit);
    if (pinching) pinchedAt = now;
    const pressed = Boolean(pinching) || (down && now - pinchedAt < RELEASE_MS);
    const hand = pinching || hands.find((h) => h.gesture === 'Pointing_Up' || isPointing(h.landmarks));

    if (!hand) {
      if (cursor && now - cursorSeenAt > CURSOR_GRACE_MS) dropCursor();
      // An open hand lets go now, not after the grace time. A lost hand keeps its state and never clicks.
      if (hands.length) down = pressed;
      if (cursor) return { cursor: { ...cursor, down }, pattern: null };
      return { cursor: null, pattern: trackSwipe(hands, now) };
    }

    cursorSeenAt = now;
    down = pressed;
    palmTrail = [];
    // The knuckle steers: the fingertip would jump off the target during a pinch
    const knuckle = hand.landmarks[INDEX_MCP];
    const { left, right, top, bottom } = config.reach;
    const spot = filter.update(
      { x: (1 - knuckle.x - left) / (right - left), y: (knuckle.y - top) / (bottom - top) },
      1,
      now,
    );
    cursor = { x: clamp01(spot.x), y: clamp01(spot.y) };

    let pattern = null;
    if (down || now < quietUntil) {
      tipTrail = [];
    } else {
      const tip = hand.landmarks[INDEX_TIP];
      tipTrail = [...tipTrail.filter((p) => now - p.t <= CIRCLE_MS), { x: tip.x, y: tip.y, t: now }];
      if (isCircle(tipTrail, config.circleRadius)) pattern = fire('CIRCLE', now);
    }
    return { cursor: { ...cursor, down }, pattern };
  };

  return { update };
};
