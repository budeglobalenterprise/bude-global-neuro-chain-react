import React, { useRef, useEffect, useLayoutEffect, useState, useMemo } from 'react';
import styles from '../styles/components/CanvasNetwork.module.css';
import { getLODSettings, getViewCorrection, getVisibleNodes, SpatialHash, MIN_ZOOM, MAX_ZOOM } from '../utils/viewportCulling';
import { edgeKey, isNodeVisible } from '../utils/graph';
import { soundManager } from '../utils/SoundManager';
import { resolveTheme } from '../config/themes';
import { useGestureIntents } from '../hooks/useGestureIntents';
import { INTENTS } from '../gesture/types.js';
import { setGesturePlatform, syncGestureZoom } from '../config/featureRegistry';

const REPULSION_RADIUS = 400;
const SPRING_LENGTH = 120;
const DAMPING = 0.85;
// Force layouts this dense never come fully to rest, so forces cool down and physics then sleeps
const COOLING = 0.99; // per frame: ~460 frames from hot to asleep
const MIN_HEAT = 0.01;
const VIEW_BROADCAST_MS = 100; // how often React (minimap, share link) hears about the view
const CLICK_SLOP = 5; // px a pointer may travel and still count as a click

const clampZoom = (z) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
const withAlpha = (hex, alpha) => hex + Math.round(255 * alpha).toString(16).padStart(2, '0');

/** Advance the layout one step; `heat` (0..1) scales every force. */
function stepPhysics({ nodes, edges, nodeMap, clusters, theme, hash, heat }) {
  const layout = theme.layout || 'force';

  if (layout === 'force') {
    const repulsion = (theme.physics?.repulsion || 1000) * heat;
    const spring = (theme.physics?.spring || 0.05) * heat;
    const gravity = (theme.physics?.centerGravity ?? 0.01) * heat;
    hash.build(nodes);

    nodes.forEach((a) => {
      hash.query(a.x, a.y, REPULSION_RADIUS).forEach((b) => {
        if (a === b) return;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const distSq = dx * dx + dy * dy + 0.1;
        if (distSq < REPULSION_RADIUS * REPULSION_RADIUS) {
          const push = repulsion / (distSq * Math.sqrt(distSq));
          a.vx += dx * push;
          a.vy += dy * push;
        }
      });
      a.vx -= a.x * gravity;
      a.vy -= a.y * gravity;
    });

    edges.forEach((edge) => {
      const s = nodeMap.get(edge.source);
      const t = nodeMap.get(edge.target);
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const pull = ((dist - SPRING_LENGTH) * spring) / dist;
      s.vx += dx * pull;
      s.vy += dy * pull;
      t.vx -= dx * pull;
      t.vy -= dy * pull;
    });
  } else {
    const cols = Math.ceil(Math.sqrt(nodes.length * 1.5));
    const rings = Object.keys(clusters);
    nodes.forEach((node, index) => {
      let tx, ty;
      if (layout === 'grid') {
        tx = ((index % cols) - cols / 2) * 150;
        ty = (Math.floor(index / cols) - cols / 2) * 150;
      } else {
        const ring = rings.indexOf(node.cluster);
        const radius = 200 + (ring === -1 ? rings.length : ring) * 150;
        const hashSum = [...node.id].reduce((sum, c) => sum + c.charCodeAt(0), 0);
        const angle = (hashSum % 360) * (Math.PI / 180);
        tx = Math.cos(angle) * radius;
        ty = Math.sin(angle) * radius;
      }
      node.vx += (tx - node.x) * 0.05 * heat;
      node.vy += (ty - node.y) * 0.05 * heat;
    });
  }

  nodes.forEach((node) => {
    if (node.isDragging) {
      node.vx = 0;
      node.vy = 0;
      return;
    }
    node.vx *= DAMPING;
    node.vy *= DAMPING;
    const speed = Math.sqrt(node.vx * node.vx + node.vy * node.vy);
    if (speed > 50) {
      node.vx *= 50 / speed;
      node.vy *= 50 / speed;
    }
    node.x += node.vx;
    node.y += node.vy;
  });
}

/**
 * The view (pan/zoom) lives in refs and one long-lived animation loop reads everything through
 * `latest`, so moving the camera never re-renders React or restarts the layout.
 *
 * `focus` is a camera request; pass a new object to trigger one:
 *   { nodeId } | { nodeIds } | { cluster } | { x, y } (world), each with optional zoom | { dx, dy } (screen nudge)
 */
const CanvasNetwork = React.memo(({
  data,
  hoveredNode,
  setHoveredNode,
  setMousePos,
  animating,
  focus,
  canvasRef,
  onNodeClick,
  onResetView,
  onTogglePause,
  onViewChange,
  viewSettings,
  searchState,
  hiddenClusters,
  maxYear = null,
  highlight = null,
  reducedMotion = false,
  gesturesEnabled = false
}) => {
  const [isDragging, setIsDragging] = useState(false); // cursor style only

  // One set of simulated nodes per dataset; filters only change what is drawn.
  const nodes = useMemo(
    () => data.nodes.map((n) => ({ ...n, vx: 0, vy: 0 })),
    [data.nodes]
  );
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Strongest first, so the zoomed-out edge cap keeps the links that matter
  const edges = useMemo(
    () => data.edges
      .filter((e) => nodeMap.has(e.source) && nodeMap.has(e.target))
      .sort((a, b) => (b.weight || 0) - (a.weight || 0)),
    [data.edges, nodeMap]
  );
  const shownNodes = useMemo(
    () => nodes.filter((n) => isNodeVisible(n, hiddenClusters, maxYear)),
    [nodes, hiddenClusters, maxYear]
  );
  const shownEdges = useMemo(() => {
    const ids = new Set(shownNodes.map((n) => n.id));
    return edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  }, [edges, shownNodes]);
  const matchedIds = useMemo(
    () => (searchState.term ? new Set(searchState.matchedIds) : null),
    [searchState]
  );

  const viewRef = useRef({ x: 0, y: 0, zoom: 1 }); // x/y: screen offset of world origin from centre
  const sizeRef = useRef({ width: 0, height: 0 });
  const targetRef = useRef(null); // camera easing target in world coordinates
  const heatRef = useRef(1); // layout energy; physics sleeps below MIN_HEAT
  const dirtyRef = useRef(true); // needs a redraw even though nothing is animating
  const pulsesRef = useRef([]);
  const ripplesRef = useRef([]);
  const gestureUntilRef = useRef(0); // lighter rendering until this timestamp
  const latest = useRef(null);

  useLayoutEffect(() => {
    latest.current = {
      nodes, nodeMap, edges, shownNodes, shownEdges, matchedIds, highlight, hoveredNode, animating,
      reducedMotion, viewSettings, clusters: data.clusters, setHoveredNode, setMousePos,
      onNodeClick, onResetView, onTogglePause, onViewChange
    };
    dirtyRef.current = true;
  });

  // Reheat the layout only when what it depends on changes
  useEffect(() => {
    heatRef.current = 1;
  }, [nodes, edges, viewSettings.theme]);

  useEffect(() => {
    if (!focus) return;
    if (focus.dx !== undefined) {
      targetRef.current = null;
      viewRef.current.x += focus.dx;
      viewRef.current.y += focus.dy;
      dirtyRef.current = true;
      return;
    }
    targetRef.current = focus;
  }, [focus]);

  // View helpers. They only touch refs, so one instance lasts for the component's lifetime.
  const [view] = useState(() => {
    const toWorld = (sx, sy) => {
      const { x, y, zoom } = viewRef.current;
      const { width, height } = sizeRef.current;
      return { x: (sx - width / 2 - x) / zoom, y: (sy - height / 2 - y) / zoom };
    };
    const nodeAt = (sx, sy, reach = 1.5) => {
      const world = toWorld(sx, sy);
      const minRadius = 8 / viewRef.current.zoom; // keep tiny zoomed-out nodes clickable
      let best = null;
      let bestDist = Infinity;
      latest.current.shownNodes.forEach((node) => {
        const dist = Math.hypot(world.x - node.x, world.y - node.y);
        if (dist < Math.max(node.size * reach, minRadius) && dist < bestDist) {
          best = node;
          bestDist = dist;
        }
      });
      return best;
    };
    // The boundary: no pan or zoom may push every node off screen
    const keepInView = (ease = 1) => {
      const v = viewRef.current;
      const { width, height } = sizeRef.current;
      const { dx, dy } = getViewCorrection(latest.current.shownNodes, v, width, height);
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return;
      v.x += dx * ease;
      v.y += dy * ease;
      dirtyRef.current = true;
    };
    const pan = (dx, dy) => {
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return; // a NaN here would blank the canvas for good
      targetRef.current = null;
      viewRef.current.x += dx;
      viewRef.current.y += dy;
      keepInView();
      dirtyRef.current = true;
    };
    /** Zoom while keeping the world point under (sx, sy) still; defaults to the centre. */
    const zoomBy = (factor, sx = sizeRef.current.width / 2, sy = sizeRef.current.height / 2) => {
      if (!Number.isFinite(factor)) return;
      targetRef.current = null;
      const v = viewRef.current;
      const zoom = clampZoom(v.zoom * factor);
      const cx = sx - sizeRef.current.width / 2;
      const cy = sy - sizeRef.current.height / 2;
      v.x = cx - ((cx - v.x) * zoom) / v.zoom;
      v.y = cy - ((cy - v.y) * zoom) / v.zoom;
      v.zoom = zoom;
      keepInView();
      dirtyRef.current = true;
    };
    const hover = (node) => {
      if (node?.id === latest.current.hoveredNode?.id) return;
      latest.current.setHoveredNode(node);
      if (node) soundManager.playHover();
    };
    const select = (node) => {
      const { edges: all, nodeMap: map, onNodeClick: click, viewSettings: vs } = latest.current;
      soundManager.playClick();
      const color = resolveTheme(vs).nodeBase;
      all.forEach((edge) => {
        const other = edge.source === node.id ? edge.target : edge.target === node.id ? edge.source : null;
        if (other) {
          pulsesRef.current.push({
            source: node, target: map.get(other), phase: map.get(edge.source), color, startTime: null
          });
        }
      });
      click?.(node);
    };
    return { toWorld, nodeAt, keepInView, pan, zoomBy, hover, select };
  });

  // Gestures drive the same helpers as the mouse
  useEffect(() => {
    if (!gesturesEnabled) return;
    const at = (x, y) => view.nodeAt(x * sizeRef.current.width, y * sizeRef.current.height, 2.5);
    const gesturePlatform = {
      pan: (dx, dy) => view.pan(dx * 100, dy * 100),
      zoom: (scale) => view.zoomBy(scale),
      rotate: (delta) => view.pan(delta * 50, 0),
      hoverNode: (x, y) => {
        view.hover(at(x, y));
        latest.current.setMousePos({ x: x * sizeRef.current.width, y: y * sizeRef.current.height });
      },
      toggleDetailPanel: () => {
        if (latest.current.hoveredNode) view.select(latest.current.hoveredNode);
      },
      selectNode: (x, y) => {
        const node = at(x, y);
        if (node) view.select(node);
      },
      resetView: () => latest.current.onResetView?.(),
      togglePause: () => latest.current.onTogglePause?.(),
      expandCluster: () => view.zoomBy(1.3),
      collapseCluster: () => view.zoomBy(0.77)
    };
    setGesturePlatform(gesturePlatform);
    return () => setGesturePlatform({});
  }, [gesturesEnabled, view]);

  useGestureIntents({
    '*': (event) => {
      if (event.intent === INTENTS.IDLE) return;
      gestureUntilRef.current = performance.now() + 200;
      const { x, y } = event.payload || {};
      if (event.intent === INTENTS.SELECT && x !== undefined) {
        ripplesRef.current.push({
          ...view.toWorld(x * sizeRef.current.width, y * sizeRef.current.height),
          startTime: performance.now()
        });
      }
    }
  }, { enabled: gesturesEnabled });

  // Canvas size
  useEffect(() => {
    const canvas = canvasRef.current;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const width = window.innerWidth;
      const height = window.innerHeight;
      sizeRef.current = { width, height };
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      dirtyRef.current = true;
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [canvasRef]);

  // Mouse, pen and touch, all through pointer events
  useEffect(() => {
    const canvas = canvasRef.current;
    const pointers = new Map();
    let drag = null; // { node, moved }
    let pinch = 0;

    const local = (e) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const release = () => {
      if (drag?.node) drag.node.isDragging = false;
      drag = null;
      setIsDragging(false);
    };

    const onDown = (e) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      const p = local(e);
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {
        release();
        pinch = spread().dist;
        return;
      }
      if (pointers.size > 2) return;
      drag = { node: view.nodeAt(p.x, p.y, e.pointerType === 'mouse' ? 1.5 : 2), startX: p.x, startY: p.y, moved: false };
      setIsDragging(true);
    };

    const onMove = (e) => {
      const p = local(e);
      const previous = pointers.get(e.pointerId);
      if (previous) pointers.set(e.pointerId, p);

      if (pointers.size === 2 && previous) {
        const now = spread();
        if (pinch > 0) view.zoomBy(now.dist / pinch, now.x, now.y);
        pinch = now.dist;
        return;
      }
      if (drag && previous) {
        if (!drag.moved && Math.hypot(p.x - drag.startX, p.y - drag.startY) < CLICK_SLOP) return;
        drag.moved = true;
        const theme = resolveTheme(latest.current.viewSettings);
        if (drag.node && theme.draggable !== false) {
          targetRef.current = null;
          drag.node.isDragging = true;
          Object.assign(drag.node, view.toWorld(p.x, p.y));
          heatRef.current = Math.max(heatRef.current, 0.3); // let neighbours follow
          dirtyRef.current = true;
        } else {
          view.pan(p.x - previous.x, p.y - previous.y);
        }
        return;
      }
      const node = view.nodeAt(p.x, p.y);
      view.hover(node);
      if (node) latest.current.setMousePos({ x: e.clientX, y: e.clientY });
    };

    const onUp = (e) => {
      if (!pointers.delete(e.pointerId)) return;
      pinch = 0;
      if (drag && !drag.moved && drag.node && e.type === 'pointerup') view.select(drag.node);
      release();
    };

    const onLeave = () => view.hover(null);
    const onWheel = (e) => {
      e.preventDefault();
      const p = local(e);
      view.zoomBy(e.deltaY > 0 ? 0.92 : 1.08, p.x, p.y);
    };

    const listeners = {
      pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onUp,
      pointerleave: onLeave, wheel: onWheel
    };
    Object.entries(listeners).forEach(([type, fn]) => canvas.addEventListener(type, fn, { passive: false }));
    return () => {
      release();
      Object.entries(listeners).forEach(([type, fn]) => canvas.removeEventListener(type, fn));
    };
  }, [canvasRef, view]);

  // The animation loop: started once, never restarted by state changes
  useEffect(() => {
    const ctx = canvasRef.current.getContext('2d');
    const hash = new SpatialHash(REPULSION_RADIUS);
    let time = 0;
    let frame = 0;
    let lastBroadcast = 0;
    let broadcastPending = true;

    const resolveTarget = (target) => {
      const { nodes: all, nodeMap: map } = latest.current;
      if (target.nodeId) return map.get(target.nodeId);
      if (target.cluster || target.nodeIds) {
        const members = target.nodeIds
          ? target.nodeIds.map((id) => map.get(id)).filter(Boolean)
          : all.filter((n) => n.cluster === target.cluster);
        if (!members.length) return null;
        const xs = members.map((n) => n.x);
        const ys = members.map((n) => n.y);
        const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
        // Paths are framed so every step is on screen
        const fit = target.nodeIds && clampZoom(Math.min(
          1.5,
          (sizeRef.current.width * 0.6) / (maxX - minX + 1),
          (sizeRef.current.height * 0.5) / (maxY - minY + 1)
        ));
        return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom: fit || undefined };
      }
      return target;
    };

    const easeCamera = () => {
      const target = targetRef.current;
      if (!target) return false;
      const point = resolveTarget(target);
      if (!point) {
        targetRef.current = null;
        return false;
      }
      const v = viewRef.current;
      const ease = latest.current.reducedMotion ? 1 : 0.15;
      const zoom = clampZoom(target.zoom || (target.nodeIds && point.zoom) || v.zoom);
      v.zoom += (zoom - v.zoom) * ease;
      const dx = -point.x * v.zoom - v.x;
      const dy = -point.y * v.zoom - v.y;
      v.x += dx * ease;
      v.y += dy * ease;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(zoom - v.zoom) < 0.002) targetRef.current = null;
      return true;
    };

    const draw = (now) => {
      const p = latest.current;
      const v = viewRef.current;
      const { width, height } = sizeRef.current;
      const { zoom } = v;
      const theme = resolveTheme(p.viewSettings);
      const themeKey = p.viewSettings.theme;
      const lod = getLODSettings(zoom);
      const gesturing = now < gestureUntilRef.current;
      const showGlow = p.viewSettings.renderGlow && theme.glow && lod.renderGlow && !gesturing;
      const showPulses = p.viewSettings.renderPulses && theme.pulses;
      const monoEdges = ['void', 'minimal', 'matrix'].includes(themeKey);
      const monoNodes = ['void', 'minimal', 'blueprint'].includes(themeKey);
      const focusIds = p.highlight?.ids || p.matchedIds;
      const opacityOf = (id) => (!focusIds || focusIds.has(id) ? 1 : 0.12);

      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = theme.background;
      ctx.fillRect(0, 0, width, height);
      ctx.translate(width / 2 + v.x, height / 2 + v.y);
      ctx.scale(zoom, zoom);

      const onScreen = getVisibleNodes(p.shownNodes, v, zoom, width, height);
      const onScreenIds = new Set(onScreen.map((n) => n.id));
      const maxEdges = gesturing ? 200 : lod.maxEdges ?? Infinity;
      let drawn = 0;

      const curve = (s, t, phase) => {
        const wobble = Math.sin(time * 2 + phase.x * 0.05) * 12;
        return { x: (s.x + t.x) / 2 + wobble, y: (s.y + t.y) / 2 + wobble };
      };
      const pointOn = (s, c, t, k) => ({
        x: (1 - k) * (1 - k) * s.x + 2 * (1 - k) * k * c.x + k * k * t.x,
        y: (1 - k) * (1 - k) * s.y + 2 * (1 - k) * k * c.y + k * k * t.y
      });

      p.shownEdges.forEach((edge) => {
        const lit = p.highlight?.edges.has(edgeKey(edge.source, edge.target));
        if (!lit) {
          if (!lod.renderEdges || drawn >= maxEdges) return;
          if (zoom < 0.8 && edge.type !== 'forward') return;
          if (!onScreenIds.has(edge.source) && !onScreenIds.has(edge.target)) return;
          drawn++;
        }
        const s = p.nodeMap.get(edge.source);
        const t = p.nodeMap.get(edge.target);
        const sColor = (!monoEdges && p.clusters[s.cluster]?.color) || theme.edgeBase;
        const tColor = (!monoEdges && p.clusters[t.cluster]?.color) || theme.edgeBase;
        const alpha = lit ? 0.95 : p.highlight ? 0.05 : Math.min(opacityOf(s.id), opacityOf(t.id)) * 0.4;

        if (lod.simplifiedNodes || sColor === tColor) {
          ctx.strokeStyle = withAlpha(sColor, alpha);
        } else {
          const gradient = ctx.createLinearGradient(s.x, s.y, t.x, t.y);
          gradient.addColorStop(0, withAlpha(sColor, alpha));
          gradient.addColorStop(1, withAlpha(tColor, alpha));
          ctx.strokeStyle = gradient;
        }
        ctx.lineWidth = lit ? 2.5 / Math.min(1, zoom) : (edge.type === 'backlink' ? 1.5 : 1) * lod.edgeWidth;
        ctx.setLineDash(edge.type === 'backlink' ? [4, 4] : edge.type === 'accelerates' ? [2, 6] : []);

        const c = curve(s, t, s);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(c.x, c.y, t.x, t.y);
        ctx.stroke();

        if (showPulses && p.animating && (lit || (lod.renderGlow && !p.highlight))) {
          const dot = pointOn(s, c, t, (time * 0.25 + edge.source.charCodeAt(0) * 0.1) % 1);
          ctx.beginPath();
          ctx.arc(dot.x, dot.y, lit ? 3 : 1.5, 0, Math.PI * 2);
          ctx.fillStyle = withAlpha(sColor, lit ? 1 : 0.5);
          ctx.fill();
        }
      });
      ctx.setLineDash([]);

      // Click pulses travelling to connected nodes
      pulsesRef.current = pulsesRef.current.filter((pulse) => {
        pulse.startTime ??= now;
        const progress = (now - pulse.startTime) / 2500;
        if (progress > 1 || p.reducedMotion) return false;
        const ease = 1 - Math.pow(1 - progress, 3);
        const c = curve(pulse.source, pulse.target, pulse.phase);
        const head = pointOn(pulse.source, c, pulse.target, ease);
        const tail = pointOn(pulse.source, c, pulse.target, Math.max(0, ease - 0.15));
        ctx.lineCap = 'round';
        ctx.lineWidth = 3;
        ctx.strokeStyle = withAlpha(pulse.color, 0.5);
        ctx.beginPath();
        ctx.moveTo(head.x, head.y);
        ctx.lineTo(tail.x, tail.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(head.x, head.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        return true;
      });

      onScreen.forEach((node) => {
        const hovered = p.hoveredNode?.id === node.id;
        const opacity = hovered ? 1 : opacityOf(node.id);
        const size = hovered ? node.size * 1.5 : node.size;
        const color = monoNodes ? theme.nodeBase : p.clusters[node.cluster]?.color || theme.nodeBase;

        if ((showGlow || (hovered && theme.glow)) && opacity > 0.5) {
          const glowSize = size * (hovered ? 4 : 2.5);
          const glow = ctx.createRadialGradient(node.x, node.y, 0, node.x, node.y, glowSize);
          glow.addColorStop(0, color + (hovered ? '60' : '25'));
          glow.addColorStop(1, 'transparent');
          ctx.beginPath();
          ctx.arc(node.x, node.y, glowSize, 0, Math.PI * 2);
          ctx.fillStyle = glow;
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(node.x, node.y, size, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(color, opacity * 0.85);
        ctx.fill();
        ctx.strokeStyle = withAlpha(color, opacity);
        ctx.lineWidth = hovered ? 2 : 1;
        ctx.stroke();

        if ((node.id === 'fire' || node.id === 'agi') && showPulses && opacity === 1) {
          for (let i = 0; i < 3; i++) {
            const phase = (time + i * 0.33) % 1;
            ctx.beginPath();
            ctx.arc(node.x, node.y, size + phase * size * 2, 0, Math.PI * 2);
            ctx.strokeStyle = withAlpha(color, (1 - phase) * 0.25);
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }

        // Zoomed out, only hubs keep labels; the rest would overlap into noise
        const legible = p.viewSettings.renderLabels && (zoom >= 0.8 || node.size * zoom >= 9);
        if (hovered || (focusIds ? focusIds.has(node.id) : legible)) {
          const scale = Math.max(1, 0.9 / zoom);
          ctx.font = `${(hovered ? 11 : 9) * scale}px ${theme.font}, monospace`;
          ctx.textAlign = 'center';
          ctx.strokeStyle = theme.background;
          ctx.lineWidth = 3 * scale;
          ctx.lineJoin = 'round';
          const y = node.y + size + 14 * scale;
          ctx.strokeText(node.label, node.x, y);
          ctx.fillStyle = theme.text;
          ctx.fillText(node.label, node.x, y);
        }
      });

      ripplesRef.current = ripplesRef.current.filter((ripple) => {
        const age = (now - ripple.startTime) / 1000;
        if (age > 1) return false;
        ctx.strokeStyle = `rgba(0, 242, 255, ${1 - age})`;
        ctx.lineWidth = 2 / zoom;
        ctx.beginPath();
        ctx.arc(ripple.x, ripple.y, (age * 100) / zoom, 0, Math.PI * 2);
        ctx.stroke();
        return true;
      });
    };

    const animate = () => {
      frame = requestAnimationFrame(animate);
      const now = performance.now();
      const p = latest.current;
      if (p.animating) time += 0.006;

      const cameraMoved = easeCamera();
      const layoutMoving = p.animating && heatRef.current > MIN_HEAT;
      if (layoutMoving) {
        stepPhysics({ ...p, theme: resolveTheme(p.viewSettings), hash, heat: heatRef.current });
        heatRef.current *= COOLING;
      }

      // Filters, the timeline and the settling layout can also empty the screen: glide back
      if (!targetRef.current) view.keepInView(p.reducedMotion ? 1 : 0.15);

      // Paused and nothing changed: skip the frame entirely
      const busy = p.animating || cameraMoved || pulsesRef.current.length || ripplesRef.current.length;
      if (!busy && !dirtyRef.current && !broadcastPending) return;
      if (cameraMoved || layoutMoving || dirtyRef.current) broadcastPending = true;
      dirtyRef.current = false;
      draw(now);

      if (broadcastPending && now - lastBroadcast > VIEW_BROADCAST_MS) {
        lastBroadcast = now;
        broadcastPending = false;
        const { x, y, zoom } = viewRef.current;
        p.onViewChange?.({ x, y, zoom, nodes: [...p.shownNodes] }); // copy: positions mutate in place
        syncGestureZoom(zoom);
        soundManager.updateAmbience(zoom);
      }
    };

    animate();
    return () => cancelAnimationFrame(frame);
  }, [canvasRef, view]);

  return (
    <div className={styles.canvasContainer}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="Innovation network. Use search to find an innovation and read its connections."
        style={{ cursor: isDragging ? 'grabbing' : (hoveredNode ? 'pointer' : 'grab'), touchAction: 'none' }}
      />
      <div className={`${styles.hudOverlay} ${gesturesEnabled ? styles.hudActive : ''}`} />
    </div>
  );
});

CanvasNetwork.displayName = 'CanvasNetwork';

export default CanvasNetwork;
