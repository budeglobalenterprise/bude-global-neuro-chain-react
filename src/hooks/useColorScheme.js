import { useEffect, useState, useSyncExternalStore } from 'react';

const KEY = 'color-scheme';
const systemLight = window.matchMedia('(prefers-color-scheme: light)');
const subscribe = (onChange) => {
  systemLight.addEventListener('change', onChange);
  return () => systemLight.removeEventListener('change', onChange);
};
const read = () => {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
};

/** scheme is 'light' | 'dark' | 'system'; isLight is what that currently resolves to. */
export default function useColorScheme() {
  const [scheme, setScheme] = useState(read);
  const isSystemLight = useSyncExternalStore(subscribe, () => systemLight.matches);

  // global.css reads this tag; index.html sets it before first paint
  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = scheme === 'system' ? 'light dark' : scheme;
  }, [scheme]);

  // Changed in another tab
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === KEY || e.key === null) setScheme(read());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const choose = (next) => {
    setScheme(next);
    try {
      if (next === 'system') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, next);
    } catch {
      // Storage blocked: the choice lasts until reload
    }
  };

  return { scheme, setScheme: choose, isLight: scheme === 'system' ? isSystemLight : scheme === 'light' };
}
