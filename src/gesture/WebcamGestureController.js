import { GestureController } from './GestureController.js';
import { INTENTS, CONTROLLER_STATES, GESTURE_ERRORS } from './types.js';

/**
 * Webcam Gesture Controller (Worker-Optimized)
 * Mediates between MediaPipe (Detector) and GestureWorker (Processor)
 */
export class WebcamGestureController extends GestureController {
  constructor(config, intentBus) {
    super(config, intentBus);
    this.source = 'webcam';
    this.stream = null;
    this.video = null;
    this.worker = null;
    this.recognizer = null;
    this._rafId = null;
    this.zoomLevel = 1.0;
    this.lastPalm = null;
    this.smoothedPosition = { x: 0.5, y: 0.5 };
    this.gestureTelemetry = {
      gestureMeta: {},
      primaryGesture: null,
      activeStates: [],
      handCount: 0,
    };
    
    this.initWorker();
  }

  /**
   * Initialize the scoring worker. (Detection itself runs on the main thread —
   * MediaPipe tasks-vision can't load inside a module worker.)
   */
  initWorker() {
    this.worker = new Worker(new URL('./GestureWorker.js', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e) => this.handleWorkerResults(e.data);
    this.worker.postMessage({ type: 'INIT', payload: { config: this.config } });
  }

  /**
   * Initialize hardware + the MediaPipe gesture recognizer (main thread).
   */
  async initialize() {
    this.setState(CONTROLLER_STATES.INITIALIZING);
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: this.config.webcam.width },
          height: { ideal: this.config.webcam.height },
          facingMode: this.config.webcam.facingMode,
        },
      });

      this.video = document.createElement('video');
      this.video.srcObject = this.stream;
      this.video.setAttribute('playsinline', 'true');
      this.video.style.display = 'none';
      document.body.appendChild(this.video);
      await this.video.play();

      await this.initRecognizer();
      this.isInitialized = true;
      this.setState(CONTROLLER_STATES.IDLE);
      return { success: true };
    } catch (error) {
      console.error('[Gesture] Initialization failed:', error);
      this.setState(CONTROLLER_STATES.ERROR, GESTURE_ERRORS.INITIALIZATION_FAILED);
      return { success: false, error: GESTURE_ERRORS.INITIALIZATION_FAILED };
    }
  }

  /**
   * Create the MediaPipe GestureRecognizer from self-hosted assets.
   */
  async initRecognizer() {
    const { GestureRecognizer, FilesetResolver } = await import('@mediapipe/tasks-vision');
    const base = new URL(import.meta.env.BASE_URL, window.location.href).href;
    const vision = await FilesetResolver.forVisionTasks(base + 'mediapipe/tasks-vision/wasm');
    this.recognizer = await GestureRecognizer.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: base + 'mediapipe/gesture_recognizer.task',
        delegate: 'GPU',
      },
      runningMode: 'VIDEO',
      numHands: this.config.mediapipe.maxNumHands,
      minHandDetectionConfidence: this.config.mediapipe.minDetectionConfidence,
      minHandPresenceConfidence: this.config.mediapipe.minDetectionConfidence,
      minTrackingConfidence: this.config.mediapipe.minTrackingConfidence,
    });
  }

  /**
   * Frame pump: run gesture recognition on the current video frame (throttled to
   * targetFps) and hand the landmarks/gestures to the worker for cheap scoring.
   */
  _pump() {
    if (!this.isActive) return;
    const minFrameMs = 1000 / (this.config.webcam.targetFps || 24);
    const now = performance.now();
    const ready = this.recognizer && this.video && this.video.readyState >= 2;
    if (ready && now - (this._lastSentAt || 0) >= minFrameMs) {
      this._lastSentAt = now;
      try {
        const result = this.recognizer.recognizeForVideo(this.video, now);
        this.worker.postMessage({
          type: 'PROCESS',
          payload: {
            multiHandLandmarks: result.landmarks || [],
            multiHandedness: (result.handedness || []).map(
              (h) => (h && h[0] ? { label: h[0].categoryName, score: h[0].score } : { label: 'Right', score: 0 }),
            ),
            multiHandGestures: (result.gestures || []).map(
              (g) => (g && g[0] ? { categoryName: g[0].categoryName, score: g[0].score } : null),
            ),
          },
        });
      } catch (error) {
        console.error('[Gesture] recognition error:', error);
      }
    }
    this._rafId = requestAnimationFrame(() => this._pump());
  }

  /**
   * Handle synthesized intents back from worker
   */
  handleWorkerResults(data) {
    if (data.type !== 'RESULTS') {
      if (data.type === 'ERROR') {
        console.error('[Controller] Worker Error:', data.payload);
      }
      return;
    }

    // Landmarks for UI status tracking (echoed back by the worker).
    this.lastLandmarks = (data.multiHandLandmarks && data.multiHandLandmarks.length > 0)
      ? data.multiHandLandmarks
      : null;

    // The worker sends properties directly in the message object, no 'payload' wrapper
    const {
      activeStates = [],
      pos,
      zoomScale,
      handCount,
      inspectPos,
      gestureMeta = {},
      justActivated = [],
      primaryGesture = null,
    } = data;

    this.gestureTelemetry = {
      gestureMeta,
      primaryGesture,
      activeStates,
      handCount: handCount || 0,
    };

    // Reset lastPalm if hand presence changes to prevent "jumping"
    const currentHandCount = handCount || 0;
    if (this.lastHandCount !== undefined && this.lastHandCount !== currentHandCount) {
        this.lastPalm = null;
    }
    this.lastHandCount = currentHandCount;

    if (pos) {
      // Clamp position to [0, 1] to prevent "hiding behind screen"
      this.smoothedPosition = {
        x: Math.max(0, Math.min(1, pos.x)),
        y: Math.max(0, Math.min(1, pos.y))
      };
      this.emitIntent(INTENTS.HOVER_FOCUS, this.smoothedPosition);
    }

    if (justActivated.includes('PUSH_CLICK')) {
      // Select where the finger points if available, else the palm position.
      const selectPos = inspectPos
        ? { x: Math.max(0, Math.min(1, 1 - inspectPos.x)), y: Math.max(0, Math.min(1, inspectPos.y)) }
        : this.smoothedPosition;
      this.emitIntent(INTENTS.SELECT, { ...selectPos, sourceGesture: 'PUSH_CLICK' });
    }

    // One-shot gestures: fire once on activation (debounced by the state machine).
    const ONE_SHOT = {
      PAUSE_TOGGLE: INTENTS.PAUSE,
      RESET_VIEW: INTENTS.RESET_VIEW,
      EXPAND_DETAILS: INTENTS.EXPAND_DETAILS,
      CLUSTER_EXPAND: INTENTS.CLUSTER_EXPAND,
      CLUSTER_COLLAPSE: INTENTS.CLUSTER_COLLAPSE,
    };
    justActivated.forEach((key) => {
      if (ONE_SHOT[key]) this.emitIntent(ONE_SHOT[key]);
    });

    // Continuous gestures: held poses that drive the view.
    const panSpeed = this.config.movement?.panSpeed ?? 0.9;
    activeStates.forEach(state => {
      const stab = this.config.stabilization;
      switch (state) {
        case 'NAV_PAN':
            if (this.lastPalm) {
                const dx = this.smoothedPosition.x - this.lastPalm.x;
                const dy = this.smoothedPosition.y - this.lastPalm.y;
                if (Math.abs(dx) > stab.panDeadzone || Math.abs(dy) > stab.panDeadzone) {
                    const finalDx = dx * (1 / this.zoomLevel) * panSpeed;
                    const finalDy = dy * (1 / this.zoomLevel) * panSpeed;
                    this.emitIntent(INTENTS.PAN, { deltaX: finalDx, deltaY: finalDy });
                }
            }
            break;
        case 'POINTING_MODE':
            if (inspectPos) {
              this.emitIntent(INTENTS.INSPECT_PRECISE, {
                x: Math.max(0, Math.min(1, 1 - inspectPos.x)),
                y: Math.max(0, Math.min(1, inspectPos.y)),
              });
            }
            break;
      }
    });

    if (zoomScale && zoomScale !== 1) {
        const scaleDelta = Math.abs(zoomScale - 1);
        if (scaleDelta > this.config.stabilization.zoomDeadzone) {
            const zoomSpeed = this.config.movement?.zoomSpeed ?? 1.0;
            this.emitIntent(INTENTS.ZOOM, { scale: 1 + (zoomScale - 1) * zoomSpeed });
        }
    }

    this.lastPalm = { ...this.smoothedPosition };

    // Update listeners (like GesturePreview). Attach the live video frame on the
    // main thread so the HUD can draw it (the worker can't transfer the video).
    if (this.onResultsCallback) {
      this.onResultsCallback({ ...data, image: this.video });
    }
  }

  setZoomLevel(level) {
    this.zoomLevel = level;
  }

  setOnResultsCallback(callback) {
    this.onResultsCallback = callback;
  }

  start() {
    this.isActive = true;
    this._lastSentAt = 0;
    this.setState(CONTROLLER_STATES.ACTIVE);
    this._pump();
  }

  stop() {
    this.isActive = false;
    this.setState(CONTROLLER_STATES.IDLE);
    if (this._rafId) cancelAnimationFrame(this._rafId);
    this._rafId = null;
  }

  destroy() {
    this.stop();
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    if (this.recognizer) this.recognizer.close();
    if (this.worker) this.worker.terminate();
    if (this.video) this.video.remove();
    this.isInitialized = false;
  }
}

export default WebcamGestureController;
