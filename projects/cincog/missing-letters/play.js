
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
  }

  function reveal(guess) {
    const target = pilots[0][4];
    el('target').textContent = target.toUpperCase();
    el('response').textContent = guess === target ? 'You picked BASEBALL. Kev didn’t choose this word. From BASE, it chose BASELINE.'
      : guess === 'baseline' ? 'You picked BASELINE. Kev chose this word from BASE.'
      : guess ? 'You chose ' + guess.toUpperCase() + '. Its first four letters spell ' + guess.slice(0,4).toUpperCase() + '. Kev chose BASELINE from BASE.'
      : 'Two menu words begin with BASE. Kev chose BASELINE.';
    el('form').hidden = true;
    el('feedback').hidden = false;
    el('result').hidden = false;
    showView('first');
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

  function summary(host, rules, study, reference) {
    const groups = new Map();
    for (const row of records.rows.filter(row => row[2] === study)) {
      const group = groups.get(row[5]) || {hits:0,n:0};
      const vector = records.vectors[row[1]];
      const winner = records.bank[row[7]][vector.indexOf(Math.max(...vector))];
      group.hits += Number(winner === row[4]);
      group.n += 1;
      groups.set(row[5],group);
    }
    for (const [rule,label] of rules) {
      const compared = groups.get(rule), baseline = groups.get(reference);
      const points = 100*(compared.hits/compared.n - baseline.hits/baseline.n);
      const item=document.createElement('div');
      const term=document.createElement('dt'), value=document.createElement('dd'), delta=document.createElement('small');
      term.textContent=label;
      value.append(baseline.hits + ' → ' + compared.hits + ' of ' + compared.n + ' ');
      delta.textContent = '(' + (points < 0 ? '−' : '+') + Math.abs(points).toFixed(2) + ' pp)';
      value.append(delta);
      item.append(term,value);
      host.append(item);
    }
  }
  summary(el('deletion-summary'),[['shown','Hidden to shown']],1,'hidden');
  summary(el('masks-summary'),[['first','Whole to first four'],['last','Whole to last four']],2,'whole');
  summary(el('masks-summary'),[['odd','Whole to odd'],['even','Whole to even']],3,'whole');
  reset();
})();
