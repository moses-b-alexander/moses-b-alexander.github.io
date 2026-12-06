// Portfolio and Cincog share an origin. Keep Cincog's existing theme key for returning readers.
(() => {
  'use strict';
  const url = new URL(location.href);
  // Project directory links and explicit index links share one bookmarkable address.
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical && url.pathname.endsWith('/') && new URL(canonical.href).pathname === url.pathname + 'index.html') {
    url.pathname += 'index.html';
  }
  // Old shared links carried the sender's appearance. Keep the reader's saved settings.
  if (url.searchParams.has('font') || url.searchParams.has('theme')) {
    url.searchParams.delete('font');
    url.searchParams.delete('theme');
  }
  if (url.href !== location.href) {
    try { history.replaceState(history.state, '', url); }
    catch { /* Appearance controls still work if history updates are unavailable. */ }
  }
  const palette = document.getElementById('dark-palette');
  const systemMedia = palette.media;
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
  const themeKey = 'cincog-experiments.theme';
  const fontKey = 'cincog-experiments.font';
  let theme = 'system';
  let font = 'serif';

  function isDark() {
    return theme === 'dark' || (theme === 'system' && systemDark.matches);
  }

  function applyTheme() {
    const media = { system: systemMedia, light: 'not all', dark: 'screen' };
    palette.media = media[theme];
    const toggle = document.getElementById('theme');
    if (!toggle) return; // The palette is set in the head before the header exists.
    toggle.setAttribute('aria-pressed', String(isDark()));
  }

  function applyFont() {
    document.documentElement.dataset.font = font;
    const select = document.getElementById('font');
    if (select) select.value = font;
  }

  function saveChoice(key, value, defaultValue) {
    try {
      if (value === defaultValue) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch { /* Keep the current page usable when storage is unavailable. */ }
  }

  function restore() {
    try {
      const savedTheme = localStorage.getItem(themeKey);
      const savedFont = localStorage.getItem(fontKey);
      theme = ['light', 'dark'].includes(savedTheme) ? savedTheme : 'system';
      font = ['system', 'mono'].includes(savedFont) ? savedFont : 'serif';
    } catch { /* Use the choices held in memory for this page. */ }
    applyTheme();
    applyFont();
  }

  function enableProjectMenu() {
    const toggle = document.getElementById('project-toggle');
    if (!toggle) return;
    const group = toggle.parentElement;
    const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
    const close = () => toggle.setAttribute('aria-expanded', 'false');
    toggle.hidden = false;
    toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(!isOpen())));
    group.addEventListener('keydown', event => {
      if (event.key === 'Escape' && isOpen()) {
        close();
        toggle.focus();
      }
    });
    group.addEventListener('focusout', event => {
      if (!group.contains(event.relatedTarget)) close();
    });
    document.addEventListener('click', event => {
      if (!group.contains(event.target) || event.target.closest('a')) close();
    });
  }

  restore(); // Runs in the head before either page renders.
  document.addEventListener('DOMContentLoaded', () => {
    enableProjectMenu();
    restore();
    document.getElementById('theme').addEventListener('click', () => {
      const nextDark = !isDark();
      if (nextDark === systemDark.matches) theme = 'system';
      else theme = nextDark ? 'dark' : 'light';
      applyTheme();
      saveChoice(themeKey, theme, 'system');
    });
    const select = document.getElementById('font');
    select.addEventListener('change', () => {
      font = select.value;
      applyFont();
      saveChoice(fontKey, font, 'serif');
    });
    document.getElementById('theme-control').hidden = false;
    document.getElementById('font-control').hidden = false;
  });
  systemDark.addEventListener('change', applyTheme);
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === themeKey || event.key === fontKey) restore();
  });
  window.addEventListener('pageshow', () => {
    // History traversal can restore native select values after pageshow.
    window.setTimeout(restore, 0);
  });
})();
