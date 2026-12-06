(() => {
  const section = document.getElementById('distributions');
  const picker = section.querySelector('.distribution-window');
  const all = picker.querySelector('input[value="all"]');
  const range = picker.querySelector('.window-range');
  const compare = section.querySelector('#training-differences');
  const reading = section.querySelector('#distribution-reading');
  const rawReading = reading.textContent;
  const cells = section.querySelectorAll('.distribution-table td');

  for (const cell of cells) {
    cell.dataset.all = cell.textContent.trim();
  }

  function render() {
    const choice = picker.querySelector('input:checked');
    for (const cell of cells) {
      const difference = compare.checked && cell.getAttribute('data-diff-' + choice.value);
      const [mean, sd] = difference ? difference.split(' ') : cell.dataset[choice.value].split(' ± ');
      cell.firstChild.nodeValue = (difference ? 'Δmean ' : '') + mean + ' ';
      cell.querySelector('.distribution-sd').textContent = (difference ? 'ΔSD ' : '± ') + sd;
    }
    range.textContent = choice.dataset.range;
  }

  function showComparison() {
    reading.textContent = compare.checked
      ? 'Training shows mean ± SD. The model columns show model minus training for the mean (Δmean) and standard deviation (ΔSD). A positive ΔSD means more variation in the model.'
      : rawReading;
    render();
  }

  function reset() {
    all.checked = true;
    compare.checked = false;
    showComparison();
  }

  reset();
  picker.hidden = false;
  compare.closest('label').hidden = false;
  picker.addEventListener('change', render);
  compare.addEventListener('change', showComparison);
  window.addEventListener('pageshow', event => {
    if (event.persisted) reset();
  });
})();
