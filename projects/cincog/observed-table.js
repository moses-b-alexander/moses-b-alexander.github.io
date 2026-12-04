(() => {
  "use strict";
  const el = id => document.getElementById(id);
  const make = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const studies = {1: "Six-letter deletion", 2: "Eight-letter halves", 3: "Eight-letter alternating"};
  const contrasts = {
    shown_minus_hidden: "Shown minus hidden", first_minus_whole: "First four minus whole",
    last_minus_whole: "Last four minus whole", odd_minus_whole: "Odd minus whole", even_minus_whole: "Even minus whole"
  };
  // Digests from the original pilot's five *-origin.json records, including the D3 serving-tag alias.
  const original = new Set([
    "e1b3991aa4806936d30a6d624b234aca3f99ba89d61d6d3a17ee81739f94dafa",
    "a2f47e09befbeaf7548572310d46f794b05c010a20ea5e64e9947eb479c23b31",
    "1f196b378202837961e8856ceeb36af8b03c4b6158f6b02f15cc2b0a99b65e5a",
    "d99f22c363cea449151cc473887de081b98ca98e8a29b1a8710e09da916f2c79",
    "608e3a13eec386ad34b657b1dcefe89e98c489f0cd6a3287ac2bb613db2f93da"
  ]);
  const pageSize = 24;
  const integer = value => value.toLocaleString("en-US");
  const percent = value => value == null ? "—" : (value * 100).toLocaleString("en-US", {maximumFractionDigits: 3}) + "%";
  const exact = value => value == null ? "—" : String(value);
  const admitted = row => Array.isArray(row.probabilities);
  const mask = row => row.letters_retained.join(", ");
  const option = (value, label) => new Option(label, value);
  const graphURL = r => "missing-letters/word-graphs.html?" + new URLSearchParams({bank:r.bank, word:r.target}) + "#explore";
  function fitChoices(id, label, values) {
    const select = el(id);
    const value = select.value;
    select.replaceChildren(option("", label), ...values.map(([k,v]) => option(k,v)));
    select.value = values.some(([k]) => String(k) === value) ? value : "";
  }
  function tableRow(items, head = false) {
    const tr = make("tr");
    items.forEach((value, index) => {
      const cell = make(head && index === 0 ? "th" : "td");
      if (cell.tagName === "TH") cell.scope = "row";
      if (value instanceof Node) cell.append(value);
      else cell.textContent = value;
      tr.append(cell);
    });
    return tr;
  }
  function pairName(contrast) { return contrasts[contrast] || contrast.replaceAll("_", " "); }
  function amount(p, css) {
    const content = make("span", percent(p));
    if (p != null) {
      content.title = "Exact probability " + p;
      const track = make("span"); track.className = "suite-bar " + css; track.setAttribute("aria-hidden","true");
      const bar = make("i"); bar.style.width = Math.min(100,100*p) + "%"; track.append(bar); content.append(track);
    }
    return content;
  }
  function fact(list, label, value) {
    const field = make("div"); field.append(make("dt", label), make("dd", value)); list.append(field);
  }
  function mount(data) {
    const {results, coverage} = data;
    if (results.run_id !== coverage.run_id) throw Error("Results and coverage have different run IDs");
    const rows = results.outcomes;
    const models = new Map(rows.map(r => [r.canonical_sha256, r.checkpoint]));
    const selected = new Set(models.keys());
    let page = 0;
    let shown = [];
    const controls = el("suite-controls");
    function selectPreset(set) {
      selected.clear();
      for (const box of el("suite-models").querySelectorAll("input")) {
        box.checked = set.has(box.value);
        if (box.checked) selected.add(box.value);
      }
      refresh();
    }
    for (const [digest,tag] of models) {
      const label = make("label");
      const box = make("input"); box.type = "checkbox"; box.value = digest; box.checked = true;
      label.append(box, make("span", tag)); label.title = digest; el("suite-models").append(label);
    }
    el("suite-models").addEventListener("change", event => {
      const box = event.target; if (box.checked) selected.add(box.value); else selected.delete(box.value);
      refresh();
    });
    el("suite-all").onclick = () => selectPreset(new Set(models.keys()));
    el("suite-five").onclick = () => selectPreset(original);
    el("suite-none").onclick = () => selectPreset(new Set());
    fitChoices("suite-study","All studies",Object.entries(studies));
    function filters() {
      const study = el("suite-study").value;
      const base = rows.filter(r => !study || String(r.study) === study);
      const targets = Array.from(new Set(base.map(r => r.target))).sort();
      fitChoices("suite-target","All targets", targets.map(k => [k,k.toUpperCase()]));
      const target = el("suite-target").value;
      const pool = base.filter(r => !target || r.target === target);
      const masks = Array.from(new Set(pool.map(mask)));
      fitChoices("suite-arm","All masks",masks.map(k => [k,k]));
      const visible = pool.filter(r => !el("suite-arm").value || mask(r) === el("suite-arm").value);
      const disclosure = Array.from(new Set(visible.map(r => r.disclosure)));
      fitChoices("suite-disclosure","All conditions",disclosure.map(k => [k,k]));
      return visible.filter(r => selected.has(r.canonical_sha256) && (!el("suite-disclosure").value || r.disclosure === el("suite-disclosure").value));
    }
    function renderPairs() {
      const rowIds = new Set(shown.map(r => r.row));
      const pairs = results.contrasts.filter(c => rowIds.has(c.left_row) || rowIds.has(c.right_row));
      const tbody = el("suite-pair-rows"); tbody.replaceChildren();
      for (const kind of new Set(pairs.map(c => c.contrast))) {
        const group = pairs.filter(c => c.contrast === kind);
        const complete = group.filter(c => c.complete);
        const mean = key => {
          if (!complete.length) return "—";
          const value = 100 * complete.reduce((sum,c) => sum + c[key],0) / complete.length;
          return value.toLocaleString("en-US",{maximumFractionDigits:3,signDisplay:"exceptZero"});
        };
        tbody.append(tableRow([pairName(kind), integer(complete.length)+" / "+integer(group.length),
          mean("target_probability_delta"), mean("compatible_mass_delta")],true));
      }
      if (!pairs.length) tbody.append(tableRow(["No pairs in this selection","0 / 0","—","—"],true));
    }
    function detail(r) {
      const panel = el("suite-detail"), body = el("suite-detail-body"), title = el("suite-detail-title");
      title.textContent = r.checkpoint + " · " + r.target.toUpperCase() + " → " + r.clue.toUpperCase();
      body.replaceChildren();
      const facts = make("dl"); facts.className = "suite-facts";
      fact(facts, "Scheduled condition", "Row " + r.row + " · " + studies[r.study] + " · " + r.disclosure);
      fact(facts, "Letters retained", mask(r));
      fact(facts, "Status", r.status);
      fact(facts, "Checkpoint SHA-256", r.canonical_sha256);
      fact(facts, "Source row", r.source_row == null ? "—" : "#" + r.source_row + (r.reused ? " · shared receipt" : ""));
      fact(facts, "Admitted attempt", admitted(r) ? exact(r.attempt) : "—");
      fact(facts, "Target probability", exact(r.target_probability));
      fact(facts, "Compatible mass", exact(r.compatible_mass));
      if (r.study === 1) {
        fact(facts, "Mass on words surviving the stated deletion", exact(r.shown_compatible_mass));
        fact(facts, "Mass eliminated by stating the deletion", exact(r.eliminated_mass));
      }
      fact(facts, "Entropy among compatible words", r.entropy_bits == null ? "—" : exact(r.entropy_bits) + " bits");
      if (r.provenance && typeof r.provenance === "string") fact(facts, "Evidence path inside the replay kit", r.provenance);
      body.append(facts);
      const a = make("a","Explore this word bank");a.href=graphURL(r);body.append(a);
      if (admitted(r)) {
        const box = make("div");box.className="table-scroll";box.tabIndex=0;
        const table=make("table"), head=make("thead"), tr=make("tr"), tb=make("tbody");
        table.append(make("caption","Full native probability vector in issued menu order"));
        for(const h of ["Word","Native probability","Compatible share","In this condition"]) { const th=make("th",h);th.scope="col";tr.append(th); }
        head.append(tr);table.append(head,tb);box.append(table);body.append(box);
        results.menus[r.bank].forEach((word,i) => {
          const compatible=Object.hasOwn(r.compatible_words,word);
          const flags=[word===r.target?"target":"",word===r.guess?"choice":"",compatible?"compatible":""].filter(Boolean);
          tb.append(tableRow([word.toUpperCase(),exact(r.probabilities[i]),compatible?exact(r.conditional?.[word]):"—",flags.join(" · ") || "—"],true));
        });
      } else {
        const f=coverage.failures.find(x=>x.row===r.row);
        if (f && f.reason) body.append(make("p",String(f.reason)));
      }
      const cs=results.contrasts.filter(c=>c.left_row===r.row||c.right_row===r.row);
      if (r.study === 1 && admitted(r) && r.shown_survivors?.length) {
        const box = make("details"); box.append(make("summary","Survivors of the stated deletion"));
        box.append(make("p","These words produce the clue under the scheduled deletion. Each share divides its native probability by the mass on this same set in the selected reply."));
        const tb=make("table"),head=make("thead"),hr=make("tr"),br=make("tbody");
        for(const label of ["Word","Native probability","Share of survivor mass"]) { const th=make("th",label); th.scope="col"; hr.append(th); }
        head.append(hr);tb.append(head,br);
        for(const word of r.shown_survivors) {
          const index=results.menus[r.bank].indexOf(word);
          br.append(tableRow([word.toUpperCase(),exact(r.probabilities[index]),exact(r.shown_conditional?.[word])],true));
        }
        const scroll=make("div");scroll.className="table-scroll";scroll.append(tb);box.append(scroll);body.append(box);
      }
      if(cs.length) {
        const box=make("details");box.append(make("summary","Paired comparisons for this row"));
        const list=make("ul");
        for(const c of cs) {
          const label=pairName(c.contrast) + " · rows " + c.left_row + " and " + c.right_row;
          list.append(make("li",label+(c.complete ? " · target Δ "+exact(c.target_probability_delta)+" · compatible mass Δ "+exact(c.compatible_mass_delta) : " · incomplete pair")));
        }
        box.append(list);body.append(box);
      }
      const diagnosticNames = {
        cross_family_complete_block:"Matched halves and alternating block",
        odd_minus_first_matched_support:"Odd positions minus first four, same candidates",
        even_minus_last_matched_support:"Even positions minus last four, same candidates",
        last_four_word_partition:"Last-four candidates shared with the even mask",
        even_four_word_partition:"Even-position candidates shared with the last-four mask",
        odd_rival:"Target and rival under the odd mask", even_rival:"Target and rival under the even mask",
        wrong_mask_only:"Mass on words that fit the opposite mask alone"
      };
      for (const d of results.diagnostics.filter(x=>x.rows.includes(r.row))) {
        const box = make("details"); box.append(make("summary",diagnosticNames[d.analysis] || d.analysis));
        const values = make("dl"); values.className = "suite-facts";
        for (const [name,value] of Object.entries(d)) {
          if (["analysis","checkpoint","target"].includes(name)) continue;
          let text = exact(value);
          if (Array.isArray(value)) text = value.join(", ");
          else if (value && typeof value === "object") text=Object.entries(value).map(([word,n])=>word+" "+exact(n)).join(" · ");
          fact(values,name.replaceAll("_"," "),text);
        }
        box.append(values);body.append(box);
      }
      panel.hidden=false;title.focus();
    }
    function renderRows() {
      const target=el("suite-rows");target.replaceChildren();
      const start=page*pageSize;const end=Math.min(start+pageSize,shown.length);
      for(const r of shown.slice(start,end)) {
        const clue=make("span",r.target.toUpperCase());clue.append(make("small",r.clue.toUpperCase()));
        const rule=make("span",mask(r));rule.append(make("small",r.disclosure+" · "+studies[r.study]));
        const choice=make("span",admitted(r)?r.guess.toUpperCase():"—");
        choice.append(make("small",admitted(r)?(r.correct?"Recovered":"Missed"):r.status));
        const btn=make("button","Row "+r.row);btn.type="button";btn.setAttribute("aria-controls","suite-detail");btn.onclick=()=>detail(r);
        target.append(tableRow([r.checkpoint,clue,rule,choice,amount(r.target_probability,""),amount(r.compatible_mass,"suite-mass"),btn],true));
      }
      el("suite-prev").disabled=page===0;
      el("suite-next").disabled=end>=shown.length;
      el("suite-page").textContent=shown.length?"Rows "+integer(start+1)+"–"+integer(end)+" of "+integer(shown.length):"No matching rows";
    }
    function refresh() {
      shown = filters(); page = 0; el("suite-detail").hidden = true;
      el("suite-model-summary").textContent = integer(selected.size)+" of "+integer(models.size)+" checkpoints selected";
      const complete = shown.filter(admitted);
      const sourceRows = new Set(complete.map(r => r.source_row ?? r.row));
      const linkedRows = new Set(shown.map(r => r.source_row ?? r.row));
      const attempts = coverage.attempts.filter(a => a.issued && linkedRows.has(a.source_row));
      const retries = attempts.filter(a => a.attempt > 1).length;
      const failures = new Map();
      for (const r of shown) if (!admitted(r)) failures.set(r.status,(failures.get(r.status)||0)+1);
      const missing = Array.from(failures,([s,n])=>integer(n)+" "+s);
      el("suite-denominator").textContent = integer(complete.length)+" / "+integer(shown.length)+" scheduled scores admitted · "+integer(sourceRows.size)+" distinct admitted receipts · "+integer(attempts.length)+" linked requests issued, including "+integer(retries)+" retries"+(missing.length?" · "+missing.join(" · "):"")+".";
      renderPairs();renderRows();
    }
    for(const id of ["suite-study","suite-target","suite-arm","suite-disclosure"]) el(id).onchange=refresh;
    el("suite-prev").onclick=()=>{page--;el("suite-detail").hidden=true;renderRows();};
    el("suite-next").onclick=()=>{page++;el("suite-detail").hidden=true;renderRows();};
    refresh();controls.hidden=false;
  }
  window.renderObservedDecisions = mount;
})();
