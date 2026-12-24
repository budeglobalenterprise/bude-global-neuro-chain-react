import { beforeEach, describe, expect, it } from 'vitest';
import { createAirControls } from '../../src/gesture/airControls.js';
import { gestureConfig } from '../../src/config/gesture.js';
import { fist, open, pinch, pointing } from './hands.js';

const FRAME = 42; // 24 fps
let air;
let now;
const show = (...hands) => air.update(hands, (now += FRAME));
const repeat = (n, make) => Array.from({ length: n }, (_, i) => show(make(i)));
const patterns = (results) => results.map((r) => r.pattern).filter(Boolean);

beforeEach(() => {
  now = 1000;
  air = createAirControls(gestureConfig.airControls, { update: (p) => p, reset: () => {} });
});

describe('air mouse', () => {
  it('follows the pointing hand, mirrored, and reaches every edge', () => {
    const left = show(pointing(0.9, 0.35)).cursor;
    const right = show(pointing(0.2, 0.99)).cursor;
    expect(left).toEqual({ x: 0, y: 0, down: false });
    expect(right).toEqual({ x: 1, y: 1, down: false });
  });

  it('presses and releases on a pinch without moving the cursor', () => {
    const before = show(pointing(0.5, 0.7)).cursor;
    const pressed = show(pinch(0.5, 0.7)).cursor;
    expect(pressed).toEqual({ ...before, down: true });
    const after = repeat(3, () => pointing(0.5, 0.7));
    expect(after.at(-1).cursor.down).toBe(false);
  });

  it('keeps a press through one bad frame', () => {
    show(pointing(0.5, 0.7));
    show(pinch(0.5, 0.7));
    expect(show(open(0.5, 0.7)).cursor.down).toBe(true);
    expect(show(pinch(0.5, 0.7)).cursor.down).toBe(true);
  });

  it('ignores a pinch that did not start from pointing', () => {
    // Pinch hands have a folded middle finger, so clear the pointing pose too
    const okSign = open(0.5, 0.7);
    okSign.gesture = 'None';
    okSign.landmarks[4] = { ...okSign.landmarks[8] };
    expect(show(okSign).cursor).toBeNull();
  });

  it('never presses for a fist, and gives way to it', () => {
    show(pointing(0.5, 0.7));
    const results = repeat(12, () => fist(0.5, 0.7));
    expect(results.some((r) => r.cursor?.down)).toBe(false);
    expect(results.at(-1).cursor).toBeNull();
  });

  it('disappears soon after the hand is gone', () => {
    show(pointing(0.5, 0.7));
    expect(show().cursor).not.toBeNull();
    now += 500;
    expect(show().cursor).toBeNull();
  });
});

describe('patterns', () => {
  const settle = () => repeat(8, () => open(0.75, 0.7));

  it('recognises a sweep once, in the direction the user sees', () => {
    settle();
    // Camera x falls as the hand moves to the user's right
    expect(patterns(repeat(6, (i) => open(0.75 - i * 0.09, 0.7)))).toEqual(['SWIPE_RIGHT']);
  });

  it('ignores the hand swinging back', () => {
    settle();
    repeat(6, (i) => open(0.75 - i * 0.09, 0.7));
    expect(patterns(repeat(6, (i) => open(0.3 + i * 0.09, 0.7)))).toEqual([]);
  });

  it.each([
    ['slow panning', (i) => open(0.75 - i * 0.02, 0.7)],
    ['a vertical move', (i) => open(0.75, 0.9 - i * 0.09)],
  ])('ignores %s', (_, make) => {
    settle();
    expect(patterns(repeat(8, make))).toEqual([]);
  });

  it('ignores a hand entering the picture', () => {
    expect(patterns(repeat(6, (i) => open(0.9 - i * 0.09, 0.7)))).toEqual([]);
  });

  it.each([1, -1])('recognises a circle in either direction (%i)', (turn) => {
    const draw = (i) => pointing(0.5 + 0.09 * Math.cos((turn * i * Math.PI) / 12), 0.7 + 0.09 * Math.sin((turn * i * Math.PI) / 12));
    expect(patterns(repeat(26, draw))).toEqual(['CIRCLE']);
  });

  it.each([
    ['holding still', (i) => pointing(0.5 + (i % 2) * 0.004, 0.7)],
    ['moving across', (i) => pointing(0.8 - i * 0.015, 0.7)],
    ['back and forth', (i) => pointing(0.5 + 0.15 * Math.sin(i / 4), 0.7)],
    ['half a circle', (i) => pointing(0.5 + 0.09 * Math.cos((i * Math.PI) / 40), 0.7 + 0.09 * Math.sin((i * Math.PI) / 40))],
  ])('sees no circle when %s', (_, make) => {
    expect(patterns(repeat(38, make))).toEqual([]);
  });
});
