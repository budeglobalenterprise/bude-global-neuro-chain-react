import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import useKeyboardShortcuts from '../src/hooks/useKeyboardShortcuts';

const Harness = ({ shortcuts }) => {
  useKeyboardShortcuts(shortcuts);
  return <input />;
};

describe('useKeyboardShortcuts', () => {
  it('leaves typing alone but still allows Escape and Ctrl+K in a field', () => {
    const shortcuts = { r: vi.fn(), ' ': vi.fn(), arrowup: vi.fn(), escape: vi.fn(), 'ctrl+k': vi.fn() };
    render(<Harness shortcuts={shortcuts} />);
    const input = screen.getByRole('textbox');

    ['r', ' ', 'ArrowUp'].forEach((key) => {
      expect(fireEvent.keyDown(input, { key })).toBe(true); // true = default not prevented
    });
    expect(shortcuts.r).not.toHaveBeenCalled();
    expect(shortcuts[' ']).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.keyDown(input, { key: 'k', ctrlKey: true });
    expect(shortcuts.escape).toHaveBeenCalledOnce();
    expect(shortcuts['ctrl+k']).toHaveBeenCalledOnce();
  });

  it('fires on the page, but leaves Ctrl+R to the browser', () => {
    const r = vi.fn();
    render(<Harness shortcuts={{ r }} />);
    expect(fireEvent.keyDown(document.body, { key: 'r', ctrlKey: true })).toBe(true);
    expect(r).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'r' });
    expect(r).toHaveBeenCalledOnce();
  });
});
