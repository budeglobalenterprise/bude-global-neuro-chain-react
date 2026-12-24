import React, { useState, useMemo } from 'react';
import { validateDataSchema } from '../config/security.js';
import styles from '../styles/components/DataEditor.module.css';

const DataEditor = React.memo(({ data, onDataUpdate }) => {
  const [selectedDataKey, setSelectedDataKey] = useState('clusters');
  const [draft, setDraft] = useState(null); // null = no unsaved edits
  const [error, setError] = useState(null);

  const saved = useMemo(() => JSON.stringify(data[selectedDataKey], null, 2), [data, selectedDataKey]);
  const editorContent = draft ?? saved;

  const reset = () => {
    setDraft(null);
    setError(null);
  };

  const handleEditorChange = (e) => {
    setDraft(e.target.value);
    try {
      JSON.parse(e.target.value);
      setError(null);
    } catch {
      setError('Invalid JSON');
    }
  };

  const handleApply = () => {
    let parsed;
    try {
      parsed = JSON.parse(editorContent);
    } catch {
      setError('Invalid JSON');
      return;
    }
    const { valid, errors } = validateDataSchema(parsed, selectedDataKey);
    if (!valid) {
      setError(errors[0] + (errors.length > 1 ? ` (+${errors.length - 1} more)` : ''));
      return;
    }
    onDataUpdate(selectedDataKey, parsed);
    reset();
  };

  const handleFormat = () => {
    try {
      setDraft(JSON.stringify(JSON.parse(editorContent), null, 2));
    } catch {
      setError('Invalid JSON');
    }
  };

  return (
    <>
      <div className={styles.dataSelector}>
        <select
          value={selectedDataKey}
          aria-label="Data file"
          onChange={(e) => {
            setSelectedDataKey(e.target.value);
            reset();
          }}
        >
          <option value="clusters">clusters.json</option>
          <option value="nodes">nodes.json</option>
          <option value="edges">edges.json</option>
          <option value="descriptions">descriptions.json</option>
        </select>
      </div>

      <div className={styles.editorToolbar}>
        <button className={`${styles.editorBtn} ${styles.primary}`} onClick={handleApply}>
          Apply Changes
        </button>
        <button className={styles.editorBtn} onClick={reset}>
          Reset
        </button>
        <button className={styles.editorBtn} onClick={handleFormat}>
          Format
        </button>
      </div>

      <div className={styles.panelContent}>
        <textarea
          className={styles.jsonEditor}
          aria-label="JSON editor"
          value={editorContent}
          onChange={handleEditorChange}
          spellCheck={false}
        />
      </div>

      <div className={styles.statusBar}>
        <div className={styles.statusIndicator}>
          <span className={`${styles.statusDot} ${error ? styles.error : ''}`} />
          <span>{error || 'Valid JSON'}</span>
        </div>
        <span>{data.nodes?.length || 0} nodes</span>
      </div>
    </>
  );
});

DataEditor.displayName = 'DataEditor';

export default DataEditor;
