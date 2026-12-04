(() => {
  'use strict';
  const section = document.getElementById('observed');
  const status = document.getElementById('suite-loading');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'Load decision table';
  button.setAttribute('aria-controls', 'suite-controls');
  status.hidden = true;
  status.after(button);

  let loading = false;
  let observer;
  function script(src) {
    return new Promise((resolve, reject) => {
      const element = document.createElement('script');
      element.src = src;
      element.onload = () => { element.remove(); resolve(); };
      element.onerror = () => { element.remove(); reject(new Error('Could not load ' + src)); };
      document.head.append(element);
    });
  }

  async function load() {
    if (loading || button.hidden) return;
    loading = true;
    observer?.disconnect();
    button.setAttribute('aria-disabled', 'true');
    status.textContent = 'Loading the recorded decisions…';
    status.hidden = false;

    // Local script files also work when a reader opens the offline copy directly.
    const requests = [];
    if (!window.renderObservedDecisions) requests.push(script('observed-table.js'));
    if (!window.C4_OBSERVATIONS) requests.push(script('suite/observations.js'));
    await Promise.allSettled(requests);
    if (!window.renderObservedDecisions || !window.C4_OBSERVATIONS) {
      status.textContent = 'The decision table could not load. You can retry or use the data links below.';
      button.textContent = 'Retry loading decision table';
      button.removeAttribute('aria-disabled');
      loading = false;
      return;
    }

    try {
      window.renderObservedDecisions(window.C4_OBSERVATIONS);
      status.hidden = true;
      if (document.activeElement === button) document.getElementById('suite-study').focus();
    } catch (error) {
      status.textContent = 'The decision table could not be displayed. The data files are linked below.';
      console.error(error);
    }
    button.hidden = true;
  }

  function loadLinkedResults() {
    if (location.hash === '#' + section.id || location.hash.startsWith('#suite-')) load();
  }

  button.addEventListener('click', load);
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) load();
    });
    observer.observe(button);
  }
  window.addEventListener('hashchange', loadLinkedResults);
  loadLinkedResults();
})();
