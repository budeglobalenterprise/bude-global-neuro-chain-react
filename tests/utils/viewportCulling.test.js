import { describe, it, expect } from 'vitest';
import {
  getViewCorrection,
  getVisibleNodes,
  getVisibleEdges,
  getLODSettings,
  SpatialHash,
} from '../../src/utils/viewportCulling';

describe('getViewCorrection', () => {
  const nodes = [{ x: 0, y: 0 }, { x: 100, y: 0 }];

  it('leaves the view alone while a node is well inside the screen', () => {
    expect(getViewCorrection(nodes, { x: 50, y: 0, zoom: 1 }, 1000, 800)).toEqual({ dx: 0, dy: 0 });
  });

  it('brings the nearest node back, whatever the direction or zoom', () => {
    for (const zoom of [0.15, 1, 4]) {
      for (const [x, y] of [[9000, 0], [-9000, 0], [0, 9000], [-9000, -9000]]) {
        const { dx, dy } = getViewCorrection(nodes, { x, y, zoom }, 1000, 800);
        const inside = nodes.some((n) =>
          Math.abs(n.x * zoom + x + dx) <= 350.001 && Math.abs(n.y * zoom + y + dy) <= 280.001);
        expect(inside).toBe(true);
      }
    }
  });

  it('keeps the edge of the network near the middle, corners included', () => {
    const ring = Array.from({ length: 60 }, (_, i) => ({ x: 1500 * Math.cos(i), y: 1500 * Math.sin(i) }));
    const { dx, dy } = getViewCorrection(ring, { x: 9000, y: 9000, zoom: 1 }, 1000, 800);
    expect(Math.hypot(9000 + dx, 9000 + dy)).toBeLessThan(1500 + 120 + 60);
  });

  it('keeps a node on screen in a gap inside the network', () => {
    const { dx } = getViewCorrection([{ x: -1000, y: 0 }, { x: 1000, y: 0 }], { x: 10, y: 0, zoom: 1 }, 1000, 800);
    expect(10 + dx).toBeCloseTo(650);
  });

  it('does nothing when no nodes are shown', () => {
    expect(getViewCorrection([], { x: 9000, y: 0, zoom: 1 }, 1000, 800)).toEqual({ dx: 0, dy: 0 });
  });
});

describe('getVisibleNodes', () => {
  const nodes = [
    { id: 'a', x: 0, y: 0, size: 10 },
    { id: 'b', x: 500, y: 500, size: 10 },
    { id: 'c', x: -500, y: -500, size: 10 },
    { id: 'd', x: 2000, y: 2000, size: 10 },
  ];

  it('should return nodes within viewport', () => {
    const camera = { x: 0, y: 0 };
    const zoom = 1;
    const width = 1000;
    const height = 800;

    const visible = getVisibleNodes(nodes, camera, zoom, width, height);
    
    // Centred camera, 200px margin: x in [-700, 700], y in [-600, 600]
    expect(visible.map(n => n.id)).toEqual(['a', 'b', 'c']);
  });

  it('should follow camera and zoom', () => {
    // World point (2000, 2000) centred at zoom 2
    const visible = getVisibleNodes(nodes, { x: -4000, y: -4000 }, 2, 1000, 800);
    expect(visible.map(n => n.id)).toEqual(['d']);
  });

  it('should return all nodes when zoomed out far', () => {
    const camera = { x: 0, y: 0 };
    const zoom = 0.1;
    const width = 1000;
    const height = 800;

    const visible = getVisibleNodes(nodes, camera, zoom, width, height);
    expect(visible.length).toBe(4);
  });
});

describe('getVisibleEdges', () => {
  const edges = [
    { source: 'a', target: 'b', type: 'forward' },
    { source: 'b', target: 'c', type: 'forward' },
    { source: 'c', target: 'd', type: 'forward' },
  ];

  it('should return edges where at least one endpoint is visible', () => {
    const visibleNodeIds = ['a', 'b'];
    const visible = getVisibleEdges(edges, visibleNodeIds);

    expect(visible.length).toBe(2);
    expect(visible[0].source).toBe('a');
    expect(visible[1].source).toBe('b');
  });

  it('should return no edges if no nodes visible', () => {
    const visibleNodeIds = [];
    const visible = getVisibleEdges(edges, visibleNodeIds);
    expect(visible.length).toBe(0);
  });
});

describe('getLODSettings', () => {
  it('should disable labels and glow at low zoom', () => {
    const lod = getLODSettings(0.3);
    expect(lod.renderLabels).toBe(false);
    expect(lod.renderGlow).toBe(false);
    expect(lod.renderPulses).toBe(false);
  });

  it('should enable glow but not labels at medium zoom', () => {
    const lod = getLODSettings(0.7);
    expect(lod.renderLabels).toBe(false);
    expect(lod.renderGlow).toBe(true);
    expect(lod.renderPulses).toBe(false);
  });

  it('should enable all features at high zoom', () => {
    const lod = getLODSettings(1.5);
    expect(lod.renderLabels).toBe(true);
    expect(lod.renderGlow).toBe(true);
    expect(lod.renderPulses).toBe(true);
  });
});

describe('SpatialHash', () => {
  const nodes = [
    { id: 'a', x: 50, y: 50, size: 10 },
    { id: 'b', x: 150, y: 150, size: 10 },
    { id: 'c', x: 500, y: 500, size: 10 },
  ];

  it('should build and query nodes correctly', () => {
    const hash = new SpatialHash(100);
    hash.build(nodes);

    // Query near node 'a'
    const nearby = hash.query(60, 60, 50);
    expect(nearby.length).toBeGreaterThanOrEqual(1);
    expect(nearby.some(n => n.id === 'a')).toBe(true);
  });

  it('should return empty array for distant queries', () => {
    const hash = new SpatialHash(100);
    hash.build(nodes);

    const farAway = hash.query(-1000, -1000, 50);
    expect(farAway.length).toBe(0);
  });

  it('should clear correctly', () => {
    const hash = new SpatialHash(100);
    hash.build(nodes);
    hash.clear();
    
    const nearby = hash.query(50, 50, 50);
    expect(nearby.length).toBe(0);
  });
});
