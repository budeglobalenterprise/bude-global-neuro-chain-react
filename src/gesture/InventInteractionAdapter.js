/**
 * Invent Interaction Adapter
 * Mediates between Gesture IntentBus and Invent Platform Actions
 */

import { intentBus } from './IntentBus.js';
import { INTENTS, createIntentEvent } from './types.js';
import { gestureConfig } from '../config/gesture.js';

const NETWORK = 'canvas[role="img"]'; // the 2D or 3D view, not the minimap
const DRAG_SLOP = 30; // px a pinch may drift and still count as a click

export class InventInteractionAdapter {
  constructor(platform) {
    this.platform = platform; // see gesturePlatform in CanvasNetwork
    this.onMouseMove = this.onMouseMove.bind(this); // same reference for add/removeEventListener
    this.config = gestureConfig.invent.gestureInteraction;
    this.unsubscribes = [];
    this.isMouseMoving = false;
    this.press = null; // air mouse pinch in progress
    this.panBlockedUntil = 0;
    this.mouseThrottleTimer = null;

    // Inertia state
    this.velocity = { x: 0, y: 0, zoom: 0 };
    this.friction = 0.88; // Lower value = faster decay for snappier stop
    this.threshold = 0.0001;
    this.animationId = null;
    this.lastFrameTime = performance.now();
  }

  /**
   * Set the platform to receive gesture commands
   * @param {Object} platform 
   */
  setPlatform(platform) {
    this.platform = platform;
  }

  /**
   * Start listening for gesture intents
   */
  start() {
    if (!this.config.enabled) return;

    // Navigation Group
    if (this.config.groups.navigation) {
      this.unsubscribes.push(intentBus.subscribe(INTENTS.PAN, (e) => this.handlePan(e)));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.ZOOM, (e) => this.handleZoom(e)));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.ROTATE, (e) => this.handleRotate(e)));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.RESET_VIEW, () => this.handleReset()));
    }

    // Exploration Group
    if (this.config.groups.exploration) {
      this.unsubscribes.push(intentBus.subscribe(INTENTS.SELECT, (e) => this.handleSelect(e)));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.CURSOR, (e) => this.handleCursor(e)));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.CURSOR_END, () => this.handleCursorEnd()));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.SWIPE, () => this.handleSwipe()));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.EXPAND_DETAILS, () => this.handleExpandDetails()));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.CLUSTER_EXPAND, () => this.handleClusterExpand()));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.CLUSTER_COLLAPSE, () => this.handleClusterCollapse()));
    }

    // Mode Control Group
    if (this.config.groups.modeControl) {
      this.unsubscribes.push(intentBus.subscribe(INTENTS.PAUSE, () => this.handlePause()));
      this.unsubscribes.push(intentBus.subscribe(INTENTS.LOCK, () => this.handleLock()));
    }

    // Listen for mouse movement to implement "Mouse Priority"
    window.addEventListener('mousemove', this.onMouseMove);

    // Start physics loop
    this.runPhysicsLoop();
  }

  /**
   * Stop listening
   */
  stop() {
    clearTimeout(this.hoverTimer);
    clearTimeout(this.mouseThrottleTimer);
    this.unsubscribes.forEach(unsub => unsub());
    this.unsubscribes = [];
    window.removeEventListener('mousemove', this.onMouseMove);
    if (this.animationId) cancelAnimationFrame(this.animationId);
  }

  /** Called by cleanupFeatures; without it a second adapter doubles every gesture */
  destroy() {
    this.stop();
  }

  /**
   * Physics loop for inertia
   */
  runPhysicsLoop() {
    const loop = (now) => {
      // Normalize to 60fps; capped so a slow frame or hidden tab can't fling the view
      const dt = Math.min(3, (now - this.lastFrameTime) / 16.67);
      this.lastFrameTime = now;

      if (this.isMouseMoving || !this.platform || Object.keys(this.platform).length === 0) {
        this.animationId = requestAnimationFrame(loop);
        return;
      }

      // Apply pan inertia
      if (this.velocity && (Math.abs(this.velocity.x) > this.threshold || Math.abs(this.velocity.y) > this.threshold)) {
        if (this.platform.pan) {
          this.platform.pan(this.velocity.x * dt, this.velocity.y * dt);
        }
        this.velocity.x *= Math.pow(this.friction, dt);
        this.velocity.y *= Math.pow(this.friction, dt);
      }

      // Apply zoom inertia
      if (this.velocity && Math.abs(this.velocity.zoom) > this.threshold) {
        if (this.platform.zoom) {
          // Zoom velocity is additive to 1.0 (no movement = 1.0)
          this.platform.zoom(1 + this.velocity.zoom * dt);
        }
        this.velocity.zoom *= Math.pow(this.friction, dt);
      }

      this.animationId = requestAnimationFrame(loop);
    };

    this.animationId = requestAnimationFrame(loop);
  }

  /**
   * Implementation of "Mouse Priority"
   */
  onMouseMove() {
    this.isMouseMoving = true;
    if (this.mouseThrottleTimer) clearTimeout(this.mouseThrottleTimer);
    
    // Throttle gestures for 2 seconds after mouse movement
    this.mouseThrottleTimer = setTimeout(() => {
      this.isMouseMoving = false;
    }, 2000);
  }

  /**
   * Handle Pan intent
   */
  handlePan(event) {
    if (this.isMouseMoving || performance.now() < this.panBlockedUntil) return;
    
    // Inject velocity for inertia - physics loop handles the platform.pan call
    if (!this.velocity) this.velocity = { x: 0, y: 0, zoom: 0 };
    
    // Cap maximum delta to prevent network from flying off-screen
    const maxDelta = 0.05;
    const dx = Math.max(-maxDelta, Math.min(maxDelta, event.payload?.deltaX || 0));
    const dy = Math.max(-maxDelta, Math.min(maxDelta, event.payload?.deltaY || 0));
    
    this.velocity.x = dx * 1.5; 
    this.velocity.y = dy * 1.5;
  }

  /**
   * Handle Zoom intent
   */
  handleZoom(event) {
    if (this.isMouseMoving) return;

    // Inject zoom velocity
    if (!this.velocity) this.velocity = { x: 0, y: 0, zoom: 0 };
    const rawScale = (event.payload?.scale || 1);
    const zoomDelta = rawScale - 1;
    
    // Cap zoom delta
    const maxZoomDelta = 0.1;
    this.velocity.zoom = Math.max(-maxZoomDelta, Math.min(maxZoomDelta, zoomDelta)) * 2;
  }

  /**
   * Handle Rotate intent
   */
  handleRotate(event) {
    if (this.isMouseMoving) return;
    if (this.platform.rotate) {
      this.platform.rotate(event.payload?.rotation || event.payload?.deltaX || 0);
    }
  }

  /**
   * Air mouse: move to hover, pinch to click, pinch and move to drag or scroll.
   * Works on the whole page. The click lands where the pinch began, once the fingers open.
   */
  handleCursor({ payload: { x, y, down } }) {
    clearTimeout(this.hoverTimer);
    if (this.isMouseMoving) {
      this.press = null;
      return;
    }
    const px = x * window.innerWidth;
    const py = y * window.innerHeight;

    if (down && !this.press) {
      const el = document.elementFromPoint(px, py);
      this.press = { el, onNetwork: Boolean(el?.matches(NETWORK)), x, y, px, py, lastX: px, lastY: py, moved: false };
    } else if (down) {
      const press = this.press;
      if (!press.moved && Math.hypot(px - press.px, py - press.py) < DRAG_SLOP) return;
      if (press.moved) this.drag(press, px - press.lastX, py - press.lastY);
      else this.platform.hoverNode?.(-1, -1); // no tooltip in the way while dragging
      press.moved = true;
      press.lastX = px;
      press.lastY = py;
    } else if (this.press) {
      const press = this.press;
      this.press = null;
      if (!press.moved) this.click(press);
    } else {
      const onNetwork = document.elementFromPoint(px, py)?.matches(NETWORK);
      this.platform.hoverNode?.(onNetwork ? x : -1, onNetwork ? y : -1); // -1: nothing there
    }
  }

  drag({ el, onNetwork }, dx, dy) {
    if (onNetwork) {
      this.platform.pan?.(dx / 100, dy / 100); // platform.pan works in hundreds of pixels
      return;
    }
    let box = el;
    while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) {
      box = box.parentElement;
    }
    box?.scrollBy(0, -dy);
  }

  click({ el, onNetwork, x, y, px, py }) {
    if (onNetwork) {
      intentBus.emit(createIntentEvent(INTENTS.SELECT, { x, y }, 'air-mouse'));
      return;
    }
    if (!el?.isConnected) return;
    const options = { bubbles: true, cancelable: true, clientX: px, clientY: py };
    ['mousedown', 'mouseup', 'click'].forEach((type) => el.dispatchEvent(new MouseEvent(type, options)));
    el.closest('input, select, textarea')?.focus();
  }

  handleCursorEnd() {
    this.press = null; // a hand that disappears must not click
    // Leave the node hovered for a moment: thumb up opens it
    this.hoverTimer = setTimeout(() => this.platform.hoverNode?.(-1, -1), 3000);
  }

  /** Stop panning, or the same sweep would push the view away from where the swipe sends it */
  handleSwipe() {
    this.velocity = { x: 0, y: 0, zoom: 0 };
    this.panBlockedUntil = performance.now() + gestureConfig.airControls.patternCooldown;
  }

  /**
   * Handle detail expansion
   */
  handleExpandDetails() {
    if (this.isMouseMoving) return;
    if (this.platform.toggleDetailPanel) {
      this.platform.toggleDetailPanel(true);
    }
  }

  /**
   * Handle cluster expansion
   */
  handleClusterExpand() {
    if (this.isMouseMoving) return;
    if (this.platform.expandCluster) {
      this.platform.expandCluster();
    }
  }

  /**
   * Handle cluster collapse
   */
  handleClusterCollapse() {
    if (this.isMouseMoving) return;
    if (this.platform.collapseCluster) {
      this.platform.collapseCluster();
    }
  }

  /**
   * Handle node selection (push-to-click)
   */
  handleSelect(event) {
    if (this.isMouseMoving) return;
    if (this.platform.selectNode) {
      this.platform.selectNode(event.payload.x, event.payload.y);
    }
  }

  /**
   * Recenter / reset the view
   */
  handleReset() {
    if (this.platform.resetView) {
      this.platform.resetView();
    }
  }

  handlePause() {
    // Toggle the network layout animation if the platform supports it,
    // otherwise fall back to muting gesture intents briefly.
    if (this.platform.togglePause) {
      this.platform.togglePause();
    } else {
      intentBus.pause();
      setTimeout(() => intentBus.resume(), 1000);
    }
  }

  handleLock() {
    if (this.platform.toggleLock) {
      this.platform.toggleLock();
    }
  }
}

export default InventInteractionAdapter;
