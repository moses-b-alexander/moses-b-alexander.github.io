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
      cell.firstChild.nodeValue = mean + ' ';
      cell.querySelector('.distribution-sd').textContent = difference ? sd : '± ' + sd;
    }
    range.textContent = choice.dataset.range;
  }

  function showComparison() {
    reading.textContent = compare.checked
      ? 'Training shows mean ± SD. Yardage and Role show model minus training, with the mean difference on top and the SD difference below.'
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
