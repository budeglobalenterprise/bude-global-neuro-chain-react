import { describe, it, expect } from 'vitest';
import { findPath, formatYear, getNeighbors, isNodeVisible, stepInTime } from '../../src/utils/graph';

const edge = (source, target, type = 'forward', weight = 5) => ({ source, target, type, weight });
const edges = [
  edge('a', 'b'), edge('b', 'c'), edge('c', 'a'), // cycle
  edge('c', 'd', 'accelerates', 9), edge('a', 'x'), edge('x', 'y'), edge('y', 'd'),
  edge('d', 'z', 'backlink'),
];

describe('findPath', () => {
  it('finds a shortest path through a cyclic graph', () => {
    expect(findPath(edges, 'a', 'd')).toHaveLength(4);
    expect(findPath(edges, 'b', 'd')).toEqual(['b', 'c', 'd']);
  });
  it('returns null when only a backlink or the reverse direction connects them', () => {
    expect(findPath(edges, 'd', 'z')).toBeNull();
    expect(findPath(edges, 'd', 'a')).toBeNull();
  });
  it('handles the same start and end', () => {
    expect(findPath(edges, 'a', 'a')).toEqual(['a']);
  });
});

it('getNeighbors lists direct links strongest first, without backlinks', () => {
  expect(getNeighbors(edges, 'c')).toEqual({ builtOn: ['b'], ledTo: ['d', 'a'] });
  expect(getNeighbors(edges, 'z')).toEqual({ builtOn: [], ledTo: [] });
});

it('isNodeVisible applies cluster and timeline filters', () => {
  const none = new Set();
  expect(isNodeVisible({ cluster: 'bio', year: 2000 }, none, 1999)).toBe(false);
  expect(isNodeVisible({ cluster: 'bio', year: 1999 }, none, 1999)).toBe(true);
  expect(isNodeVisible({ cluster: 'bio' }, none, null)).toBe(true);
  expect(isNodeVisible({ cluster: 'bio' }, none, 2020)).toBe(false);
  expect(isNodeVisible({ cluster: 'bio', year: 1 }, new Set(['bio']), null)).toBe(false);
});

it('formatYear', () => {
  expect(formatYear(-400000)).toBe(`${(400000).toLocaleString()} BCE`);
  expect(formatYear(1947)).toBe('1947 CE');
});

describe('stepInTime', () => {
  const nodes = [{ id: 'web', year: 1989 }, { id: 'myth' }, { id: 'fire', year: -400000 }, { id: 'print', year: 1440 }];

  it('walks dated nodes in order and stops at both ends', () => {
    expect(stepInTime(nodes, null, 1).id).toBe('fire');
    expect(stepInTime(nodes, 'fire', 1).id).toBe('print');
    expect(stepInTime(nodes, 'web', -1).id).toBe('print');
    expect(stepInTime(nodes, 'web', 1)).toBeUndefined();
    expect(stepInTime(nodes, 'fire', -1)).toBeUndefined();
  });
});
