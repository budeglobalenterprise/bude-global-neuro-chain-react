import { useEffect, useRef } from 'react';
import { intentBus } from '../gesture/IntentBus.js';
import { INTENTS } from '../gesture/types.js';
import styles from '../styles/components/AirCursor.module.css';

const CLICKABLE = 'button, a, input, select, textarea, label, summary, [role="button"]';

/** The air mouse pointer. Only draws; InventInteractionAdapter does the clicking. */
const AirCursor = () => {
  const ref = useRef(null);

  // Moves the element directly: a React render per camera frame would be wasted work
  useEffect(() => {
    const stops = [
      intentBus.subscribe(INTENTS.CURSOR, ({ payload: { x, y, down } }) => {
        const el = ref.current;
        const px = x * window.innerWidth;
        const py = y * window.innerHeight;
        el.style.transform = `translate(${px}px, ${py}px)`;
        el.dataset.shown = 'true';
        el.dataset.down = String(down);
        el.dataset.target = String(Boolean(document.elementFromPoint(px, py)?.closest(CLICKABLE)));
      }),
      intentBus.subscribe(INTENTS.CURSOR_END, () => {
        ref.current.dataset.shown = 'false';
      })
    ];
    return () => stops.forEach((stop) => stop());
  }, []);

  return (
    <div ref={ref} className={styles.cursor} data-shown="false" aria-hidden="true">
      <div className={styles.ring} />
    </div>
  );
};

export default AirCursor;
