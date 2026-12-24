import React, { useRef, useEffect, useLayoutEffect, useState, useMemo } from 'react';
import styles from '../styles/components/CanvasNetwork.module.css';
import { edgeKey, isNodeVisible } from '../utils/graph';
import { HOME, clampZoom3D, createProjector, fog, frame, keepNear, layout3D, orbit, slide } from '../utils/scene3d';
import { soundManager } from '../utils/SoundManager';
import { resolveTheme } from '../config/themes';
import { setGesturePlatform, syncGestureZoom } from '../config/featureRegistry';

const NODE_SCALE = 0.55; // data sizes are tuned for the flat map
const TURN_SPEED = 0.00008; // radians per millisecond
const VIEW_BROADCAST_MS = 1000;
const CLICK_SLOP = 5;
const MONO_THEMES = ['void', 'minimal', 'blueprint'];

/** A shaded ball, drawn once per colour and then stamped for every node. */
const makeBall = (color) => {
  const ball = document.createElement('canvas');
  ball.width = ball.height = 64;
  const ctx = ball.getContext('2d');
  ctx.beginPath();
  ctx.arc(32, 32, 31, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  const shade = ctx.createRadialGradient(22, 20, 2, 32, 32, 32);
  shade.addColorStop(0, 'rgba(255,255,255,0.75)');
  shade.addColorStop(0.35, 'rgba(255,255,255,0.05)');
  shade.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = shade;
  ctx.fill();
  return ball;
};

/** The same network as CanvasNetwork, in perspective. Takes the same props and `focus` requests. */
const Network3D = React.memo(({
  data, hoveredNode, setHoveredNode, setMousePos, animating, focus, canvasRef, onNodeClick,
  onResetView, onTogglePause, onViewChange, viewSettings, searchState, hiddenClusters,
  maxYear = null, highlight = null, reducedMotion = false, gesturesEnabled = false
}) => {
  const [isDragging, setIsDragging] = useState(false); // cursor style only

  const points = useMemo(() => layout3D(data.nodes, data.edges), [data.nodes, data.edges]);
  const shownNodes = useMemo(
    () => data.nodes.filter((n) => isNodeVisible(n, hiddenClusters, maxYear)),
    [data.nodes, hiddenClusters, maxYear]
  );
  const matchedIds = useMemo(
    () => (searchState.term ? new Set(searchState.matchedIds) : null),
    [searchState]
  );

  const cameraRef = useRef({ ...HOME });
  const targetRef = useRef(null); // where the camera is easing to
  const sizeRef = useRef({ width: 0, height: 0 });
  const drawnRef = useRef([]); // nodes as last drawn, back to front: { node, x, y, r }
  const dirtyRef = useRef(true);
  const busyRef = useRef(false); // a pointer is down, so don't turn by itself
  const latest = useRef(null);

  useLayoutEffect(() => {
    latest.current = {
      data, points, shownNodes, matchedIds, highlight, hoveredNode, animating, reducedMotion, viewSettings,
      setHoveredNode, setMousePos, onNodeClick, onResetView, onTogglePause, onViewChange
    };
    dirtyRef.current = true;
  });

  useEffect(() => {
    if (!focus) return;
    if (focus.dx !== undefined) {
      targetRef.current = null;
      orbit(cameraRef.current, focus.dx, focus.dy);
      dirtyRef.current = true;
      return;
    }
    const { points: at, data: { nodes } } = latest.current;
    const zoom = focus.zoom && clampZoom3D(focus.zoom);
    if (focus.nodeId) {
      targetRef.current = at.has(focus.nodeId) ? { ...at.get(focus.nodeId), ...(zoom && { zoom }) } : null;
    } else if (focus.nodeIds || focus.cluster) {
      const ids = focus.nodeIds || nodes.filter((n) => n.cluster === focus.cluster).map((n) => n.id);
      const found = ids.map((id) => at.get(id)).filter(Boolean);
      targetRef.current = found.length ? frame(found) : null;
    } else {
      // Positions on the flat map mean nothing here, so these requests go to the whole scene
      const turn = cameraRef.current.yaw - HOME.yaw;
      cameraRef.current.yaw = HOME.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)); // unwind the short way
      targetRef.current = { ...HOME, zoom: zoom || HOME.zoom };
    }
  }, [focus]);

  // Helpers that only touch refs, so one instance lasts for the component's lifetime
  const [view] = useState(() => ({
    nodeAt: (x, y, reach = 4) => {
      const drawn = drawnRef.current;
      for (let i = drawn.length - 1; i >= 0; i--) { // nearest to the viewer first
        if (Math.hypot(drawn[i].x - x, drawn[i].y - y) < drawn[i].r + reach) return drawn[i].node;
      }
      return null;
    },
    turn: (dx, dy) => {
      targetRef.current = null;
      orbit(cameraRef.current, dx, dy);
      dirtyRef.current = true;
    },
    slide: (dx, dy) => {
      targetRef.current = null;
      slide(cameraRef.current, dx, dy, sizeRef.current.width, sizeRef.current.height);
      dirtyRef.current = true;
    },
    zoomBy: (factor) => {
      targetRef.current = null;
      cameraRef.current.zoom = clampZoom3D(cameraRef.current.zoom * factor);
      dirtyRef.current = true;
    },
    hover: (node) => {
      if (node?.id === latest.current.hoveredNode?.id) return;
      latest.current.setHoveredNode(node);
      if (node) soundManager.playHover();
    },
    select: (node) => {
      soundManager.playClick();
      latest.current.onNodeClick?.(node);
    }
  }));

  useEffect(() => {
    if (!gesturesEnabled) return;
    const at = (x, y) => view.nodeAt(x * sizeRef.current.width, y * sizeRef.current.height, 20);
    setGesturePlatform({
      pan: (dx, dy) => view.turn(dx * 100, dy * 100),
      zoom: (scale) => view.zoomBy(scale),
      rotate: (delta) => view.turn(delta * 50, 0),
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
    });
    return () => setGesturePlatform({});
  }, [gesturesEnabled, view]);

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

  // One finger or the mouse turns the scene; two fingers, or Shift and drag, move it
  useEffect(() => {
    const canvas = canvasRef.current;
    const pointers = new Map();
    let press = null; // { node, x, y, moved }
    let pinch = null;

    const local = (e) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const spread = () => {
      const [a, b] = [...pointers.values()];
      return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };

    const onDown = (e) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      const p = local(e);
      pointers.set(e.pointerId, p);
      busyRef.current = true;
      setIsDragging(true);
      if (pointers.size === 1) {
        press = { node: view.nodeAt(p.x, p.y, e.pointerType === 'mouse' ? 4 : 14), ...p, moved: false };
      } else {
        press = null;
        pinch = pointers.size === 2 ? spread() : null;
      }
    };
    const onMove = (e) => {
      const p = local(e);
      const previous = pointers.get(e.pointerId);
      if (!previous) {
        const node = view.nodeAt(p.x, p.y);
        view.hover(node);
        if (node) latest.current.setMousePos({ x: e.clientX, y: e.clientY });
        return;
      }
      pointers.set(e.pointerId, p);
      if (pointers.size === 2 && pinch) {
        const now = spread();
        if (pinch.dist > 0) view.zoomBy(now.dist / pinch.dist);
        view.slide(now.x - pinch.x, now.y - pinch.y);
        pinch = now;
      } else if (press) {
        if (!press.moved && Math.hypot(p.x - press.x, p.y - press.y) < CLICK_SLOP) return;
        press.moved = true;
        view[e.shiftKey ? 'slide' : 'turn'](p.x - previous.x, p.y - previous.y);
      }
    };
    const onUp = (e) => {
      if (!pointers.delete(e.pointerId)) return;
      if (press && !press.moved && press.node && e.type === 'pointerup') view.select(press.node);
      press = null;
      pinch = null;
      if (!pointers.size) {
        busyRef.current = false;
        setIsDragging(false);
      }
    };
    const onLeave = () => view.hover(null);
    const onWheel = (e) => {
      e.preventDefault();
      view.zoomBy(e.deltaY > 0 ? 0.92 : 1.08);
    };

    const listeners = {
      pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onUp,
      pointerleave: onLeave, wheel: onWheel
    };
    Object.entries(listeners).forEach(([type, fn]) => canvas.addEventListener(type, fn, { passive: false }));
    return () => Object.entries(listeners).forEach(([type, fn]) => canvas.removeEventListener(type, fn));
  }, [canvasRef, view]);

  useEffect(() => {
    const ctx = canvasRef.current.getContext('2d');
    const balls = new Map();
    let raf = 0;
    let last = performance.now();
    let lastBroadcast = 0;
    let broadcastPending = true;

    const easeCamera = () => {
      const target = targetRef.current;
      if (!target) return false;
      const camera = cameraRef.current;
      const ease = latest.current.reducedMotion ? 1 : 0.12;
      let left = 0;
      Object.entries(target).forEach(([key, value]) => {
        const gap = value - camera[key];
        camera[key] += gap * ease;
        left = Math.max(left, Math.abs(gap) * (['x', 'y', 'z'].includes(key) ? 1 : 300));
      });
      if (left < 0.5) targetRef.current = null;
      return true;
    };

    const draw = () => {
      const p = latest.current;
      const camera = cameraRef.current;
      const { width, height } = sizeRef.current;
      const { clusters, edges } = p.data;
      const theme = resolveTheme(p.viewSettings);
      const mono = MONO_THEMES.includes(p.viewSettings.theme);
      const focusIds = p.highlight?.ids || p.matchedIds;
      const colorOf = (node) => (!mono && clusters[node.cluster]?.color) || theme.nodeBase;
      const dpr = window.devicePixelRatio || 1;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = theme.background;
      ctx.fillRect(0, 0, width, height);

      const project = createProjector(camera, width, height);
      const spots = new Map();
      p.shownNodes.forEach((node) => {
        const spot = project(p.points.get(node.id));
        if (!spot) return;
        const hovered = p.hoveredNode?.id === node.id;
        const dim = focusIds && !focusIds.has(node.id) && !hovered;
        spots.set(node.id, {
          ...spot,
          node,
          hovered,
          r: Math.max(1.2, node.size * NODE_SCALE * spot.scale * (hovered ? 1.4 : 1)),
          alpha: dim ? 0.1 : focusIds || hovered ? 1 : fog(spot.depth, camera.zoom)
        });
      });

      edges.forEach((edge) => {
        const s = spots.get(edge.source);
        const t = spots.get(edge.target);
        if (!s || !t) return;
        const lit = p.highlight?.edges.has(edgeKey(edge.source, edge.target));
        ctx.globalAlpha = lit ? 0.9 : p.highlight ? 0.04 : Math.min(s.alpha, t.alpha) * 0.4;
        ctx.strokeStyle = mono ? theme.edgeBase : colorOf(s.node);
        ctx.lineWidth = lit ? 2 : Math.min(2, Math.max(0.5, (s.scale + t.scale) / 2));
        ctx.setLineDash(edge.type === 'backlink' ? [4, 4] : edge.type === 'accelerates' ? [2, 6] : []);
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(t.x, t.y);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      const drawn = [...spots.values()]
        .filter((s) => s.x > -s.r && s.x < width + s.r && s.y > -s.r && s.y < height + s.r)
        .sort((a, b) => b.depth - a.depth);
      drawn.forEach(({ node, x, y, r, alpha, hovered }) => {
        const color = colorOf(node);
        if (!balls.has(color)) balls.set(color, makeBall(color));
        if (theme.glow && p.viewSettings.renderGlow && alpha > 0.6 && (hovered || r > 8)) {
          const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.2);
          glow.addColorStop(0, `${color}40`);
          glow.addColorStop(1, `${color}00`);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(x, y, r * 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Clear what is behind first, so a faded ball doesn't show the lines through it
        ctx.globalAlpha = Math.min(1, alpha * 1.5);
        ctx.fillStyle = theme.background;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.drawImage(balls.get(color), x - r, y - r, r * 2, r * 2);
      });
      drawnRef.current = drawn;

      const labelFrom = 7 * Math.min(1, width / 1000, height / 1000); // the same hubs on any screen size

      // Labels: hovered first, then biggest on screen, skipping any that would overlap
      const placed = [];
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = theme.background;
      ctx.fillStyle = theme.text;
      ctx.lineWidth = 3;
      drawn
        .filter((s) => s.hovered || (focusIds ? focusIds.has(s.node.id) : p.viewSettings.renderLabels && s.r >= labelFrom))
        .sort((a, b) => b.hovered - a.hovered || b.r - a.r)
        .forEach((s) => {
          const size = s.hovered ? 14 : Math.min(14, Math.max(10, s.r * 0.8));
          const halfWidth = s.node.label.length * size * 0.31;
          const box = { left: s.x - halfWidth, right: s.x + halfWidth, top: s.y + s.r + 2, bottom: s.y + s.r + size + 5 };
          if (placed.some((o) => box.left < o.right && box.right > o.left && box.top < o.bottom && box.bottom > o.top)) return;
          placed.push(box);
          ctx.globalAlpha = Math.max(0.6, s.alpha);
          ctx.font = `${size}px ${theme.font}, monospace`;
          ctx.strokeText(s.node.label, s.x, box.bottom - 4);
          ctx.fillText(s.node.label, s.x, box.bottom - 4);
        });
      ctx.globalAlpha = 1;
    };

    const animate = (now) => {
      raf = requestAnimationFrame(animate);
      const p = latest.current;
      const elapsed = Math.max(0, Math.min(50, now - last));
      last = now;

      const eased = easeCamera();
      const turning = p.animating && !eased && !busyRef.current && !p.hoveredNode && !p.highlight;
      if (turning) cameraRef.current.yaw += elapsed * TURN_SPEED;
      if (eased || turning || dirtyRef.current) {
        dirtyRef.current = false;
        if (!targetRef.current) keepNear(cameraRef.current, p.shownNodes.map((n) => p.points.get(n.id)));
        broadcastPending = true;
        draw();
      }

      if (broadcastPending && now - lastBroadcast > VIEW_BROADCAST_MS) {
        lastBroadcast = now;
        broadcastPending = false;
        const { zoom } = cameraRef.current;
        // Projected positions, so an SVG export matches what is on screen
        p.onViewChange?.({ x: 0, y: 0, zoom, nodes: drawnRef.current.map(({ node, x, y, r }) => ({ ...node, x, y, size: r })) });
        syncGestureZoom(zoom);
        soundManager.updateAmbience(zoom);
      }
    };

    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [canvasRef]);

  return (
    <div className={styles.canvasContainer}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        role="img"
        aria-label="Innovation network in 3D. Use search to find an innovation and read its connections."
        style={{ cursor: isDragging ? 'grabbing' : (hoveredNode ? 'pointer' : 'grab'), touchAction: 'none' }}
      />
      <div className={`${styles.hudOverlay} ${gesturesEnabled ? styles.hudActive : ''}`} />
    </div>
  );
});

Network3D.displayName = 'Network3D';

export default Network3D;
