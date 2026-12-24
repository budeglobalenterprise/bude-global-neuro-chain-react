import React, { useState } from 'react';
import styles from '../styles/components/Controls.module.css';
import { exportToPNG } from '../utils/exportHelpers';
import { soundManager } from '../utils/SoundManager';

const Controls = React.memo(({
  animating,
  onResetView,
  onToggleAnimation,
  onExportData,
  onExportSVG,
  onShare,
  onToggleSettings,
  timelineOpen,
  onToggleTimeline,
  pathOpen,
  onTogglePath,
  view3d,
  onToggle3D,
  canvasRef
}) => {
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [shareLabel, setShareLabel] = useState('Copy Share Link');

  const runExport = (exporter) => () => {
    exporter();
    setShowExportMenu(false);
  };

  const handleShareLink = async () => {
    try {
      await onShare();
      setShareLabel('Link copied');
    } catch {
      setShareLabel('Copy it from the address bar');
    }
    setTimeout(() => setShareLabel('Copy Share Link'), 2500);
  };

  const [isMuted, setIsMuted] = useState(!soundManager.enabled);

  const handleToggleMute = () => {
    const enabled = soundManager.toggleMute();
    setIsMuted(!enabled);
    if (enabled) soundManager.playClick();
  };

  return (
    <div className={styles.controls}>
      <button
        className={styles.controlBtn}
        onClick={onToggleSettings}
        title="View Settings"
        aria-label="View Settings"
      >
        <span className={styles.icon}>⚙️</span>
      </button>

      <button
        className={styles.controlBtn}
        onClick={onResetView}
        title="Reset View (R)"
        aria-label="Reset View (R)"
      >
        <span className={styles.icon}>⟲</span>
      </button>

      <button
        className={`${styles.controlBtn} ${animating ? styles.active : ''}`}
        onClick={onToggleAnimation}
        title={animating ? 'Pause (Space)' : 'Play (Space)'}
        aria-label={animating ? 'Pause (Space)' : 'Play (Space)'}
      >
        <span className={styles.icon}>{animating ? '⏸' : '▶'}</span>
      </button>

      <button
        className={`${styles.controlBtn} ${isMuted ? styles.muted : ''}`}
        onClick={handleToggleMute}
        title="Toggle Sound"
        aria-label="Toggle Sound"
      >
        <span className={styles.icon}>{isMuted ? '🔇' : '🔊'}</span>
      </button>
      
      <button
        className={`${styles.controlBtn} ${timelineOpen ? styles.active : ''}`}
        onClick={onToggleTimeline}
        aria-pressed={timelineOpen}
        title="Timeline"
        aria-label="Timeline"
      >
        <span className={styles.icon}>⏳</span>
      </button>

      <button
        className={`${styles.controlBtn} ${pathOpen ? styles.active : ''}`}
        onClick={onTogglePath}
        aria-pressed={pathOpen}
        title="Find a path between two innovations"
        aria-label="Find a path between two innovations"
      >
        <span className={styles.icon}>🧭</span>
      </button>

      <button
        className={`${styles.controlBtn} ${view3d ? styles.active : ''}`}
        onClick={onToggle3D}
        aria-pressed={view3d}
        title="3D view"
        aria-label="3D view"
      >
        <strong>3D</strong>
      </button>

      <div className={styles.separator} />
      
      <div className={styles.exportGroup}>
        <button
          className={styles.controlBtn}
          onClick={() => setShowExportMenu(!showExportMenu)}
          title="Export Options"
          aria-label="Export Options"
        >
          <span className={styles.icon}>↓</span>
        </button>
        
        {showExportMenu && (
          <div className={styles.exportMenu}>
            <button onClick={runExport(() => exportToPNG(canvasRef, 'bude-global-neuro-chain.png'))} className={styles.exportOption}>
              📷 Export PNG
            </button>
            <button onClick={runExport(onExportSVG)} className={styles.exportOption}>
              🎨 Export SVG
            </button>
            <button onClick={runExport(onExportData)} className={styles.exportOption}>
              📄 Export JSON
            </button>
            <button onClick={handleShareLink} className={styles.exportOption}>
              🔗 {shareLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

Controls.displayName = 'Controls';

export default Controls;
