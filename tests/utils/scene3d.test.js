import { describe, it, expect } from 'vitest';
import nodes from '../../src/data/nodes.json';
import edges from '../../src/data/edges.json';
import { HOME, createProjector, frame, layout3D, orbit, slide } from '../../src/utils/scene3d';

const flat = { yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0, z: 0 };

describe('layout3D', () => {
  const points = layout3D(nodes, edges);

  it('gives every node a finite place and really uses all three axes', () => {
    expect(points.size).toBe(nodes.length);
    ['x', 'y', 'z'].forEach((axis) => {
      const values = [...points.values()].map((p) => p[axis]);
      expect(values.every(Number.isFinite)).toBe(true);
      expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(400);
    });
  });

  it('gives the same layout every time and copes with missing nodes', () => {
    expect(layout3D(nodes, edges).get('fire')).toEqual(points.get('fire'));
    expect(layout3D([{ id: 'a', cluster: 'x', size: 10 }], [{ source: 'a', target: 'gone' }]).size).toBe(1);
    expect(layout3D([], []).size).toBe(0);
  });
});

describe('camera', () => {
  it('draws nearer things larger and hides what is behind the camera', () => {
    const project = createProjector(flat, 1000, 1000);
    expect(project({ x: 0, y: 0, z: 0 })).toMatchObject({ x: 500, y: 500, scale: 1 });
    expect(project({ x: 0, y: 0, z: -300 }).scale).toBeGreaterThan(project({ x: 0, y: 0, z: 300 }).scale);
    expect(project({ x: 0, y: 0, z: -2000 })).toBeNull();
  });

  it('turns so the near side follows the drag, and stops before the poles', () => {
    const camera = { ...flat };
    orbit(camera, 20, 20);
    const near = createProjector(camera, 1000, 1000)({ x: 0, y: 0, z: -300 });
    expect(near.x).toBeGreaterThan(500);
    expect(near.y).toBeGreaterThan(500);
    orbit(camera, 0, 1e6);
    expect(Math.abs(camera.pitch)).toBeLessThan(Math.PI / 2);
  });

  it('slides the scene with the pointer from any angle', () => {
    const camera = { ...HOME, zoom: 2 };
    slide(camera, 40, -25, 1000, 800);
    const middle = createProjector(camera, 1000, 800)({ x: 0, y: 0, z: 0 });
    expect(middle.x).toBeCloseTo(540, 0);
    expect(middle.y).toBeCloseTo(375, 0);
  });

  it('frames points around their centre', () => {
    expect(frame([{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }])).toMatchObject({ x: 50, y: 0, z: 0, zoom: 2 });
  });
});
