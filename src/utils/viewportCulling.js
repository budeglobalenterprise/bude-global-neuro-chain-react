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
