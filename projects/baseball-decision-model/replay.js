// Replay only ever reads the seeded game. Editing a copy in Physics is separate.
(() => {
  "use strict";
  const lab=globalThis.FlightLab, P=lab.physics, $=id=>document.getElementById(id);
  const colors={FF:"#ffba59",SL:"#c9aeff",CH:"#46dfbc"};
  const names={FF:"Four-seam",SL:"Slider",CH:"Changeup"};
  const mark=k=>'<i class="arm '+k+'" aria-hidden="true"></i>';
  const pitcher=r=>r.half==="top"?"Home":"Away";
  const hitter=r=>(r.half==="top"?"Away":"Home")+" #"+r.batter;
  const half=r=>(r.half==="top"?"Top ":"Bottom ")+r.inning;

  function create(navigate,changeView) {
    let game, records, seed=271828, current=0, byBatter=false, starts, halves, volumeZone=false;
    const jump=i=>navigate(Math.max(0,Math.min(i,records.length-1)));
    const last=()=>current===records.length-1;
    function load(){
      $("game-zone").value=volumeZone?"volume":"plane";
      game=lab.game.generate(seed,true,{volumeZone});
      records=game.pitches.map((r,i)=>({...r,i,flight:P.pitch(r.params),swing:P.swing(r.params)}));
      starts=records.filter((r,i)=>!i||r.pa!==records[i-1].pa);
      halves=starts.filter((r,i)=>!i||r.half!==starts[i-1].half);
      const options=(rows,label)=>rows.map(r=>'<option value="'+r.i+'">'+label(r)+'</option>').join("");
      $("inning").innerHTML=options(halves,half);
      $("choose-pa").innerHTML=options(starts,r=>half(r)+" · "+hitter(r));
      $("game-range").max=records.length;
      $("game-seed").textContent="Synthetic game · Seed "+seed+". Open a copy in Physics to edit the matchup.";
      current=0;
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
    $("game-forward").onclick=()=>jump(current+1);
    $("game-back").onclick=()=>jump(current-1);
    $("pa-next").onclick=()=>jump(starts[records[current].pa].i);
    $("pa-back").onclick=()=>jump(starts[records[current].pa-2].i);
    for(const key of ["inning","choose-pa"])$(key).onchange=()=>jump(+$(key).value);
    $("trail-scope").onchange=()=>jump(current);
    $("game-range").oninput=()=>jump(+$("game-range").value-1);
    $("game-log").onclick=e=>{
      const button=e.target.closest("button[data-idx]");
      if(button){jump(+button.dataset.idx);$("game-log").querySelector("[aria-current]")?.focus({preventScroll:true});}
    };

    function board(r){
      const occupied=[1,2,3].filter(b=>r.bases&(1<<(b-1)));
      const diamond='<span class="diamond" role="img" aria-label="'+(occupied.length?"Bases occupied "+occupied.join(", "):"Bases empty")+'">'+
        [3,2,1].map(n=>'<i class="'+(occupied.includes(n)?"occupied":"")+'"></i>').join("")+'</span>';
      $("scoreline").innerHTML='<span class="score">'+(last()?"Final · ":"")+
        'Away <b>'+(last()?r.after.away:r.away)+'</b> &nbsp; Home <b>'+(last()?r.after.home:r.home)+'</b></span>'+
        '<b>'+half(r)+'</b>'+diamond+'<span title="Pre-pitch count and outs">'+r.balls+"–"+r.strikes+' · '+r.outs+' out</span><span>'+hitter(r)+' · '+r.params.hand+'HB</span>';
      $("game-position").textContent=(volumeZone?"3D · ":"")+(current+1)+" / "+records.length;
      $("game-range").value=current+1;
      $("game-range").setAttribute("aria-valuetext",(volumeZone?"3D resimulation, ":"")+"Pitch "+(current+1)+" of "+records.length+", "+half(r));
      $("inning").value=halves.find(h=>h.inning===r.inning&&h.half===r.half).i;
      $("game-forward").disabled=last();
      $("game-back").disabled=!current;
      $("pa-back").disabled=r.pa===1;
      $("pa-next").disabled=r.pa===starts.length;
      $("choose-pa").value=starts[r.pa-1].i;
      $("game-log").innerHTML=records.slice(starts[r.pa-1].i,starts[r.pa]?.i).map(p=>
        '<button data-idx="'+p.i+'"'+(p.i===current?' aria-current="true"':'')+'>'+
        '<span>'+mark(p.params.family)+p.params.family+'</span><span>'+p.params.mph.toFixed(1)+
        ' mph</span><span>'+p.call+(p.runs?" · +"+p.runs:"")+'</span></button>').join("");
    }

    function frame(index=current){
      if(!game)load();
      current=index;
      const r=records[current], scope=$("trail-scope").value;
      const past=records.slice(0,current).filter(p=>p.half===r.half);
      const series=[...past.map(p=>p.flight),r.flight];
      const matched=p=>scope==="game"||scope==="pa"&&p.pa===r.pa;
      const swings=past.filter(p=>p.batter===r.batter&&p.swung);
      const trails=byBatter?[]:past.filter(matched).map(p=>p.flight);
      const swingTrails=byBatter?swings.filter(matched).map(p=>p.swing):[];
      const gameData={swung:r.swung,trails,swingTrails,colors};
      board(r);
      $("pitch-history").setAttribute("aria-pressed",!byBatter);
      $("swing-history").setAttribute("aria-pressed",byBatter);
      $("log-title").textContent=byBatter?hitter(r):pitcher(r)+" pitcher";
      const who=byBatter?hitter:pitcher;
      const players=new Map();
      for(const p of records)players.set(who(p),p.i);
      $("jump-player").innerHTML='<option value="">Choose '+(byBatter?"hitter":"pitcher")+'</option>'+
        [...players].map(([label,i])=>'<option value="'+i+'">'+label+(byBatter?"":" pitcher")+'</option>').join("");
      const total=swings.length+Number(r.swung);
      $("swing-list").hidden=!byBatter;
      if(byBatter){
        const all=records.filter(p=>p.half===r.half&&p.batter===r.batter&&p.swung);
        $("jump-swing").innerHTML='<option value="">'+(all.length?"Choose a swing":"No swings")+'</option>'+
          all.map(p=>'<option value="'+p.i+'">#'+(p.i+1)+' · '+p.params.family+' · '+p.call+'</option>').join("");
        $("jump-swing").value=r.swung?r.i:"";
      }
      const body=byBatter
        ? '<p>'+r.params.hand+'HB · '+r.params.height+' in tall · '+total+' swings to here</p><p>'+
          (swings.filter(p=>p.contact).length+Number(r.contact))+' contacts · '+swingTrails.length+' prior paths shown</p>'
        : Object.keys(names).map(k=>{
          const n=series.filter(f=>f.family===k).length;
          return '<div class="usage"><span>'+mark(k)+names[k]+'</span><span>'+n+'</span><strong>'+
            Number((n*100/series.length).toFixed(1))+'%</strong></div>';
        }).join("");
      $("player-stats").innerHTML=body+'<p class="note">'+(byBatter?"Blue paths show earlier swings by this hitter. Takes add no swing.":
        "Pitch mix through this delivery. "+trails.length+" earlier paths shown.")+'</p>';
      $("trail-key").innerHTML=Object.keys(colors).map(k=>'<span style="color:'+colors[k]+'">'+mark(k)+k+'</span>').join("")+
        (byBatter?'<span style="color:#79ceff">Prior swings</span>':'');
      $("bat-key").hidden=!r.swung;
      $("inspect-game").textContent=r.swung?"Open pitch in Physics":"Try a swing in Physics";
      const entry=volumeZone&&!r.swung?P.zoneEntry(r.flight,r.params.height):null;
      $("jump-title").textContent=!r.swung?(entry===null?"Go to plate":"Zone entry"):r.contact?"Go to contact":"Closest pass";
      const encounter=r.swung?P.encounter(r.flight,r.swing):null;
      const stat=(title,value)=>'<div><dt>'+title+'</dt><dd>'+value+'</dd></div>';
      $("metrics").innerHTML=stat("Pitch",names[r.params.family])+stat("Speed",r.params.mph.toFixed(1)+" <small>mph</small>")+
        stat(r.swung?"Swing":"Decision",!r.swung?"Take":r.contact?"Contact":"Miss · "+lab.scene.gapLabel(encounter.gap))+
        stat("Result",r.call+(r.runs?" · +"+r.runs:""));
      $("measured").hidden=false;
      const a=r.flight.acceleration, h=.5*(r.flight.plateTime/1000)**2;
      const fmt=n=>(n>=.05?"+":"")+n.toFixed(1).replace("-","−");
      const motion=encounter&&P.motion(r.swing,encounter.time);
      $("measured").innerHTML='<strong>'+hitter(r)+'</strong><span>Bend <b>'+fmt(a[0]*h)+' in</b></span><span>Lift <b>'+
        fmt((a[2]+386.09)*h)+' in</b></span>'+(r.swung?'<span>Attack <b>'+fmt(motion.angle)+'°</b></span><span>Bat <b>'+
        motion.speed.toFixed(1)+' mph</b></span>':'<span>'+(entry===null?'Mid-plate':'Zone entry')+' <b>'+
        (entry??r.flight.plateTime).toFixed(1)+' ms</b></span>');
      const midPlate=!volumeZone;
      $("source").textContent=(midPlate?"Mid-plate replay":"3D resimulation")+" · FF four-seam · SL slider · CH changeup";
      return {flight:r.flight,swing:r.swing,params:r.params,encounter,entry,gameData,series,showActual:true,midPlate,
        duration:Math.max(600,Math.ceil(r.swing.end/50)*50)};
    }
    return {frame,last,next:()=>last()?0:current+1,reset(){
      seed=271828;current=0;game=null;byBatter=false;volumeZone=false;$("trail-scope").value="game";
    }};
  }
  lab.replay={create,colors};
})();
