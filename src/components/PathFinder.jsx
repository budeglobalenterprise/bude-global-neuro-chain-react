import React, { useMemo, useState } from 'react';
import { edgeKey, formatYear } from '../utils/graph';
import SourceLink from './SourceLink';
import styles from '../styles/components/PathFinder.module.css';

const NodeInput = ({ label, value, nodeById, idByLabel, onChange }) => {
  const [text, setText] = useState(null); // null = show the chosen node's label
  return (
    <label className={styles.field}>
      <span>{label}</span>
      <input
        list="path-finder-nodes"
        placeholder="Type an innovation"
        value={text ?? nodeById.get(value)?.label ?? ''}
        onChange={(e) => {
          const id = idByLabel.get(e.target.value.trim().toLowerCase()) ?? null;
          setText(id ? null : e.target.value);
          onChange(id);
        }}
      />
    </label>
  );
};

const PathFinder = ({ nodes, route, path, refs, onRouteChange, onStepClick, onClose }) => {
  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const idByLabel = useMemo(() => new Map(nodes.map((n) => [n.label.toLowerCase(), n.id])), [nodes]);
  const { from, to } = route;
  const fields = { nodeById, idByLabel };

  return (
    <section className={styles.panel} aria-label="Path finder">
      <button className={styles.closeBtn} onClick={onClose} aria-label="Close path finder">×</button>
      <h3>How did one lead to the other?</h3>
      <NodeInput label="From" value={from} {...fields} onChange={(id) => onRouteChange({ from: id, to })} />
      <NodeInput label="To" value={to} {...fields} onChange={(id) => onRouteChange({ from, to: id })} />
      <datalist id="path-finder-nodes">
        {nodes.map((n) => <option key={n.id} value={n.label} />)}
      </datalist>

      <div aria-live="polite">
        {path && (
          <>
            <ol className={styles.steps}>
              {path.map((id, i) => {
                const node = nodeById.get(id);
                return (
                  <li key={id}>
                    {i > 0 && (
                      <div className={styles.arrow}>
                        ↓ <SourceLink refs={refs.get(edgeKey(path[i - 1], id))} />
                      </div>
                    )}
                    <button onClick={() => onStepClick(id)}>
                      {node.label}
                      {node.year !== undefined && <small>{formatYear(node.year)}</small>}
                    </button>
                  </li>
                );
              })}
            </ol>
            <p className={styles.note}>
              Shortest route through the links in this dataset. It shows influence, not proof of historical cause.
              Steps marked “source” link to an article that describes the connection.
            </p>
          </>
        )}
        {from && to && !path && (
          <p className={styles.note}>
            No route from {nodeById.get(from)?.label} to {nodeById.get(to)?.label}.{' '}
            <button className={styles.inline} onClick={() => onRouteChange({ from: to, to: from })}>
              Try the other direction
            </button>
          </p>
        )}
      </div>
    </section>
  );
};

export default PathFinder;
