import React, { useState, useEffect } from 'react';
import { formatYear } from '../utils/graph';
import styles from '../styles/components/TimelineControl.module.css';

const STEP_MS = 120;

/** Steps through the years that have innovations; a linear scale would spend 99% of its length before 10,000 BCE. */
const TimelineControl = React.memo(({ years, currentYear, undatedCount, onChange }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const last = years.length - 1;
  // Last known year not after currentYear, which may come from a share link
  const index = Math.max(0, years.findLastIndex((y) => y <= currentYear));
  const playing = isPlaying && index < last;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => onChange(years[index + 1]), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, index, years, onChange]);

  const handlePlayToggle = () => {
    if (!playing && index === last) onChange(years[0]);
    setIsPlaying(!playing);
  };

  const playLabel = playing ? 'Pause history' : 'Play history';

  return (
    <div className={styles.container}>
      <div className={styles.controls}>
        <button className={styles.playButton} onClick={handlePlayToggle} title={playLabel} aria-label={playLabel}>
          {playing ? '⏸' : '▶'}
        </button>
        <div className={styles.sliderWrapper}>
          <input
            type="range"
            min={0}
            max={last}
            value={index}
            aria-label="Year"
            aria-valuetext={formatYear(years[index])}
            onChange={(e) => {
              setIsPlaying(false);
              onChange(years[Number(e.target.value)]);
            }}
            className={styles.slider}
          />
        </div>
        <div className={styles.yearDisplay}>{formatYear(years[index])}</div>
      </div>
      {undatedCount > 0 && (
        <div className={styles.note}>{undatedCount} innovations without a date are hidden</div>
      )}
    </div>
  );
});

TimelineControl.displayName = 'TimelineControl';

export default TimelineControl;
