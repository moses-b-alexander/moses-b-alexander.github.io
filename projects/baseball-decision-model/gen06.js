/* Load one checksum-verified static exhibition at a time. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const catalog = window.gen06Catalog, base = document.currentScript.src;
  const names = {FF:"Four-seam",SL:"Slider",CH:"Changeup"};
  const results = {B:"Ball",BB:"Walk",CS:"Called strike",K:"Strikeout",SW:"Swinging strike",
    F:"Foul",OUT:"Out","1B":"Single","2B":"Double",HR:"Home run"};
  const half = p => (p.half==="top" ? "Top " : "Bottom ")+p.inning;
  const score = p => p.afterScore.join("–");
  const scoring = p => p.afterScore.some((n,i) => n!==p.score[i]);
  const duration = p => p.post.length ? p.post.at(-1)[0] : p.eventMs;
  const routes = new Map(), pending = new Map();
  let record, game, pitches, i=0, time=0, playing=false, previous=0, hold=0;
  let ticket=0, currentRow, raf=0;
  window.gen06Receive = (id,data) => pending.get(id)?.(data);

  async function fetchGame(item) {
    if (!/^gen06-games\/r[0-8]-(population|training)-[a-f0-9]{12}\.js$/.test(item.file))
      throw Error("Unexpected recording path.");
    const text=await new Promise((resolve,reject) => {
      const script=document.createElement("script");
      const finish=() => { pending.delete(item.id); script.remove(); };
      pending.set(item.id,resolve);
      script.onload=() => { finish(); reject(Error("The requested recording was missing.")); };
      script.onerror=() => { finish(); reject(Error("The requested recording could not be loaded.")); };
      script.src=new URL(item.file,base).href;
      document.head.append(script);
    });
    const bytes=Uint8Array.from(atob(text),c=>c.charCodeAt(0));
    const hash=await crypto.subtle.digest("SHA-256",bytes);
    if (Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("")!==item.sha256)
      throw Error("Recording checksum failed.");
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    const parsed=await new Response(stream).json();
    if (parsed.pitches.length!==item.count || parsed.innings!==item.innings ||
        parsed.pitches.at(-1).afterScore.join()!==parsed.score.join()) throw Error("Incomplete game.");
    return parsed;
  }
  function url(index) { return "#"+record.id+"/"+(index+1); }
  function sync() {
    if (location.hash!==url(i)) {
      try { history.replaceState(null,"",url(i)); } catch { /* file viewers may disable history */ }
    }
  }
  function stop() {
    playing=false; cancelAnimationFrame(raf); hold=previous=0;
    $("play").textContent="Play game"; $("once").textContent="Replay pitch";
  }
  function render() {
    if (!game) return;
    const p=pitches[i], cam=$("camera").value;
    const angle=cam==="auto" ? (p.impact && time>p.eventMs+65 ? "park":"plate") : cam;
    $("angle").textContent=({plate:"CATCHER",side:"SIDE",park:"FIELD"})[angle];
    $("clock").textContent=time.toFixed(1)+" ms";
    $("motion").value=time;
    const end=time>=duration(p)-.001;
    const final=end && i===pitches.length-1;
    const runs=end?p.afterScore:p.score;
    $("away").textContent=runs[0]; $("home").textContent=runs[1];
    $("inning").textContent=final?"Final · "+game.innings:half(p);
    $("count").textContent=final?"":p.balls+"–"+p.strikes+" count";
    $("outs").textContent=final?"":p.outs+(p.outs===1?" out":" outs");
    $("bases").hidden=final;
    window.drawGen06($("field"),p,time,angle);
  }
  function focusRow() {
    currentRow?.removeAttribute("aria-current");
    currentRow=$("log").querySelector('[data-pitch="'+i+'"]');
    if (!currentRow) return;
    currentRow.setAttribute("aria-current","true");
    const box=$("log").closest(".scroll");
    const offset=currentRow.getBoundingClientRect().top-box.getBoundingClientRect().top;
    if(offset<42||offset>box.clientHeight-42)box.scrollTop+=offset-box.clientHeight*.45;
  }
  function seek(index,start=false) {
    if (!game) return;
    i=Math.min(pitches.length-1,Math.max(0,index));
    const p=pitches[i], hit=p.impact, terminal=p.terminal;
    time=start?0:p.eventMs;
    $("number").textContent="Pitch "+(i+1)+" of "+pitches.length;
    $("family").textContent=names[p.family];
    $("velocity").textContent=p.mph.toFixed(1)+" mph";
    $("ruling").textContent=results[p.result];
    const swing=p.event==="take"?"Take":p.event==="miss"?"Swing and miss":p.event==="ground"?"Swing · ground":"Swing";
    let info=swing+" · "+p.eventMs.toFixed(1)+" ms";
    if(hit) {
      const landing=p.post.at(-1);
      const dist=Math.hypot(landing[1],landing[2]+8.5)/12;
      info=hit.exitMph.toFixed(1)+" mph exit · "+hit.launch.toFixed(1)+"° launch · "+
        hit.spray.toFixed(1)+"° spray · "+terminal.kind+" "+terminal.id+" ("+dist.toFixed(0)+" ft)";
    }
    $("impact").textContent=info;
    $("match").textContent="P"+p.pitcher+"  ·  "+(p.half==="top"?"Away":"Home")+" #"+p.hitter+" ("+p.hand+")";
    const filled=[];
    [...$("bases").children].forEach((b,k)=>{
      const on=Boolean(p.bases & (1<<(2-k))); b.classList.toggle("on",on);
      if(on)filled.unshift(["third","second","first"][k]);
    });
    $("bases").setAttribute("aria-label",filled.length?"Runners on "+filled.join(", "):"Bases empty");
    $("motion").max=duration(p);
    $("moment").textContent=hit?"Impact":"Pitch end";
    $("pitch").value=i+1; $("where").textContent=(i+1)+" / "+pitches.length;
    $("half").value=half(p); $("appearance").value=p.pa;
    $("prev").disabled=i===0; $("next").disabled=i===pitches.length-1;
    $("contact").disabled=!pitches.some((q,j)=>j>i && q.impact);
    focusRow(); sync(); render();
  }
  function tick(now) {
    if(!playing)return;
    const dt=previous ? Math.max(0,Math.min(now-previous,100)):0;
    previous=now;
    const end=duration(pitches[i]);
    if(time<end) {
      time=Math.min(end,time+dt*Number($("speed").value)); render();
    } else if(playing==="pitch" || i===pitches.length-1) { stop();return; }
    else if((hold+=dt)>=Math.max(300,625/Number($("speed").value))) {hold=0;seek(i+1,true);}
    raf=requestAnimationFrame(tick);
  }
  function play(mode) {
    if(!game)return;
    const pause=mode===playing;
    stop();
    if(pause)return;
    if(mode==="game"&&i===pitches.length-1&&time>=duration(pitches[i]))seek(0,true);
    if(mode==="pitch"||time>=duration(pitches[i]))time=0;
    playing=mode;
    $(mode==="game"?"play":"once").textContent="Pause";
    raf=requestAnimationFrame(tick);
  }
  function ledger() {
    const filter=$("filter").value, fragment=document.createDocumentFragment();
    pitches.forEach((p,j)=>{
      if((filter==="contact"&&!p.impact)||(filter==="swings"&&p.event==="take")||
          (filter==="runs"&&!scoring(p)))return;
      const tr=document.createElement("tr"); tr.dataset.pitch=j;
      const link=document.createElement("a"); link.href=url(j); link.textContent=j+1;
      tr.insertCell().append(link);
      for(const value of [half(p),"#"+p.hitter+" "+p.hand,p.balls+"–"+p.strikes,names[p.family],
          p.mph.toFixed(1),results[p.result],score(p)])tr.insertCell().textContent=value;
      fragment.append(tr);
    });
    $("log").replaceChildren(fragment); focusRow();
  }
  function show(item,parsed,start) {
    record=item; game=parsed; pitches=game.pitches;
    $("pitch").max=item.count;
    $("half").replaceChildren(); $("appearance").replaceChildren();
    pitches.forEach((p,j)=>{
      if(!j||half(p)!==half(pitches[j-1]))$("half").add(new Option(half(p),half(p)));
      if(!j||p.pa!==pitches[j-1].pa)$("appearance").add(new Option(p.pa+" · "+half(p)+" · #"+p.hitter,p.pa));
    });
    $("summary").textContent=pitches.length+" pitches · "+pitches.filter(p=>p.event!=="take").length+
      " swings · "+pitches.filter(p=>p.impact).length+" contacts";
    $("tags").textContent="Round "+item.version+" · "+item.pitchBits.toFixed(3)+" pitch bits · "+
      item.swingBits.toFixed(3)+" swing bits · "+item.cells+" location cells · "+
      game.reusedPitches+" repeated deliveries in this exhibition";
    $("viewer").hidden=false; $("status").hidden=true;
    $("filter").value="all"; ledger(); seek(start);
  }
  async function load(id,start=0) {
    const current=++ticket;
    stop();
    const item=catalog.find(o=>o.id===id)||catalog.find(o=>o.id==="r8-population");
    $("version").value=item.version; $("exposure").value=item.exposure;
    if (game && record.id===item.id) {seek(start);return;}
    game=null; $("viewer").hidden=true; $("status").hidden=false;
    $("status").textContent="Verifying the recording…";
    try {
      if(!routes.has(item.id))routes.set(item.id,fetchGame(item));
      const parsed=await routes.get(item.id);
      if(current!==ticket)return;
      for(const name of routes.keys())if(name!==item.id&&!pending.has(name))routes.delete(name);
      show(item,parsed,start);
    } catch(error) {
      routes.delete(item.id);
      if(current!==ticket)return;
      game=null; $("viewer").hidden=true; $("status").hidden=false;
      $("status").textContent="Unable to play this game. "+error.message+" Reload to try again.";
      console.error(error);
    }
  }
  function openHash() {
    const [,id,number]=location.hash.match(/^#(r[0-8]-(?:population|training))\/(\d+)$/)||[];
    load(id,Number(number||1)-1);
  }
  for(let j=0;j<=8;j++)$("version").add(new Option(j?"Round "+j:"Baseline",j));
  $("version").onchange=$("exposure").onchange=()=>load("r"+$("version").value+"-"+$("exposure").value);
  $("play").onclick=()=>play("game"); $("once").onclick=()=>play("pitch");
  $("camera").onchange=render;
  $("motion").oninput=()=>{stop();time=Number($("motion").value);render();};
  $("moment").onclick=()=>{stop();time=pitches[i].eventMs;render();};
  function go(index) {stop();seek(index);}
  $("pitch").oninput=()=>go(Number($("pitch").value)-1);
  $("prev").onclick=()=>go(i-1); $("next").onclick=()=>go(i+1);
  $("contact").onclick=()=>go(pitches.findIndex((p,n)=>n>i && p.impact));
  $("half").onchange=()=>go(pitches.findIndex(p=>half(p)===$("half").value));
  $("appearance").onchange=()=>go(pitches.findIndex(p=>p.pa===Number($("appearance").value)));
  $("filter").onchange=ledger;
  $("log").onclick=e=>{
    const row=e.target.closest("tr");if(!row||e.metaKey||e.ctrlKey)return;
    e.preventDefault();go(Number(row.dataset.pitch));
  };
  window.addEventListener("keydown",e=>{
    if(!game||e.ctrlKey||e.metaKey||e.altKey||e.target.closest("input,select,button,summary,a"))return;
    if(e.key==="ArrowRight")go(i+1);
    else if(e.key==="ArrowLeft")go(i-1);
    else if(e.code==="Space")play("game");
    else return;
    e.preventDefault();
  });
  window.addEventListener("resize",render);
  window.addEventListener("hashchange",openHash);
  if(!catalog?.length){$("status").textContent="Unable to load the game catalog.";return;}
  openHash();
})();
