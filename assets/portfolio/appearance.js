// Portfolio and Cincog share an origin. Keep Cincog's existing theme key for returning readers.
(() => {
  'use strict';
  const palette = document.getElementById('dark-palette');
  const systemMedia = palette.media;
  const settings = [
    {
      id: 'theme', key: 'cincog-experiments.theme', choices: ['system', 'light', 'dark'],
      apply(value) {
        const media = { system: systemMedia, light: 'not all', dark: 'screen' };
        palette.media = media[value];
      }
    },
    {
      id: 'font', key: 'cincog-experiments.font', choices: ['system', 'serif', 'mono'],
      apply(value) { document.documentElement.dataset.font = value; }
    }
  ];

  function restore() {
    for (const setting of settings) {
      let stored;
      try { stored = localStorage.getItem(setting.key); }
      catch { continue; } // The native defaults and in-page controls also work offline.
      const value = setting.choices.includes(stored) ? stored : 'system';
      setting.apply(value);
      const select = document.getElementById(setting.id);
      if (select) select.value = value;
    }
  }

  restore(); // Runs in the head before either page renders.
  document.addEventListener('DOMContentLoaded', () => {
    for (const setting of settings) {
      const select = document.getElementById(setting.id);
      if (!select) continue; // A cached Cincog header can have just the theme control.
      document.getElementById(setting.id + '-control').hidden = false;
      select.addEventListener('change', () => {
        setting.apply(select.value);
        try {
          if (select.value === 'system') localStorage.removeItem(setting.key);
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
