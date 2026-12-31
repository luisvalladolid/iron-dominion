/* Loaded in <head> without defer so the right theme is set before first paint. */
(() => {
  'use strict';
  const KEY = 'dominion_theme', root = document.documentElement, system = matchMedia('(prefers-color-scheme: light)');
  const stored = () => { try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; } catch { return null; } };
  const apply = () => {
    const theme = stored() || (system.matches ? 'light' : 'dark');
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f1f3f3' : '#0f1214');
    document.querySelectorAll('[data-theme-toggle]').forEach((b) => {
      const next = theme === 'light' ? 'dark' : 'light';
      b.setAttribute('aria-label', `Switch to ${next} theme`);
      b.title = `Switch to ${next} theme`;
    });
  };
  apply();
  system.addEventListener('change', apply);
  addEventListener('storage', (e) => { if (e.key === KEY) apply(); });
  document.addEventListener('DOMContentLoaded', () => {
    apply();
    document.querySelectorAll('[data-theme-toggle]').forEach((b) => b.addEventListener('click', () => {
      try { localStorage.setItem(KEY, root.dataset.theme === 'light' ? 'dark' : 'light'); } catch { root.dataset.theme = root.dataset.theme === 'light' ? 'dark' : 'light'; return; }
      apply();
    }));
  });
})();
