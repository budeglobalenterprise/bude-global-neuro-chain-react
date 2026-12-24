import { beforeEach, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import useColorScheme from '../src/hooks/useColorScheme';

const meta = () => document.querySelector('meta[name="color-scheme"]').content;

beforeEach(() => {
  localStorage.clear();
  document.head.innerHTML = '<meta name="color-scheme" content="light dark">';
});

it('follows the system by default, pins a choice, and can return to system', () => {
  const { result } = renderHook(() => useColorScheme());
  expect([result.current.scheme, result.current.isLight, meta()]).toEqual(['system', false, 'light dark']);

  act(() => result.current.setScheme('light'));
  expect([result.current.isLight, meta(), localStorage.getItem('color-scheme')]).toEqual([true, 'light', 'light']);

  act(() => result.current.setScheme('system'));
  expect([result.current.isLight, meta(), localStorage.getItem('color-scheme')]).toEqual([false, 'light dark', null]);
});

it('ignores an unknown stored value', () => {
  localStorage.setItem('color-scheme', 'purple');
  expect(renderHook(() => useColorScheme()).result.current.scheme).toBe('system');
});
