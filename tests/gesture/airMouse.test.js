import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InventInteractionAdapter } from '../../src/gesture/InventInteractionAdapter.js';
import { intentBus } from '../../src/gesture/IntentBus.js';
import { INTENTS, createIntentEvent } from '../../src/gesture/types.js';

let adapter;
let platform;
const move = (x, y, down = false) => intentBus.emit(createIntentEvent(INTENTS.CURSOR, { x, y, down }));
const under = (html) => {
  document.body.innerHTML = html;
  const el = document.body.firstElementChild;
  document.elementFromPoint = () => el;
  return el;
};

beforeEach(() => {
  platform = { hoverNode: vi.fn(), selectNode: vi.fn(), pan: vi.fn() };
  adapter = new InventInteractionAdapter(platform);
  adapter.start();
});
afterEach(() => {
  adapter.stop();
  delete document.elementFromPoint;
});

describe('air mouse', () => {
  it('clicks a button once, when the pinch opens', () => {
    const clicked = vi.fn();
    under('<button>Go</button>').addEventListener('click', clicked);
    move(0.5, 0.5, true);
    expect(clicked).not.toHaveBeenCalled();
    move(0.505, 0.5);
    move(0.5, 0.5);
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('selects the node where the pinch began', () => {
    under('<canvas role="img"></canvas>');
    move(0.5, 0.5, true);
    move(0.505, 0.5);
    expect(platform.selectNode).toHaveBeenCalledWith(0.5, 0.5);
  });

  it('drags the network instead of clicking', () => {
    under('<canvas role="img"></canvas>');
    move(0.5, 0.5, true);
    move(0.6, 0.5, true);
    move(0.7, 0.5, true);
    move(0.7, 0.5);
    expect(platform.pan.mock.calls[0][0]).toBeCloseTo((0.1 * window.innerWidth) / 100);
    expect(platform.selectNode).not.toHaveBeenCalled();
  });

  it('does not click when the hand disappears', () => {
    const clicked = vi.fn();
    under('<button>Go</button>').addEventListener('click', clicked);
    move(0.5, 0.5, true);
    intentBus.emit(createIntentEvent(INTENTS.CURSOR_END));
    move(0.5, 0.5);
    expect(clicked).not.toHaveBeenCalled();
  });
});
