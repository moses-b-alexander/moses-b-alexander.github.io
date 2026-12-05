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
  const settings = [
    {
      id: 'theme', key: 'cincog-experiments.theme', defaultValue: 'system', choices: ['system', 'light', 'dark'],
      apply(value) {
        const media = { system: systemMedia, light: 'not all', dark: 'screen' };
        palette.media = media[value];
      }
    },
    {
      id: 'font', key: 'cincog-experiments.font', defaultValue: 'serif', choices: ['serif', 'system', 'mono'],
      apply(value) { document.documentElement.dataset.font = value; }
    }
  ];

  function restore() {
    for (const setting of settings) {
      let stored;
      try { stored = localStorage.getItem(setting.key); }
      catch { continue; } // The native defaults and in-page controls also work offline.
      const value = setting.choices.includes(stored) ? stored : setting.defaultValue;
      setting.apply(value);
      const select = document.getElementById(setting.id);
      if (select) select.value = value;
    }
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
    for (const setting of settings) {
      const select = document.getElementById(setting.id);
      if (!select) continue; // A cached Cincog header can have just the theme control.
      document.getElementById(setting.id + '-control').hidden = false;
      select.addEventListener('change', () => {
        setting.apply(select.value);
        try {
          if (select.value === setting.defaultValue) localStorage.removeItem(setting.key);
          else localStorage.setItem(setting.key, select.value);
        } catch { /* The choice still applies to this page. */ }
      });
    }
    restore();
  });
  window.addEventListener('storage', event => {
    if (event.key === null || settings.some(setting => setting.key === event.key)) restore();
  });
  window.addEventListener('pageshow', () => {
    // History traversal can restore native select values after pageshow.
    window.setTimeout(restore, 0);
  });
})();
