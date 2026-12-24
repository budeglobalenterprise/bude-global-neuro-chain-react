import React, { useState } from 'react';
import styles from '../styles/components/HelpModal.module.css';

const HelpModal = React.memo(() => {
  const [isOpen, setIsOpen] = useState(false);

  const toggleOpen = () => setIsOpen(!isOpen);

  React.useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
        setIsOpen(prev => !prev);
      }
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) {
    return (
      <button 
        className={styles.helpButton} 
        onClick={toggleOpen}
        title="Help & Shortcuts (?)"
      >
        ?
      </button>
    );
  }

  return (
    <div className={styles.overlay} onClick={() => setIsOpen(false)}>
      <div className={styles.modal} onClick={e => e.stopPropagation()}>
        <div className={styles.header}>
          <h2>Neuro-Chain Guide</h2>
          <button className={styles.closeBtn} aria-label="Close help" onClick={() => setIsOpen(false)}>×</button>
        </div>
        
        <div className={styles.content}>
          <section className={styles.section}>
            <h3>Navigation</h3>
            <ul className={styles.list}>
              <li><span className={styles.key}>Drag</span> Pan View</li>
              <li><span className={styles.key}>Scroll</span> Zoom In/Out</li>
              <li><span className={styles.key}>Click Node</span> Focus & Details</li>
              <li><span className={styles.key}>Arrow Keys</span> Pan View</li>
              <li><span className={styles.key}>3D button</span> Then drag or use arrows to turn, Shift + drag to move</li>
            </ul>
          </section>
          
          <section className={styles.section}>
            <h3>Shortcuts</h3>
            <ul className={styles.list}>
              <li><span className={styles.key}>Ctrl</span> + <span className={styles.key}>K</span> Search</li>
              <li><span className={styles.key}>Space</span> Pause Animation</li>
              <li><span className={styles.key}>R</span> Reset Camera</li>
              <li><span className={styles.key}>Esc</span> Close Details or Path</li>
              <li><span className={styles.key}>?</span> Toggle Help</li>
            </ul>
          </section>

          <section className={styles.section}>
            <h3>Metrics Legend</h3>
            <div className={styles.metricItem}>
                <strong>Density</strong>
                <p>Average connections per node. Higher means a more interconnected, mature network.</p>
            </div>
            <div className={styles.metricItem}>
                <strong>Clusters</strong>
                <p>Distinct fields of innovation. Nodes are color-coded by their primary cluster.</p>
            </div>
          </section>

          <section className={styles.section}>
             <h3>Visuals</h3>
             <ul className={styles.visualList}>
                 <li><span className={styles.dot} style={{background: '#ff6b35'}}></span> Fire</li>
                 <li><span className={styles.dot} style={{background: '#4cc9f0'}}></span> Information</li>
                 <li><span className={styles.dot} style={{background: '#2a9d8f'}}></span> Biological</li>
             </ul>
             <p className={styles.note}>
                 Larger nodes represent highly connected "Hub" innovations foundational to many others.
             </p>
          </section>
        </div>
      </div>
    </div>
  );
});

HelpModal.displayName = 'HelpModal';

export default HelpModal;
