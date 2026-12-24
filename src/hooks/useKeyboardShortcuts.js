import { useEffect } from 'react';

const isTextField = (el) =>
  ['INPUT', 'TEXTAREA', 'SELECT'].includes(el?.tagName) || !!el?.isContentEditable;

/**
 * Global keyboard shortcuts, e.g. { 'ctrl+k': fn, r: fn }. Combinations match exactly, so 'r'
 * leaves Ctrl+R to the browser. While typing, only Escape and Ctrl/Cmd shortcuts fire.
 */
export const useKeyboardShortcuts = (shortcuts) => {
  useEffect(() => {
    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase();
      const ctrl = event.ctrlKey || event.metaKey;

      if (isTextField(event.target) && !ctrl && key !== 'escape') return;
      // Space activates a focused button; don't steal it
      if (key === ' ' && event.target?.tagName === 'BUTTON') return;

      const combination =
        (ctrl ? 'ctrl+' : '') + (event.shiftKey ? 'shift+' : '') + (event.altKey ? 'alt+' : '') + key;
      const handler = shortcuts[combination];
      if (handler) {
        event.preventDefault();
        handler(event);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [shortcuts]);
};

export default useKeyboardShortcuts;
