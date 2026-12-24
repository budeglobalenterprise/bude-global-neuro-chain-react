import React from 'react';
import styles from '../styles/components/DetailPanel.module.css';
import { sanitizeHTML } from '../config/security.js';
import { edgeKey, formatYear } from '../utils/graph';
import SourceLink from './SourceLink';

const TagList = ({ title, tags }) => (
  tags?.length > 0 && (
    <div className={styles.section}>
      <h3>{title}</h3>
      <div className={styles.tags}>
        {tags.map((tag) => <span key={tag} className={styles.tag}>{tag}</span>)}
      </div>
    </div>
  )
);

const LinkList = ({ title, nodes, refsFor, onNodeSelect }) => (
  nodes.length > 0 && (
    <div className={styles.section}>
      <h3>{title} ({nodes.length})</h3>
      <div className={styles.tags}>
        {nodes.map((n) => (
          <span key={n.id} className={styles.link}>
            <button className={`${styles.tag} ${styles.tagLink}`} onClick={() => onNodeSelect(n)}>
              {n.label}
            </button>
            <SourceLink refs={refsFor(n.id)} />
          </span>
        ))}
      </div>
    </div>
  )
);

const DetailPanel = React.memo(({ node, cluster, builtOn, ledTo, refs, onClose, onNodeSelect, onFindPath }) => {
  if (!node) return null;

  return (
    <div className={styles.panel}>
      <button className={styles.closeBtn} onClick={onClose} aria-label="Close details">×</button>
      
      <div className={styles.header}>
        <div className={styles.clusterBadge} style={{ borderColor: cluster?.color, color: `color-mix(in srgb, ${cluster?.color} var(--cluster-tint), #000)` }}>
            {cluster?.label || node.cluster}
        </div>
        <h2 className={styles.title}>{node.label}</h2>
        {node.year !== undefined && <div className={styles.year}>{formatYear(node.year)}</div>}
      </div>

      <div className={styles.content}>
        {node.status && (
          <div className={styles.metaGrid}>
            <div className={styles.metaItem}>
              <label>Status</label>
              <span className={styles.statusValue}>{node.status}</span>
            </div>
            {node.maturity !== undefined && (
              <div className={styles.metaItem}>
                <label>Maturity</label>
                <div className={styles.meter}>
                  <div className={styles.meterFill} style={{ width: `${node.maturity}%` }}></div>
                </div>
              </div>
            )}
          </div>
        )}

        <LinkList title="Built on" nodes={builtOn} refsFor={(id) => refs.get(edgeKey(id, node.id))} onNodeSelect={onNodeSelect} />
        <LinkList title="Led to" nodes={ledTo} refsFor={(id) => refs.get(edgeKey(node.id, id))} onNodeSelect={onNodeSelect} />

        {/* Description */}
        {node.description && (
            <div className={styles.section}>
                <h3>Description</h3>
                <div className={styles.description} dangerouslySetInnerHTML={{ __html: sanitizeHTML(typeof node.description === 'object' ? node.description.body : node.description) }} />
                <p className={styles.credit}>
                  Text from{' '}
                  {node.wikiUrl
                    ? <a href={node.wikiUrl} target="_blank" rel="noreferrer">Wikipedia</a>
                    : 'Wikipedia'}
                  , <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>
                </p>
            </div>
        )}

        <TagList title="Key Contributors" tags={node.contributors} />
        <TagList title="Related Technologies" tags={node.technologies} />

        {/* Actions */}
        <div className={styles.actions}>
            <button className={styles.actionBtn} onClick={onFindPath}>
              🧭 Find Path
            </button>
            {node.wikiUrl && (
              <button 
                className={styles.actionBtn}
                onClick={() => window.open(node.wikiUrl, '_blank', 'noopener')}
                title="View on Wikipedia"
              >
                📖 View Source
              </button>
            )}
            <button 
              className={styles.actionBtn}
              onClick={() => {
                const blob = new Blob([JSON.stringify(node, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${node.id}-data.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              title="Export node data as JSON"
            >
              💾 Export Data
            </button>
        </div>

      </div>
    </div>
  );
});

DetailPanel.displayName = 'DetailPanel';

export default DetailPanel;
