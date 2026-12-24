/** Graph queries. `backlink` edges are annotations, not dependencies, so traversal skips them. */

const isDependency = (edge) => edge.type !== 'backlink';

/** Direct dependencies of a node, strongest first: { builtOn: [id], ledTo: [id] } */
export const getNeighbors = (edges, id) => {
  const deps = edges.filter(isDependency).sort((a, b) => (b.weight || 0) - (a.weight || 0));
  return {
    builtOn: deps.filter((e) => e.target === id).map((e) => e.source),
    ledTo: deps.filter((e) => e.source === id).map((e) => e.target),
  };
};

/** Shortest directed chain of ids from `from` to `to` (inclusive), or null when there is none. */
export const findPath = (edges, from, to) => {
  const next = new Map();
  edges.filter(isDependency).forEach((e) => {
    if (!next.has(e.source)) next.set(e.source, []);
    next.get(e.source).push(e.target);
  });

  const cameFrom = new Map([[from, null]]);
  const queue = [from];
  for (const id of queue) {
    if (id === to) {
      const path = [];
      for (let at = to; at !== null; at = cameFrom.get(at)) path.unshift(at);
      return path;
    }
    (next.get(id) || []).forEach((n) => {
      if (!cameFrom.has(n)) {
        cameFrom.set(n, id);
        queue.push(n);
      }
    });
  }
  return null;
};

export const edgeKey = (source, target) => `${source}>${target}`;

/** maxYear === null means the timeline is off; when it is on, undated nodes are hidden. */
export const isNodeVisible = (node, hiddenClusters, maxYear) =>
  !hiddenClusters.has(node.cluster) &&
  (maxYear === null || (node.year !== undefined && node.year <= maxYear));

/** The dated node before (-1) or after (1) the given one in time; the first in time if none is given. */
export const stepInTime = (nodes, id, step) => {
  const dated = nodes.filter((n) => n.year !== undefined).sort((a, b) => a.year - b.year);
  const index = dated.findIndex((n) => n.id === id);
  return index === -1 ? dated[0] : dated[index + step];
};

export const formatYear = (year) =>
  year < 0 ? `${Math.abs(year).toLocaleString()} BCE` : `${year} CE`;
