(() => {
  const section = document.getElementById('distributions');
  const picker = section.querySelector('.distribution-window');
  const all = picker.querySelector('input[value="all"]');
  const range = picker.querySelector('.window-range');
  const cells = section.querySelectorAll('.distribution-table td');

  for (const cell of cells) {
    cell.dataset.all = cell.textContent.trim();
  }

  function showWindow(choice) {
    for (const cell of cells) {
      const [mean, deviation] = cell.dataset[choice.value].split(' ± ');
      cell.firstChild.nodeValue = mean + ' ';
      cell.querySelector('.distribution-sd').textContent = '± ' + deviation;
    }
    range.textContent = choice.dataset.range;
  }

  function selectAll() {
    all.checked = true;
    showWindow(all);
  }

  selectAll();
  picker.hidden = false;
  picker.addEventListener('change', event => showWindow(event.target));
  window.addEventListener('pageshow', event => {
    if (event.persisted) selectAll();
  });
})();
