/** Made-up MediaPipe hands (21 landmarks, wrist down, fingers up) for tests. x and y place the wrist. */
const FINGERS = { index: [5, -0.05], middle: [9, -0.015], ring: [13, 0.02], pinky: [17, 0.05] };

const hand = (x, y, extended, thumb) => {
  const lm = Array.from({ length: 21 }, () => ({ x, y, z: 0 }));
  Object.entries(FINGERS).forEach(([name, [mcp, dx]]) => {
    const tips = extended.includes(name) ? [0.15, 0.21, 0.25, 0.29] : [0.15, 0.18, 0.14, 0.11];
    tips.forEach((up, i) => { lm[mcp + i] = { x: x + dx, y: y - up, z: 0 }; });
  });
  lm[4] = { x: x + thumb[0], y: y + thumb[1], z: 0 };
  return lm;
};

export const pointing = (x, y) => ({ gesture: 'Pointing_Up', landmarks: hand(x, y, ['index'], [-0.03, -0.12]) });
export const pinch = (x, y) => {
  const landmarks = hand(x, y, ['index'], [-0.07, -0.21]);
  landmarks[8] = { x: x - 0.06, y: y - 0.21, z: 0 };
  return { gesture: 'None', landmarks };
};
export const open = (x, y) => ({
  gesture: 'Open_Palm', landmarks: hand(x, y, ['index', 'middle', 'ring', 'pinky'], [-0.12, -0.12])
});
export const fist = (x, y) => ({ gesture: 'Closed_Fist', landmarks: hand(x, y, [], [-0.05, -0.12]) });
