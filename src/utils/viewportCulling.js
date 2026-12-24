export const MIN_ZOOM = 0.15;
export const MAX_ZOOM = 4;

/**
 * Viewport culling - only render nodes visible in current viewport.
 * `camera` is the screen-pixel offset of the world origin from the canvas centre.
 */
export const getVisibleNodes = (nodes, camera, zoom, width, height, margin = 200) => {
  const left = (-width / 2 - camera.x - margin) / zoom;
  const right = (width / 2 - camera.x + margin) / zoom;
  const top = (-height / 2 - camera.y - margin) / zoom;
  const bottom = (height / 2 - camera.y + margin) / zoom;

  return nodes.filter(node =>
    node.x >= left && node.x <= right && node.y >= top && node.y <= bottom
  );
};

// 16 directions around the network: enough to follow its outline closely
const DIRECTIONS = Array.from({ length: 16 }, (_, i) => [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)]);

/**
 * How far the view must shift ({ dx, dy } in screen pixels) so the network never leaves the screen:
 * 1. the screen centre stays inside the network's outline, give or take 15% of the screen;
 * 2. at least one node is 15% clear of the screen edges, for gaps inside the outline.
 */
export const getViewCorrection = (nodes, { x, y, zoom }, width, height) => {
  if (!nodes.length) return { dx: 0, dy: 0 };
  let dx = 0;
  let dy = 0;

  const slack = Math.min(width, height) * 0.15;
  const edges = DIRECTIONS.map(([ux, uy]) => {
    let far = -Infinity;
    for (const node of nodes) far = Math.max(far, node.x * ux + node.y * uy);
    return far * zoom + slack;
  });
  // Fix the worst overshoot first, so the view comes straight back instead of sliding sideways
  for (let round = 0; round < 4; round++) {
    const beyond = DIRECTIONS.map(([ux, uy], i) => -((x + dx) * ux + (y + dy) * uy) - edges[i]);
    const worst = Math.max(...beyond);
    if (worst <= 0) break;
    const [ux, uy] = DIRECTIONS[beyond.indexOf(worst)];
    dx += ux * worst;
    dy += uy * worst;
  }

  const limitX = width * 0.35;
  const limitY = height * 0.35;
  let nearest = { dx: 0, dy: 0 };
  let nearestDist = Infinity;
  for (const node of nodes) {
    const sx = node.x * zoom + x + dx;
    const sy = node.y * zoom + y + dy;
    const nx = Math.max(-limitX, Math.min(limitX, sx)) - sx;
    const ny = Math.max(-limitY, Math.min(limitY, sy)) - sy;
    const dist = Math.hypot(nx, ny);
    if (dist < nearestDist) {
      nearest = { dx: nx, dy: ny };
      nearestDist = dist;
      if (dist === 0) break;
    }
  }
  return { dx: dx + nearest.dx, dy: dy + nearest.dy };
};

/**
 * Get visible edges (both endpoints must be visible or one endpoint visible)
 */
export const getVisibleEdges = (edges, visibleNodeIds) => {
  const visibleSet = new Set(visibleNodeIds);
  
  return edges.filter(edge => {
    return visibleSet.has(edge.source) || visibleSet.has(edge.target);
  });
};

/**
 * Level of Detail (LOD) - adjust rendering quality based on zoom level
 * OPTIMIZED for large datasets (715+ nodes, 1500+ edges)
 */
export const getLODSettings = (zoom) => {
  if (zoom < 0.3) {
    return {
      renderNodes: true,  // Show dots only
      renderEdges: false, // Hide all edges
      renderLabels: false,
      renderGlow: false,
      renderPulses: false,
      edgeWidth: 0,
      simplifiedNodes: true // Use simple circles
    };
  } else if (zoom < 0.6) {
    return {
      renderNodes: true,
      renderEdges: true,
      renderLabels: false,
      renderGlow: false,
      renderPulses: false,
      edgeWidth: 0.5,
      simplifiedNodes: true,
      maxEdges: 300 // Limit edge rendering
    };
  } else if (zoom < 1.2) {
    return {
      renderNodes: true,
      renderEdges: true,
      renderLabels: false,
      renderGlow: true,
      renderPulses: false,
      edgeWidth: 0.8,
      simplifiedNodes: false,
      maxEdges: 800
    };
  } else {
    return {
      renderNodes: true,
      renderEdges: true,
      renderLabels: true,
      renderGlow: true,
      renderPulses: true,
      edgeWidth: 1.2,
      simplifiedNodes: false,
      maxEdges: Infinity
    };
  }
};

/**
 * Spatial hash grid for fast proximity queries
 * Useful for hover detection with large node counts
 */
export class SpatialHash {
  constructor(cellSize = 100) {
    this.cellSize = cellSize;
    this.grid = new Map();
  }

  clear() {
    this.grid.clear();
  }

  insert(node) {
    const cellX = Math.floor(node.x / this.cellSize);
    const cellY = Math.floor(node.y / this.cellSize);
    const key = `${cellX},${cellY}`;

    if (!this.grid.has(key)) {
      this.grid.set(key, []);
    }
    this.grid.get(key).push(node);
  }

  query(x, y, radius) {
    const results = [];
    const cellRadius = Math.ceil(radius / this.cellSize);
    const centerX = Math.floor(x / this.cellSize);
    const centerY = Math.floor(y / this.cellSize);

    for (let dx = -cellRadius; dx <= cellRadius; dx++) {
      for (let dy = -cellRadius; dy <= cellRadius; dy++) {
        const key = `${centerX + dx},${centerY + dy}`;
        const cell = this.grid.get(key);
        if (cell) {
          results.push(...cell);
        }
      }
    }

    return results;
  }

  build(nodes) {
    this.clear();
    nodes.forEach(node => this.insert(node));
  }
}
