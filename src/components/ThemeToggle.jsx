import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';

const storageKey = 'accessflow-theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set();
let preference;
let activeTransition;

function readPreference() {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved === 'light' || saved === 'dark' ? saved : undefined;
  } catch {
    return undefined;
  }
}

function getTheme() {
  return document.documentElement.dataset.theme;
}

function applyTheme() {
  const theme = preference ?? (systemTheme.matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#0e1726' : '#f7f9fc';
  listeners.forEach(listener => listener());
}

preference = readPreference();
applyTheme();
systemTheme.addEventListener('change', applyTheme);
window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  preference = readPreference();
  activeTransition?.skipTransition();
  applyTheme();
});

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setTheme(value) {
  preference = value;
  try {
    if (value) localStorage.setItem(storageKey, value);
    else localStorage.removeItem(storageKey);
  } catch { /* Keep the preference for this page. */ }
  activeTransition?.skipTransition();
  if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    applyTheme();
    return;
  }
  const transition = document.startViewTransition(applyTheme);
  activeTransition = transition;
  transition.ready.catch(() => {});
  const clear = () => { if (activeTransition === transition) activeTransition = undefined; };
  transition.finished.then(clear, clear);
}

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getTheme);
  return <button type="button" className="theme-toggle" aria-label="Dark mode"
    aria-pressed={theme === 'dark'} title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
    <span className="theme-thumb" aria-hidden="true" />
    <Sun size={15} aria-hidden="true" />
    <Moon size={15} aria-hidden="true" />
  </button>;
}

export function ThemePreference() {
  const value = useSyncExternalStore(subscribe, () => preference ?? 'system');
  return <div className="theme-preference"><label htmlFor="appearance">Appearance</label>
    <select id="appearance" value={value} onChange={event => setTheme(event.target.value === 'system' ? undefined : event.target.value)}>
      <option value="system">Use device theme</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  </div>;
}
