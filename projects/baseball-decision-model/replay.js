// Replay only ever reads the seeded game. Editing a copy in Physics is separate.
(() => {
  "use strict";
  const lab=globalThis.FlightLab, P=lab.physics, $=id=>document.getElementById(id);
  const {names}=lab.pitches;
  const hitter=r=>(r.half==="top"?"Away":"Home")+" #"+r.batter;
  const half=r=>(r.half==="top"?"Top ":"Bottom ")+r.inning;
  const outLabels={
    Groundout:"Groundouts",Lineout:"Lineouts",Flyout:"Flyouts",Popout:"Popouts",
    "Strikeout swinging":"Strikeouts swinging","Strikeout looking":"Strikeouts looking"
  };
  const result=r=>r.estimatedOut?r.estimatedOut+" (est.)":r.call;
  function showOuts(records){
    const counts=new Map();
    let total=0;
    for(const r of records){
      if(r.after.outs===r.outs)continue;
      const key=r.estimatedOut??r.call;
      counts.set(key,(counts.get(key)??0)+1);
      total++;
    }
    $("out-total").textContent="Out breakdown · "+total;
    $("out-counts").innerHTML=Object.entries(outLabels).map(([key,label])=>
      "<dt>"+label+"</dt><dd>"+(counts.get(key)??0)+"</dd>").join("")+
      (counts.has("In play, out")?"<dt>Unclassified in play</dt><dd>"+counts.get("In play, out")+"</dd>":"");
  }

  // Records retain their full-game index. Every transport and jump menu uses
  // positions in this list so a selected pitcher stays selected across innings.
  function create(navigate,changeView) {
    let all, records, starts, selected="", current=0, byBatter=false;
    const palettes=new Map();
    let seed=271828, volumeZone=false, bullpen=false;
    const jump=i=>navigate(Math.max(0,Math.min(i,records.length-1)));
    const last=()=>current===records.length-1;
    function playLabel(playing=false){
      const action=playing?"Pause":last()?"Replay":"Play";
      return action+(selected?" pitches":" game");
    }
    function follow(id){
      selected=id;
      $("pitcher-filter").value=id;
      records=id?all.filter(r=>r.pitcherId===id):all;
      starts=[];
      const hitters=new Map();
      records.forEach((r,i)=>{
        if(!i||r.pa!==records[i-1].pa)starts.push(i);
        hitters.set(hitter(r),i);
      });
      $("choose-pa").innerHTML=starts.map(i=>'<option value="'+i+'">'+half(records[i])+" · "+hitter(records[i])+'</option>').join("");
      $("game-range").max=records.length;
      $("game-range").setAttribute("aria-label",id?"Pitch by "+records[0].pitcherName:"Pitch in game");
      $("jump-player").innerHTML='<option value="">Choose hitter</option>'+
        [...hitters].map(([label,i])=>'<option value="'+i+'">'+label+'</option>').join("");
      current=0;
    }
    function load(){
      $("game-zone").value=volumeZone?"volume":"plane";
      $("bullpen").checked=bullpen;
      const profiles=lab.game.withProfiles(seed,true,{volumeZone,bullpen});
      const seasonTag="exhibition-v1";
      const gameTag=[seasonTag,seed,volumeZone?"volume":"plane",bullpen?"bullpen":"starters"].join("/");
      const pitchers=new Map();
      all=profiles.game.pitches.map((r,i)=>{
        // Original games have one pitcher per side and no substitutions.
        const home=r.half==="top";
        const pitcherId=r.pitcherId??(home?"home-1":"away-1");
        const pitcherName=r.pitcherName??(home?"Home pitcher":"Away pitcher");
        const hitterId=lab.game.hitterId(r.half,r.batter);
        // Identify the original pitch even when a filter changes its position.
        // Keep the recorded call separate from any estimated out description.
        const source=Object.freeze({
          seasonTag,gameTag,seed,pitchNumber:i+1,pa:r.pa,pitcherId,hitterId,
          pitcher:profiles.pitchers[pitcherId],hitter:profiles.hitters[hitterId],swung:r.swung,call:r.call
        });
        if(!pitchers.has(pitcherId))pitchers.set(pitcherId,{
          name:pitcherName,counts:Object.fromEntries(Object.keys(P.presets).map(k=>[k,0]))
        });
        const {counts}=pitchers.get(pitcherId);
        counts[r.params.family]=(counts[r.params.family]??0)+1;
        const flight=P.pitch(r.params), swing=P.swing(r.params);
        const encounter=r.swung?P.encounter(flight,swing):null;
        const estimatedOut=lab.game.estimateOut(r.call,encounter);
        return {...r,i,pitcherId,pitcherName,flight,swing,encounter,estimatedOut,source};
      });
      // Retrospective display only. Freeze the key for the entire outing
      // before applying time, pitcher or plate-appearance filters.
      palettes.clear();
      for(const [id,{counts}] of pitchers)palettes.set(id,lab.pitches.byUsage(counts));
      $("pitcher-filter").innerHTML='<option value="">All pitchers</option>'+
        [...pitchers].map(([id,{name}])=>'<option value="'+id+'">'+name+'</option>').join("");
      follow("");
      $("game-seed").textContent="Synthetic "+(volumeZone||bullpen?"resimulation":"game")+" · Seed "+seed+
        (bullpen?". Relievers enter in the sixth and eighth innings.":". One pitcher per side.");
    }
    function selectPlayer(swing){
      byBatter=swing;
      changeView(swing?"top":"catcher");
      jump(current);
    }
    $("jump-player").onchange=()=>{if($("jump-player").value!=="")jump(+$("jump-player").value);};
    $("jump-swing").onchange=()=>{if($("jump-swing").value!=="")jump(+$("jump-swing").value);};
    $("pitch-history").onclick=()=>selectPlayer(false);
    $("swing-history").onclick=()=>selectPlayer(true);
    $("new-game").onclick=()=>{seed++;load();jump(0);};
    $("game-zone").onchange=()=>{volumeZone=$("game-zone").value==="volume";load();jump(0);};
    $("bullpen").onchange=()=>{bullpen=$("bullpen").checked;load();jump(0);};
    $("pitcher-filter").onchange=()=>{
      const pitch=records[current];
      follow($("pitcher-filter").value);
      // Keep the current delivery if present. Otherwise start at pitch one.
      jump(Math.max(0,records.indexOf(pitch)));
    };
    $("game-forward").onclick=()=>jump(current+1);
    $("game-back").onclick=()=>jump(current-1);
    $("pa-next").onclick=()=>jump(starts[$("choose-pa").selectedIndex+1]);
    $("pa-back").onclick=()=>jump(starts[$("choose-pa").selectedIndex-1]);
    $("choose-pa").onchange=()=>jump(+$("choose-pa").value);
    $("trail-scope").onchange=()=>jump(current);
    $("game-range").oninput=()=>jump(+$("game-range").value-1);
    $("game-log").onclick=e=>{
      const button=e.target.closest("button[data-idx]");
      if(button){jump(+button.dataset.idx);$("game-log").querySelector("[aria-current]")?.focus({preventScroll:true});}
    };

    function board(r){
      const final=r.i===all.length-1;
      const occupied=[1,2,3].filter(b=>r.bases&(1<<(b-1)));
      const diamond='<span class="diamond" role="img" aria-label="'+(occupied.length?"Bases occupied "+occupied.join(", "):"Bases empty")+'">'+
        [3,2,1].map(n=>'<i class="'+(occupied.includes(n)?"occupied":"")+'"></i>').join("")+'</span>';
      $("scoreline").innerHTML='<span class="score">'+(final?"Final · ":"")+
        'Away <b>'+(final?r.after.away:r.away)+'</b> &nbsp; Home <b>'+(final?r.after.home:r.home)+'</b></span>'+
        '<b>'+half(r)+'</b>'+diamond+'<span title="Pre-pitch count and outs">'+r.balls+"–"+r.strikes+' · '+r.outs+' out</span><span>'+hitter(r)+' · '+r.params.hand+'HB</span>';
      $("game-position").innerHTML=(volumeZone?"3D · ":"")+(current+1)+" / "+records.length+
        (selected?"<small>Game pitch "+(r.i+1)+"</small>":"");
      $("game-range").value=current+1;
      $("game-range").setAttribute("aria-valuetext",(volumeZone?"3D resimulation, ":"")+"Pitch "+(current+1)+" of "+records.length+
        ", "+r.pitcherName+(selected?", game pitch "+(r.i+1):"")+", "+half(r));
      $("game-forward").disabled=last();
      $("game-back").disabled=!current;
      const pa=starts.findLastIndex(i=>i<=current);
      $("pa-back").disabled=pa===0;
      $("pa-next").disabled=pa===starts.length-1;
      $("choose-pa").selectedIndex=pa;
      $("game-log").innerHTML=records.slice(starts[pa],starts[pa+1]).map((p,j)=>
        '<button data-idx="'+(starts[pa]+j)+'"'+(p===r?' aria-current="true"':'')+'>'+
        '<span>'+palettes.get(p.pitcherId).mark(p.params.family)+p.params.family+'</span><span>'+p.params.mph.toFixed(1)+
        ' mph</span><span>'+result(p)+(p.runs?" · +"+p.runs:"")+'</span></button>').join("");
    }

    function frame(index=current){
      if(!all)load();
      current=index;
      const r=records[current], scope=$("trail-scope").value;
      const sameHitter=p=>p.half===r.half&&p.batter===r.batter;
      const past=records.slice(0,current).filter(p=>scope==="game"||scope==="pa"&&p.pa===r.pa);
      const pitches=[...past.filter(p=>p.pitcherId===r.pitcherId),r];
      const series=pitches.map(p=>p.flight);
      const numbers=pitches.map(p=>p.i+1);
      const palette=palettes.get(r.pitcherId);
      const {order:families,colors,mark}=palette;
      const hitterPitches=past.filter(sameHitter);
      const swings=hitterPitches.filter(p=>p.swung);
      showOuts(byBatter?[...hitterPitches,r]:pitches);
      const trails=byBatter?[]:series.slice(0,-1);
      const swingTrails=byBatter?swings.map(p=>p.swing):[];
      const gameData={swung:r.swung,trails,swingTrails,colors,palette};
      board(r);
      $("pitch-history").setAttribute("aria-pressed",!byBatter);
      $("swing-history").setAttribute("aria-pressed",byBatter);
      $("log-title").textContent=byBatter?hitter(r):r.pitcherName;
      $("swing-list").hidden=$("hitter-list").hidden=!byBatter;
      if(byBatter){
        $("jump-player").value="";
        const options=records.map((p,j)=>sameHitter(p)&&p.swung?
          '<option value="'+j+'">#'+(p.i+1)+' · '+p.params.family+' · '+result(p)+'</option>':"").join("");
        $("jump-swing").innerHTML='<option value="">'+(options?"Choose a swing":"No swings")+'</option>'+options;
        $("jump-swing").value=r.swung?current:"";
      }
      const period=scope==="game"?"in this game so far":scope==="pa"?"in this plate appearance so far":"on this pitch";
      const total=swings.length+Number(r.swung);
      const body=byBatter
        ? '<p>'+r.params.hand+'HB · '+r.params.height+' in tall · '+total+(total===1?" swing ":" swings ")+period+'</p><p>'+
          (swings.filter(p=>p.contact).length+Number(r.contact))+' contacts · '+swingTrails.length+' prior paths shown</p>'
        : families.map(k=>{
          const n=series.filter(f=>f.family===k).length;
          return '<div class="usage"><span>'+mark(k)+names[k]+'</span><span>'+n+'</span><strong>'+
            Number((n*100/series.length).toFixed(1))+'%</strong></div>';
        }).join("");
      $("player-stats").innerHTML=body+'<p class="note">'+(byBatter?"Blue paths show earlier swings by this hitter. Takes add no swing.":
        (scope==="none"?"Showing only the current pitch.":series.length+(series.length===1?" pitch ":" pitches ")+period+".")+
          " Symbols follow this pitcher’s full-game usage.")+'</p>';
      $("trail-key").innerHTML=families.map(k=>'<span style="color:'+colors[k]+'">'+mark(k)+k+'</span>').join("")+
        (swingTrails.length?'<span style="color:#79ceff">Prior swings</span>':'');
      $("bat-key").hidden=!r.swung;
      $("inspect-game").textContent=r.swung?"Open pitch in Physics":"Try a swing in Physics";
      const entry=volumeZone&&!r.swung?P.zoneEntry(r.flight,r.params.height):null;
      $("jump-title").textContent=!r.swung?(entry===null?"Go to plate":"Zone entry"):r.contact?"Go to contact":"Closest pass";
      const {encounter}=r;
      const stat=(title,value)=>'<div><dt>'+title+'</dt><dd>'+value+'</dd></div>';
      $("metrics").innerHTML=stat("Pitch",names[r.params.family])+stat("Speed",r.params.mph.toFixed(1)+" <small>mph</small>")+
        stat(r.swung?"Swing":"Decision",!r.swung?"Take":r.contact?"Contact":"Miss · "+lab.scene.gapLabel(encounter.gap))+
        stat(r.estimatedOut?"Out type · estimated":"Result",(r.estimatedOut??r.call)+(r.runs?" · +"+r.runs:""));
      $("measured").hidden=false;
      const a=r.flight.acceleration, h=.5*(r.flight.plateTime/1000)**2;
      const fmt=n=>(n>=.05?"+":"")+n.toFixed(1).replace("-","−");
      const motion=encounter&&P.motion(r.swing,encounter.time);
      $("measured").innerHTML='<strong>'+hitter(r)+'</strong><span>Bend <b>'+fmt(a[0]*h)+' in</b></span><span>Lift <b>'+
        fmt((a[2]+386.09)*h)+' in</b></span>'+(r.swung?'<span>Attack <b>'+fmt(motion.angle)+'°</b></span><span>Bat <b>'+
        motion.speed.toFixed(1)+' mph</b></span>':'<span>'+(entry===null?'Mid-plate':'Zone entry')+' <b>'+
        (entry??r.flight.plateTime).toFixed(1)+' ms</b></span>')+
        (encounter?.hit?'<span class="bat-offset">From sweet spot <b>'+lab.scene.contactLabel(encounter.offset)+'</b></span>':"");
      const midPlate=!volumeZone;
      $("source").textContent=(midPlate?"Mid-plate":"3D zone")+(bullpen?" · Relievers":"")+
        (volumeZone||bullpen?" · Resimulation":" · Original rules")+" · "+r.pitcherName;
      const comparison={actual:r.flight,height:r.params.height,series,numbers,families,palette,
        period:scope==="none"?"":period,pitcher:r.pitcherName};
      return {flight:r.flight,swing:r.swing,params:r.params,source:r.source,encounter,entry,gameData,comparison,showActual:true,midPlate,
        duration:Math.max(600,Math.ceil(r.swing.end/50)*50)};
    }
    return {frame,last,playLabel,next:()=>last()?0:current+1,reset(){
      seed=271828;current=0;all=null;byBatter=false;volumeZone=false;bullpen=false;$("trail-scope").value="game";
    }};
  }
  lab.replay={create};
})();
