import { MIN_ZOOM, MAX_ZOOM } from './viewportCulling';

/**
 * Export canvas to PNG image
 */
export const exportToPNG = (canvasRef, filename = 'neuro-chain.png') => {
  if (!canvasRef.current) return;
  
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvasRef.current.toDataURL('image/png');
  link.click();
};

const escapeXML = (text) =>
  String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Build an SVG document from graph data
 */
export const buildSVG = (nodes, edges, clusters) => {
  const byId = new Map(nodes.map(n => [n.id, n]));

  // Calculate bounds
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  
  nodes.forEach(node => {
    minX = Math.min(minX, node.x - node.size);
    maxX = Math.max(maxX, node.x + node.size);
    minY = Math.min(minY, node.y - node.size);
    maxY = Math.max(maxY, node.y + node.size);
  });

  const padding = 100;
  const width = maxX - minX + padding * 2;
  const height = maxY - minY + padding * 2;
  const offsetX = -minX + padding;
  const offsetY = -minY + padding;

  // Build SVG
  let svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <style>
      .node { stroke-width: 2; }
      .edge { stroke-width: 1; fill: none; }
      .label { font-family: 'JetBrains Mono', monospace; font-size: 10px; fill: #e8e6e3; text-anchor: middle; }
    </style>
  </defs>
  <rect width="100%" height="100%" fill="#0a0a0f"/>
`;

  // Draw edges
  edges.forEach(edge => {
    const source = byId.get(edge.source);
    const target = byId.get(edge.target);
    if (!source || !target) return;

    const color = escapeXML(clusters[source.cluster]?.color || '#666666');
    
    svg += `  <line x1="${source.x + offsetX}" y1="${source.y + offsetY}" 
                 x2="${target.x + offsetX}" y2="${target.y + offsetY}" 
                 class="edge" stroke="${color}" opacity="0.4" 
                 stroke-dasharray="${edge.type === 'backlink' ? '4,4' : '0'}"/>\n`;
  });

  // Draw nodes
  nodes.forEach(node => {
    const color = escapeXML(clusters[node.cluster]?.color || '#666');
    svg += `  <circle cx="${node.x + offsetX}" cy="${node.y + offsetY}" 
                    r="${node.size}" class="node" fill="${color}" stroke="${color}" opacity="0.8"/>\n`;
    if (node.size > 12) {
      svg += `  <text x="${node.x + offsetX}" y="${node.y + offsetY + node.size + 12}" class="label">${escapeXML(node.label)}</text>\n`;
    }
  });

  return svg + '</svg>';
};

/**
 * Download graph data as SVG
 */
export const exportToSVG = (nodes, edges, clusters, filename = 'neuro-chain.svg') => {
  const blob = new Blob([buildSVG(nodes, edges, clusters)], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  URL.revokeObjectURL(url);
};

/**
 * Shareable link that restores a selected node, a path, the timeline year, the zoom and the 3D view
 */
export const generateShareLink = ({ nodeId, from, to, year, zoom, view3d }) => {
  const params = new URLSearchParams();
  if (from && to) {
    params.set('from', from);
    params.set('to', to);
  } else if (nodeId) {
    params.set('node', nodeId);
  }
  if (year !== null && year !== undefined) params.set('year', year);
  if (zoom) params.set('z', zoom.toFixed(2));
  if (view3d) params.set('view', '3d');

  return `${window.location.origin}${window.location.pathname}?${params}`;
};

const numberOrNull = (value) =>
  value !== null && value !== '' && Number.isFinite(Number(value)) ? Number(value) : null;

/**
 * Parse a share link. Ids that aren't in `nodes` are dropped; zoom is clamped.
 */
export const parseShareLink = (search, nodes) => {
  const params = new URLSearchParams(search);
  const known = new Set(nodes.map(n => n.id));
  const id = (key) => (known.has(params.get(key)) ? params.get(key) : null);
  const zoom = numberOrNull(params.get('z'));

  return {
    nodeId: id('node'),
    from: id('from'),
    to: id('to'),
    year: numberOrNull(params.get('year')),
    zoom: zoom === null ? null : Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom)),
    view3d: params.get('view') === '3d',
  };
};
