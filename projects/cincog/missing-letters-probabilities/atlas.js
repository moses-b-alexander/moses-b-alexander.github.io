(() => {
const root=document.querySelector('.atlas');
const D=window.MLRECORDS;
const archive={studies:{1:{},2:{},3:{}},checkpoints:D.models};
for(const [row,source,study,checkpoint,target,arm,clue,bankId,positions] of D.rows){
  if(!study)continue;
  const word=target.toUpperCase(), words=D.bank[bankId], probabilities=D.vectors[source];
  const wordsForStudy=archive.studies[study];
  const views=wordsForStudy[word] ||= {};
  const group=views[arm] ||= {clue:clue.toUpperCase(),keep:positions,rows:[]};
  const winner=probabilities.indexOf(Math.max(...probabilities)), guess=words[winner];
  const compatible=w=>positions.map(k=>w[k-1]).join('')===clue;
  const verdict=guess===target?0:compatible(guess)?1:2;
  const mass=words.reduce((sum,w,i)=>sum+(compatible(w)?probabilities[i]:0),0);
  group.rows[checkpoint]=[row,source,verdict,guess.toUpperCase(),probabilities[words.indexOf(target)],mass];

}
const studyInfo={
1:{title:"Does naming the deletion rule help?",order:["REALTY","REPEAL","SUREST","RELIST","DIALED","STALED","SADIST","DISTAL"],arms:["hidden","shown"],initial:"shown"},
2:{title:"Which half identifies the target?",order:["PROMPTED","DISTRESS","BRUSHING"],arms:["whole","first","last"],initial:"first"},
3:{title:"Which positions identify the target?",order:["EARNINGS","DISTRESS","BRUSHING","PROMPTED"],arms:["whole","odd","even"],initial:"even"}};
const names = {hidden:"Rule hidden", shown:"Rule shown", whole:"Whole word", first:"First four", last:"Last four", odd:"Odd positions", even:"Even positions"};
  const outcomes = ["Exact recovery", "Other word fitting the actual rule", "Conflicts with the actual rule"];
  const el = id => root.querySelector("#a2-"+id);
  const familiesByProduct = {
    "aurelis":"Aurelis", "biolaya-systemone":"BioLaya", "clef-artemis":"Clef", "clef-flash":"Clef", "clef-flash-artemis":"Clef",
    "d1":"D1", "d1-omni":"D1", "d3":"D3", "d3-q4_k_m":"D3",
    "decisio-gemma":"Decisio", "decisio-gemma-tuned":"Decisio", "decisio-v3":"Decisio", "jad":"JAD",
    "kev":"Kev", "kev-27b-artemis":"Kev", "laya":"Laya", "lumma-fev-27b-v2":"Lumma FEV", "lumma-fev-4b-v2":"Lumma FEV",
    "nimble":"Nimble", "nimble-v3":"Nimble", "pplx-decider":"PPLX Decider", "pplx-decider-flash-v1.3-gguf":"PPLX Decider",
    "pplx-decider-27b-artemis":"PPLX Decider", "tev1":"TEV1", "thx-02":"THX-02"
  };
  const familyOf = archive.checkpoints.map(name => {
    const product = name.split("/").pop().split(":")[0].toLowerCase();
    return familiesByProduct[product] || product;
  });
  const families = [...new Set(familyOf)].sort((a,b) => a.localeCompare(b));
  const checked = new Set(families);
  const defaultStudy = root.querySelector('[data-study][aria-pressed="true"]').dataset.study;
  let visible = [], study, mode = "map", target = "", arm, checkpoint = null, sequence = [];

  function tally(view) {
    const counts = [0,0,0];
    for (const index of visible) counts[view.rows[index][2]]++;
    return counts;
  }

  function updateStudy() {
    const info = studyInfo[study], groups = archive.studies[study], n = visible.length, pairs = n*info.order.length;
    const recoveries = arm => info.order.reduce((sum, word) => sum + tally(groups[word][arm])[0], 0);
    el("study-name").textContent = info.title;
    el("study-count").textContent = info.order.length+" targets · "+n+" of "+archive.checkpoints.length+" checkpoints";
    let intro = "";
    if (n && study === 1) {
      let shownOnly = 0, hiddenOnly = 0;
      for (const word of info.order) {
        const {hidden, shown} = groups[word];
        for (const checkpoint of visible) {
          const correctHidden = hidden.rows[checkpoint][2] === 0;
          const correctShown = shown.rows[checkpoint][2] === 0;
          if (correctShown && !correctHidden) shownOnly++;
          if (correctHidden && !correctShown) hiddenOnly++;
        }
      }
      intro = "The clue stayed fixed. Of "+pairs+" paired trials, "+shownOnly+" produced a correct guess only when the rule was shown and "+hiddenOnly+" only when it was hidden. Both views are scored against the actual deletion.";
    } else if (n && study === 2) {
      intro = "Across "+pairs+" checkpoint–target pairs, the first four letters gave "+recoveries("first")+" exact recoveries and the last four gave "+recoveries("last")+".";
    } else if (n) {
      intro = "Across "+pairs+" checkpoint–target pairs, odd positions gave "+recoveries("odd")+" exact recoveries and even positions gave "+recoveries("even")+".";
    }
    el("study-intro").textContent = intro;
    root.querySelectorAll("[data-study]").forEach(b => b.setAttribute("aria-pressed", String(Number(b.dataset.study)===study)));
  }

  function buildViews() {
    const n = visible.length, map = el("matrix"), groups = archive.studies[study];
    map.style.setProperty("--as-cols",String(Math.max(1,n)));
    map.style.setProperty("--as-map-min",(134+13*n)+"px");
    map.style.setProperty("--as-map-max",(136+28*n)+"px");
    const ticks = visible.map((id,i) => {
      const labeled = n<=12 || i===0 || i===n-1 || (id+1)%10===0;
      return '<span class="tick" title="'+archive.checkpoints[id]+'">'+(labeled?id+1:"")+'</span>';
    }).join("");
    let grid = '<div class="map-axis" aria-hidden="true"><span>Checkpoint</span>'+ticks+'<span>Exact</span></div>';
    let table = '<table class="totals"><caption>Choices from the selected model families</caption><thead><tr><th scope="col">View</th><th scope="col">Exact</th><th scope="col">Other fit</th><th scope="col">Conflict</th><th scope="col">Total</th></tr></thead>';
    let index = 0;
    for (const word of studyInfo[study].order) {
      grid += '<div class="wordgroup" data-target="'+word+'"><div class="wordname">'+word+'</div>';
      table += '<tbody><tr><th colspan="5" class="grouphead" scope="rowgroup">'+word+'</th></tr>';
      for (const key of studyInfo[study].arms) {
        const view = groups[word][key], counts = tally(view);
        const marks = visible.map(id => {
          const kind = view.rows[id][2], lab = word+', '+names[key]+', checkpoint '+(id+1)+', '+archive.checkpoints[id]+', '+outcomes[kind];
          return '<button type="button" tabindex="-1" aria-pressed="false" class="map-cell" data-c="'+id+'" data-r="'+index+'" aria-label="'+lab+'" title="'+lab+'"><i aria-hidden="true" class="mark m'+kind+'"></i></button>';
        }).join("");
        grid += '<div class="mark-row" data-row="'+index+'"><span class="row-lab">'+names[key]+'</span>'+marks+'<span class="row-total">'+counts[0]+'/'+n+'</span></div>';
        table += '<tr><th scope="row">'+names[key]+'</th>'+counts.map(c=>'<td class="num">'+c+'</td>').join("")+'<td class="num">'+n+'</td></tr>';
        index++;
      }
      grid+='</div>'; table+='</tbody>';
    }
    map.innerHTML=grid;
    el("table-wrap").innerHTML=table+"</table>";
  }

  function renderRecord(focus=false) {
    const map = el("matrix");
    const previousCell = map.querySelector('[aria-pressed="true"]');
    for (const b of map.querySelectorAll('.col,.cur,[tabindex="0"]')) {
      b.classList.remove("col","cur");
      if (b.matches("button")) { b.tabIndex=-1; b.setAttribute("aria-pressed","false"); }
    }
    const active = checkpoint!==null && visible.includes(checkpoint) && mode==="map";
    el("record-detail").hidden=!active;
    el("layout").classList.toggle("no-record",!active);
    el("map-jump").hidden=!active;
    el("jump-target").value=target;
    const rn=sequence.findIndex(([w,a])=>w===target&&a===arm);
    for (const group of map.querySelectorAll('.wordgroup')) {
      const name = group.querySelector('.wordname');
      if (group.dataset.target === target) name.setAttribute("aria-current","true");
      else name.removeAttribute("aria-current");
    }
    if (!active) {
      el("pick-model").textContent="";
      const entryCell = (focus && previousCell) || map.querySelector('[data-r="'+Math.max(0,rn)+'"]');
      if (entryCell) {
        entryCell.tabIndex=0;
        if (focus) entryCell.focus();
      }
      el("atlas-status").textContent=(target ? target+". " : "")+visible.length+" checkpoints in "+mode+" view. No prediction selected.";
      return;
    }
    const view = archive.studies[study][target][arm], record = view.rows[checkpoint];
    const destination = new URL("probability-bench.html",location.href);
    destination.searchParams.set("row",record[0]);
    el("pick-distribution").href=destination.href;
    el("pick-clue").textContent=view.clue;
    el("pick-guess").textContent=record[3];
    el("pick-verdict").textContent=outcomes[record[2]];
    el("pick-mark").className="mark m"+record[2];
    el("pick-target").textContent=target;
    el("pick-arm").textContent=names[arm];
    el("pick-keep").textContent=arm === "whole" ? "all" : view.keep.join(" · ");
    el("pick-prob").textContent=(record[4]*100).toFixed(2)+"%";
    el("pick-mass").textContent=(record[5]*100).toFixed(2)+"%";
    el("pick-model").textContent=archive.checkpoints[checkpoint];
    el("pick-row").textContent="Scored row "+record[0]+" · "+(record[1]===record[0]?"native request":"linked to native row "+record[1]);
    el("pick-index").textContent="Checkpoint "+(checkpoint+1)+" of "+archive.checkpoints.length;
    const position=visible.indexOf(checkpoint);
    el("prev-model").disabled=position===0;el("next-model").disabled=position===visible.length-1;
    const selected=map.querySelector('[data-c="'+checkpoint+'"][data-r="'+rn+'"]');
    selected.tabIndex=0; selected.setAttribute("aria-pressed","true");selected.parentElement.classList.add("cur");
    for (const b of map.querySelectorAll('[data-c="'+checkpoint+'"]')) b.classList.add("col");
    if(focus)selected.focus();
    el("atlas-status").textContent=target+", "+names[arm]+", checkpoint "+(checkpoint+1)+", "+record[3]+". "+outcomes[record[2]]+".";
  }

  function refresh() {
    visible=archive.checkpoints.map((_,i)=>i).filter(i=>checked.has(familyOf[i]));
    if(checkpoint!==null&&!visible.includes(checkpoint))checkpoint=null;
    const n=visible.length;
    el("family-count").textContent=checked.size===families.length?"All "+families.length:checked.size+" of "+families.length;
    el("family-all").disabled=checked.size===families.length;
    el("family-none").disabled=!checked.size;
    el("families").querySelectorAll("input").forEach(x=>{x.checked=checked.has(x.value)});
    el("empty").hidden=Boolean(n);
    el("table-wrap").hidden=mode!=="table"||!n;
    el("matrix-wrap").hidden=mode!=="map"||!n;
    el("target-control").hidden=mode!=="map"||!n;
    el("map-hint").hidden=!n;
    el("map-hint").textContent=mode==="map"?"Each column keeps its original checkpoint number. Select a mark, or use the arrow keys to follow choices.":"Each row counts all "+n+" checkpoints in the selected families.";
    root.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===mode)));
    updateStudy();buildViews();renderRecord();
  }

  function initialize(value) {
    study=Number(value);const info=studyInfo[study];
    target="";arm=info.initial;checkpoint=null;
    sequence=info.order.flatMap(w=>info.arms.map(a=>[w,a]));
    el("jump-target").replaceChildren(new Option("Choose a target",""), ...info.order.map(w=>new Option(w,w)));
    refresh();
  }
  for(const family of families){
    const input=document.createElement("input");input.type="checkbox";input.value=family;input.checked=true;
    const count=familyOf.filter(f=>f===family).length,label=document.createElement("label");
    label.append(input,document.createTextNode(family+" ("+count+")"));
    el("families").append(label);
  }
  el("families").addEventListener("change",e=>{
    if(e.target.checked) checked.add(e.target.value); else checked.delete(e.target.value);
    refresh();
  });
  el("family-all").onclick=()=>{families.forEach(f=>checked.add(f));refresh()};
  el("family-none").onclick=()=>{checked.clear();refresh()};
  el("filter").addEventListener("keydown",e=>{
    if(e.key==="Escape"){el("filter").open=false;el("filter").querySelector("summary").focus();}
  });
  document.addEventListener("click",e=>{if(el("filter").open&&!el("filter").contains(e.target))el("filter").open=false});
  root.querySelectorAll("[data-study]").forEach(b=>b.addEventListener("click",()=>initialize(b.dataset.study)));
  root.querySelectorAll("[data-mode]").forEach(b=>b.addEventListener("click",()=>{
    if(mode===b.dataset.mode)return;
    mode=b.dataset.mode;
    if(mode==="table")checkpoint=null;
    refresh();
  }));
  function pick(id,rn,focus=false){
    checkpoint=id;[target,arm]=sequence[rn];renderRecord(focus);
  }
  function deselect() {
    checkpoint=null;
    renderRecord(true);
  }
  el("deselect").addEventListener("click",deselect);
  root.addEventListener("keydown",e=>{
    if(e.key==="Escape" && checkpoint!==null && e.target.closest("#a2-matrix, #a2-record-detail")){
      e.preventDefault();
      deselect();
    }
  });
  el("matrix").addEventListener("click",e=>{
    const cell=e.target.closest("button[data-c]");
    if (!cell) return;
    if (cell.getAttribute("aria-pressed")==="true") deselect();
    else pick(Number(cell.dataset.c),Number(cell.dataset.r));
  });
  el("matrix").addEventListener("keydown",e=>{
    const cell=e.target.closest("button[data-c]");if(!cell)return;
    let position=visible.indexOf(Number(cell.dataset.c)),rn=Number(cell.dataset.r);
    switch(e.key){
      case "ArrowLeft":position--;break; case "ArrowRight":position++;break;
      case "Home":position=0;break; case "End":position=visible.length-1;break;
      case "ArrowUp":rn--;break; case "ArrowDown":rn++;break;
      default:return;
    }
    e.preventDefault();
    pick(visible[Math.max(0,Math.min(visible.length-1,position))],Math.max(0,Math.min(sequence.length-1,rn)),true);
  });
  el("jump-target").addEventListener("change",()=>{
    target=el("jump-target").value;
    checkpoint=null;
    renderRecord();
    el("matrix").querySelector('.wordname[aria-current="true"]')?.scrollIntoView({block:"nearest",inline:"nearest"});
  });
  el("prev-model").onclick=()=>{checkpoint=visible[visible.indexOf(checkpoint)-1];renderRecord()};
  el("next-model").onclick=()=>{checkpoint=visible[visible.indexOf(checkpoint)+1];renderRecord()};
  function openAtlas() {
    mode="map";
    families.forEach(f=>checked.add(f));
    el("filter").open=false;
    initialize(defaultStudy);
    el("matrix-wrap").scrollLeft=0;
  }
  openAtlas();
  window.addEventListener("pageshow",event=>{
    if (event.persisted) setTimeout(openAtlas,0);
  });
})();
