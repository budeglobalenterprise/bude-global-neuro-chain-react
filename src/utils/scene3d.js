/** Layout and camera maths for the 3D view. Pure functions, so they can be tested without a canvas. */

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const CLUSTER_RADIUS = 300; // distance of each cluster's centre from the middle of the scene
const FOCAL = 900; // camera distance at zoom 1, in world units
const NEAR = 60; // anything closer to the camera than this is not drawn
const SCENE_SIZE = 1000; // world units that fit the shorter side of the screen at zoom 1
const MAX_PITCH = 1.4; // stop short of the poles, where dragging sideways would spin the view

export const MIN_ZOOM_3D = 0.4;
export const MAX_ZOOM_3D = 4;
export const HOME = { yaw: 0.5, pitch: 0.35, zoom: 1, x: 0, y: 0, z: 0 };

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const clampZoom3D = (zoom) => clamp(zoom, MIN_ZOOM_3D, MAX_ZOOM_3D);

/** Point `i` of `count` spread evenly over a unit sphere. */
const onSphere = (i, count) => {
  const y = 1 - (2 * (i + 0.5)) / count;
  const r = Math.sqrt(1 - y * y);
  return { x: Math.cos(i * GOLDEN) * r, y, z: Math.sin(i * GOLDEN) * r };
};

/**
 * Place every node in space: one cloud per cluster, with linked nodes pulled together.
 * The same data always gives the same layout. Returns Map(id -> { x, y, z }).
 * ponytail: O(n²) per step, about a quarter of a second for 700 nodes; use an octree or a worker past ~2,000.
 */
export function layout3D(nodes, edges, steps = 40) {
  const clusters = [...new Set(nodes.map((n) => n.cluster))].sort();
  const members = new Map(clusters.map((c) => [c, nodes.filter((n) => n.cluster === c)]));
  const points = new Map();

  clusters.forEach((cluster, c) => {
    const dir = onSphere(c, clusters.length);
    const home = { x: dir.x * CLUSTER_RADIUS, y: dir.y * CLUSTER_RADIUS, z: dir.z * CLUSTER_RADIUS };
    const group = members.get(cluster);
    group.forEach((node, i) => {
      const d = onSphere(i, group.length);
      const r = 24 * Math.cbrt(i + 1); // fills the cloud, not only its surface
      points.set(node.id, {
        x: home.x + d.x * r, y: home.y + d.y * r, z: home.z + d.z * r,
        home, size: node.size || 10, vx: 0, vy: 0, vz: 0
      });
    });
  });

  const all = [...points.values()];
  const links = edges.map((e) => [points.get(e.source), points.get(e.target)]).filter(([a, b]) => a && b);

  for (let step = 0; step < steps; step++) {
    const heat = 1 - step / steps;
    for (let i = 0; i < all.length; i++) {
      const a = all[i];
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const dz = a.z - b.z;
        const distSq = dx * dx + dy * dy + dz * dz + 1;
        if (distSq > 14400) continue;
        const push = (1200 * heat) / (distSq * Math.sqrt(distSq));
        a.vx += dx * push; a.vy += dy * push; a.vz += dz * push;
        b.vx -= dx * push; b.vy -= dy * push; b.vz -= dz * push;
      }
      a.vx += (a.home.x - a.x) * 0.02 * heat;
      a.vy += (a.home.y - a.y) * 0.02 * heat;
      a.vz += (a.home.z - a.z) * 0.02 * heat;
    }
    links.forEach(([a, b]) => {
      const pull = 0.003 * heat;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      a.vx += dx * pull; a.vy += dy * pull; a.vz += dz * pull;
      b.vx -= dx * pull; b.vy -= dy * pull; b.vz -= dz * pull;
    });
    all.forEach((p) => {
      p.vx *= 0.8; p.vy *= 0.8; p.vz *= 0.8;
      p.x += p.vx; p.y += p.vy; p.z += p.vz;
    });
  }

  return new Map([...points].map(([id, { x, y, z }]) => [id, { x, y, z }]));
}

/** Returns project(point) -> { x, y, scale, depth } in screen pixels, or null when behind the camera. */
export function createProjector(camera, width, height) {
  const sinYaw = Math.sin(camera.yaw);
  const cosYaw = Math.cos(camera.yaw);
  const sinPitch = Math.sin(camera.pitch);
  const cosPitch = Math.cos(camera.pitch);
  const distance = FOCAL / camera.zoom;
  const fit = Math.min(width, height) / SCENE_SIZE;

  return (point) => {
    const dx = point.x - camera.x;
    const dy = point.y - camera.y;
    const dz = point.z - camera.z;
    const rx = dx * cosYaw - dz * sinYaw;
    const away = dx * sinYaw + dz * cosYaw;
    const ry = dy * cosPitch - away * sinPitch;
    const depth = dy * sinPitch + away * cosPitch + distance;
    if (depth < NEAR) return null;
    const scale = (fit * FOCAL) / depth;
    return { x: width / 2 + rx * scale, y: height / 2 + ry * scale, scale, depth };
  };
}

/** Opacity from distance: near things are solid, far things fade into the background. */
export const fog = (depth, zoom) => clamp(1 - (depth - FOCAL / zoom + 150) / 900, 0.22, 1);

/** Turn the camera around its target by a drag of (dx, dy) pixels. */
export const orbit = (camera, dx, dy) => {
  camera.yaw += dx * 0.005;
  camera.pitch = clamp(camera.pitch + dy * 0.005, -MAX_PITCH, MAX_PITCH);
};

/** Slide the camera's target so the scene follows a drag of (dx, dy) pixels. */
export const slide = (camera, dx, dy, width, height) => {
  const scale = (Math.min(width, height) / SCENE_SIZE) * camera.zoom;
  const right = dx / scale;
  const down = dy / scale;
  const sinPitch = Math.sin(camera.pitch);
  camera.x -= right * Math.cos(camera.yaw) - down * sinPitch * Math.sin(camera.yaw);
  camera.y -= down * Math.cos(camera.pitch);
  camera.z -= -right * Math.sin(camera.yaw) - down * sinPitch * Math.cos(camera.yaw);
};

/**
 * Pull the camera's target back until some point is near it, so the view can't be moved off the scene.
 * Within 400 / zoom of the target, a point is on screen from every angle; 200 keeps it clear of the toolbar.
 */
export const keepNear = (camera, points) => {
  let nearest = null;
  let best = Infinity;
  points.forEach((p) => {
    const distance = Math.hypot(p.x - camera.x, p.y - camera.y, p.z - camera.z);
    if (distance < best) { best = distance; nearest = p; }
  });
  const limit = Math.min(200, 400 / camera.zoom);
  if (!nearest || best <= limit) return;
  ['x', 'y', 'z'].forEach((k) => { camera[k] = nearest[k] + (camera[k] - nearest[k]) * (limit / best); });
};

/** Centre of some points, and the zoom at which they all fit. */
export function frame(points) {
  const centre = { x: 0, y: 0, z: 0 };
  points.forEach((p) => ['x', 'y', 'z'].forEach((k) => { centre[k] += p[k] / points.length; }));
  const radius = Math.max(...points.map((p) => Math.hypot(p.x - centre.x, p.y - centre.y, p.z - centre.z)));
  return { ...centre, zoom: clamp(300 / (radius + 1), 0.6, 2) };
}
