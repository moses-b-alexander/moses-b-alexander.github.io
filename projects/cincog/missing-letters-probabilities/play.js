
(() => {
  const records = window.MLRECORDS;
  const root = document.getElementById('play-pilot');
  const el = shortName => document.getElementById('pl-' + shortName);
  const pilots = records.rows.filter(row => row[2] === 0);
  const menu = records.bank[pilots[0][7]];
  const wordSelect = el('select');
  const viewLabels = {whole:'Whole word', first:'First four letters', last:'Last four letters'};
  const pct = probability => (100 * probability).toFixed(2) + '%';
  for (const word of menu) wordSelect.add(new Option(word.toUpperCase(), word));

  function updateTiles(row) {
    const [, , , ,target,view,clue,,positions] = row;
    const tiles = [...target].map((letter, index) => {
      const slot = document.createElement('div');
      slot.className = 'pl-slot';
      const visible = positions.includes(index + 1);
      slot.toggleAttribute('data-hidden', !visible);
      const face = document.createElement('b');
      face.textContent = visible ? letter.toUpperCase() : '·';
      const position = document.createElement('small');
      position.textContent = index + 1;
      slot.append(face,position);
      return slot;
    });
    el('tiles').replaceChildren(...tiles);
    el('tiles').setAttribute('aria-label', viewLabels[view] + ', ' + clue.toUpperCase());
    el('rule').textContent = viewLabels[view];
  }

  function showView(view) {
    const row = pilots.find(row => row[5] === view);
    updateTiles(row);
    const vector = records.vectors[row[1]];
    const fits = menu.map((word,index) => ({word, probability:vector[index]}))
      .filter(item => row[8].map(p => item.word[p-1]).join('') === row[6])
      .sort((a,b) => b.probability - a.probability);
    const winner = menu[vector.indexOf(Math.max(...vector))];
    const fittingMass = fits.reduce((total, item) => total + item.probability, 0);
    const winnerProbability = Math.max(...vector);
    let title, explanation;
    if (view === 'whole') {
      title = 'BASEBALL was the only match.';
      explanation = 'Kev put ' + pct(winnerProbability) + ' on the intact word.';
    } else if (view === 'first') {
      title = 'BASELINE and BASEBALL ranked first and second.';
      explanation = 'Only ' + pct(fittingMass) + ' went to those two words. The other 62 shared ' + pct(1 - fittingMass) + '.';
    } else {
      title = 'BASEBALL took half the fitting probability.';
      explanation = 'Kev gave it ' + pct(winnerProbability) + ' of the full menu and the other five BALL words ' + pct(fittingMass - winnerProbability) + ' combined.';
    }
    el('headline').textContent = title;
    el('explain').textContent = explanation;
    el('why').hidden = view !== 'last';
    el('why').open = false;
    if (view === 'last') el('share').textContent = 'Among the six matches, BASEBALL received ' + pct(winnerProbability / fittingMass) + '.';
    const rows = fits.map(({word,probability}) => {
      const li = document.createElement('li');
      li.className = 'pl-prob-row';
      li.toggleAttribute('data-chosen',word === winner);
      const label = document.createElement('span');
      label.className = 'pl-candidate';
      label.append(word.toUpperCase());
      if (word === winner || word === row[4]) {
        const note = document.createElement('small');
        note.textContent = [word === winner ? 'Kev’s pick' : '',word === row[4] ? 'target' : ''].filter(Boolean).join(' · ');
        label.append(note);
      }
      const track = document.createElement('span');
      track.className = 'pl-track';
      track.setAttribute('aria-hidden','true');
      const bar = document.createElement('i');
      bar.style.width = (100 * probability) + '%';
      track.append(bar);
      const value = document.createElement('b');
      value.textContent = pct(probability);
      li.append(label,track,value);
      return li;
    });
    el('probs').replaceChildren(...rows);
    el('mass').textContent = pct(fittingMass);
    for (const button of root.querySelectorAll('[data-pl-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.plView === view));
    }
    return winner;
  }

  function reveal(guess) {
    el('form').hidden = true;
    el('feedback').hidden = false;
    el('result').hidden = false;
    const winner = showView('first');
    el('target').textContent = winner.toUpperCase();
    const feedback = guess === winner ? 'You matched Kev’s pick. ' : guess ? 'You picked ' + guess.toUpperCase() + '. ' : '';
    el('response').textContent = feedback + 'The target word was ' + pilots[0][4].toUpperCase() + '.';
    el('target').focus({preventScroll:true});
  }

  function reset() {
    el('form').hidden = false;
    el('feedback').hidden = true;
    el('result').hidden = true;
    el('error').hidden = true;
    wordSelect.value = '';
    updateTiles(pilots.find(row => row[5] === 'first'));
  }

  el('form').addEventListener('submit',event => {
    event.preventDefault();
    if (wordSelect.value) reveal(wordSelect.value);
    else { el('error').hidden = false; wordSelect.focus(); }
  });
  wordSelect.addEventListener('change',() => {el('error').hidden = true;});
  el('skip').addEventListener('click',() => reveal(''));
  el('again').addEventListener('click',() => {reset();wordSelect.focus({preventScroll:true});});
  for (const button of root.querySelectorAll('[data-pl-view]')) {
    button.addEventListener('click',() => showView(button.dataset.plView));
  }

  const studies = root.querySelector('.pl-studies');
  const definitions = studies.querySelectorAll('.definition');
  function showDefinition(active) {
    for (const definition of definitions) definition.hidden = definition !== active;
  }
  for (const term of studies.querySelectorAll('.term')) {
    const definition = document.getElementById(term.getAttribute('aria-describedby'));
    const show = () => showDefinition(definition);
    const hide = () => { definition.hidden = true; };
    term.parentElement.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse') show();
    });
    term.parentElement.addEventListener('pointerleave', () => {
      if (!term.matches(':focus-visible')) hide();
    });
    term.addEventListener('focus', show);
    term.addEventListener('blur', hide);
    term.addEventListener('click', show);
  }
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.term-wrap')) showDefinition(null);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') showDefinition(null);
  });
  reset();
})();
