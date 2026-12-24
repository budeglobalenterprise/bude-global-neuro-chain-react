import { describe, it, expect } from 'vitest';
import { buildSVG, generateShareLink, parseShareLink } from '../../src/utils/exportHelpers';

const nodes = [
  { id: 'fire', label: 'Fire & <Light>', cluster: 'fire', x: 0, y: 0, size: 20 },
  { id: 'crispr', label: 'CRISPR', cluster: 'bio', x: 50, y: 50, size: 20 },
];
const searchOf = (link) => new URL(link).search;

describe('share links', () => {
  it('round-trips a selected node, year, zoom and the 3D view', () => {
    const link = generateShareLink({ nodeId: 'fire', year: -3000, zoom: 1.5, view3d: true });
    expect(parseShareLink(searchOf(link), nodes)).toEqual({
      nodeId: 'fire', from: null, to: null, year: -3000, zoom: 1.5, view3d: true,
    });
  });

  it('round-trips a path, which wins over the selected node', () => {
    const link = generateShareLink({ nodeId: 'fire', from: 'fire', to: 'crispr', year: null, zoom: 1 });
    expect(parseShareLink(searchOf(link), nodes)).toMatchObject({ nodeId: null, from: 'fire', to: 'crispr', year: null });
  });

  it('ignores unknown ids and bad numbers, and clamps zoom', () => {
    expect(parseShareLink('?node=nope&year=abc&z=999', nodes)).toMatchObject({ nodeId: null, year: null, zoom: 4 });
    expect(parseShareLink('', nodes)).toEqual({ nodeId: null, from: null, to: null, year: null, zoom: null, view3d: false });
  });
});

describe('buildSVG', () => {
  it('produces well-formed SVG with escaped labels', () => {
    const svg = buildSVG(nodes, [{ source: 'fire', target: 'crispr', type: 'forward' }], { fire: { color: '#f00' } });
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.querySelectorAll('circle')).toHaveLength(2);
    expect(doc.querySelectorAll('line')).toHaveLength(1);
    expect(doc.querySelector('text').textContent).toBe('Fire & <Light>');
  });
});
