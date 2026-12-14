(() => {
  "use strict";
  const {physics:P,perception:belief,scene,matchup:M}=FlightLab;
  const $=id=>document.getElementById(id);
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const fixed=(x,d=1)=>Number(x.toFixed(d)).toString().replace("-","−");
  const pct=p=>p===0?"0%":p===1?"100%":p>.995?">99%":p<.005?"<1%":Math.round(100*p)+"%";
  const icons={
    play:'M6 4L20 12L6 20Z',pause:'M6 4H10V20H6ZM14 4H18V20H14Z',
    reset:'M3 4V10H9 M3.5 10A9 9 0 1 1 5 18',book:'M12 6Q7 3 2 5V19Q7 17 12 20Q17 17 22 19V5Q17 3 12 6V20',
    frame:'M3 9V4H9M15 4H21V9M3 15V20H9M15 20H21V15',minus:'M5 12H19',plus:'M5 12H19M12 5V19',
    prev:'M6 5V19M18 6L10 12L18 18Z',next:'M18 5V19M6 6L14 12L6 18Z',close:'M5 5L19 19M19 5L5 19',
    cross:'M12 4a8 8 0 1 0 .01 0M12 1V7M12 17V23M1 12H7M17 12H23',
    cube:'M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22',
    shuffle:'M3 6H6Q9 6 12 12T18 18H21 M18 15L21 18L18 21M3 18H6Q8 18 10 15M14 9Q16 6 18 6H21M18 3L21 6L18 9'
  };
  function icon(el,name) {
    const fill=name==="play"||name==="pause"?"currentColor":"none";
    el.innerHTML='<svg width="17" height="17" aria-hidden="true" viewBox="0 0 24 24" fill="'+fill+
      '" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="'+icons[name]+'"/></svg>';
  }
  document.querySelectorAll("[data-icon]").forEach(el=>icon(el,el.dataset.icon));
  const defaults={...P.defaults,pitcherHeight:72,proportionalSwing:true,swingReferenceHeight:72,
    cutoff:150,noise:.75,seed:17,prior:50,shape:0,variable:true};
  const {names:pitchName}=FlightLab.pitches;
  let copiedPalette;
  function showSymbols(){
    const key=model.gameData?.palette??FlightLab.pitches;
    const active=key===FlightLab.pitches?key.order.filter(code=>Object.hasOwn(P.presets,code)):key.order;
    const reserved=FlightLab.pitches.order.slice(active.length);
    $("pitch-key-context").textContent=gameMode?model.comparison.pitcher+" · Full-game ranking":
      key===FlightLab.pitches?"Single-pitch view · Fixed symbols":"Physics · Symbols from the copied game pitch";
    $("pitch-symbols").innerHTML=active.map(code=>
      "<li>"+key.mark(code)+"<b>"+code+"</b>"+pitchName[code]+"</li>").join("")+
      reserved.map((code,i)=>"<li>"+FlightLab.pitches.mark(code)+"Usage rank "+(active.length+i+1)+"</li>").join("");
  }
  const params={...defaults},camera={zoom:1};
  let model, perception=false, time=0, playing=false, last, anim, followEvent=true;
  let player="hitter", comparing=false, gameMode=false, auto=false, delay;
  const replay=FlightLab.replay.create(index=>{pause();showPlay(index);},view=>{display(false);setView(view);});
  const inputs=[];
  // Keep adjustments relative to the player's neutral position. Retain the
  // original settings across rounding and temporary clipping at the limits.
  let extensionAt72=defaults.extension;
  const trim={aimX:0,aimZ:0,depth:0};
  const sample=M.sampler();
  let source=M.solo,original=M.freeze(params),snapshot,breakIndex=0,cueIndex=0,baseShape=0,revision=0;
  function saveSetup(){
    snapshot=M.freeze({params,trim,extensionAt72,breakIndex,cueIndex,baseShape});
  }
  function startSetup(origin){
    source=origin;
    breakIndex=cueIndex=0;
    baseShape=params.shape;
    original=M.freeze(params);
    extensionAt72=params.extension/P.pitcherGeometry(params.pitcherHeight).scale;
    rememberAim(Object.keys(trim));
    saveSetup();
    $("saved").textContent="";
  }
  $("freeze").onclick=()=>{
    saveSetup();
    $("saved").textContent="Saved for this pitch in this tab.";
  };
  $("restore").onclick=()=>{
    Object.assign(params,snapshot.params);
    Object.assign(trim,snapshot.trim);
    ({extensionAt72,breakIndex,cueIndex,baseShape}=snapshot);
    followEvent=true;update();
    $("saved").textContent="Restored both players, pitch and observations.";
  };
  async function details(){
    const seq=++revision, panel=$("replication"),list=$("fingerprints");
    panel.hidden=gameMode||!model.showActual;
    list.replaceChildren();
    $("origin-note").textContent="";
    if(panel.hidden||!panel.open)return;
    $("origin-note").textContent="Season "+source.seasonTag+" · Game "+source.gameTag+
      " · Pitch "+source.pitchNumber+" · Break "+breakIndex+" · Cue "+cueIndex+
      (source.swung===false?" · Hypothetical swing on a take":"");
    const records=M.records(source,params,{extensionAt72,original},model.observations);
    if(!globalThis.crypto?.subtle){list.textContent="IDs require HTTPS or a local file.";return;}
    const hashes=await Promise.all(Object.values(records).map(M.digest));
    if(seq!==revision)return;
    ["Pitcher","Hitter","Delivery","Swing","Evidence"].forEach((label,i)=>{
      const dt=document.createElement("dt"),dd=document.createElement("dd");
      dt.textContent=label;dd.title=hashes[i];dd.textContent=hashes[i].slice(0,12);
      list.append(dt,dd);
    });
  }
  $("replication").ontoggle=details;
  saveSetup();
  function hitterBody(){
    return P.hitterGeometry(params.height,params.hand,params.swingReferenceHeight);
  }
  function rememberAim(keys){
    const body=hitterBody();
    for(const key of keys)trim[key]=params[key]-body[key];
  }
  function setControl(key,value){
    params[key]=value;
    if(key==="pitcherHeight"){
      const body=P.pitcherGeometry(value);
      params.extension=clamp(Math.round(10*extensionAt72*body.scale)/10,body.minExtension,body.maxExtension);
    }else if(key==="extension"){
      extensionAt72=value/P.pitcherGeometry(params.pitcherHeight).scale;
    }else if(key==="height"){
      const body=hitterBody();
      for(const name of Object.keys(trim)){
        const slider=$(name),step=Number(slider.step);
        params[name]=clamp(Math.round((body[name]+trim[name])/step)*step,+slider.min,+slider.max);
      }
    }else if(Object.hasOwn(trim,key))rememberAim([key]);
  }
  function sliders(container,specs) {
    for(const [key,label,min,max,step,unit] of specs){
      const row=document.createElement("label");
      row.className="row";
      row.htmlFor=key;
      row.innerHTML='<span>'+label+'</span><output for="'+key+'"></output><input id="'+key+
        '" type="range" min="'+min+'" max="'+max+'" step="'+step+'">';
      $(container).appendChild(row);
      const el=$(key),out=row.querySelector("output");
      function sync() {
        const value=params[key];
        if(key==="mph"){
          const band=P.speedBounds[params.family];
          el.min=band.min;el.max=band.max;
        }else if(key==="extension"){
          const body=P.pitcherGeometry(params.pitcherHeight);
          el.min=body.minExtension;el.max=body.maxExtension;
        }
        el.value=value;
        el.style.setProperty("--value",100*(value-el.min)/(el.max-el.min)+"%");
        const directions=key==="boxDepth"?["back","forward"]:key==="rubberX"?["left","right"]:null;
        const signed=key==="timing"||key==="plateX"||key==="aimX";
        const valueText=directions?(value===0?"Centered":fixed(Math.abs(value))):
          (signed&&value>0?"+":"")+fixed(value,2);
        const suffix=directions?(value===0?"":unit+" "+directions[Number(value>0)]):unit;
        const gap=unit==="°"||!suffix?"":" ";
        out.innerHTML=valueText+gap+'<small>'+suffix+'</small>';
        el.setAttribute("aria-valuetext",valueText+gap+suffix);
      }
      inputs.push(sync);
      el.oninput=()=>{if(!el.matches(":disabled")){setControl(key,el.valueAsNumber);update();}};
    }
  }
  sliders("pitch-sliders",[
    ["mph","Release speed",P.speedBounds.FF.min,P.speedBounds.FF.max,.1,"mph"],["plateX","Across the plate",-18,18,.25,"in"],
    ["plateZ","Target height at plate",-12,48,.25,"in"]
  ]);
  sliders("pitcher-sliders",[
    ["pitcherHeight","Pitcher height",P.heightBounds.min,P.heightBounds.max,1,"in"],
    ["rubberX","On the rubber",-P.mound.halfWidth,P.mound.halfWidth,.5,"in"],
    ["extension","Release extension",P.mound.minExtension,P.mound.maxExtension,.1,"in"]
  ]);
  $("pitcherHeight").setAttribute("aria-describedby","release-note");
  $("extension").setAttribute("aria-describedby","release-note");
  sliders("height-slider",[
    ["height","Hitter height",P.heightBounds.min,P.heightBounds.max,1,"in"]
  ]);
  $("height").setAttribute("aria-describedby","zone-note");
  sliders("box-sliders",[
    ["boxDepth","Box depth",-P.box.travel,P.box.travel,.5,"in"],
    ["plateGap","Stance to plate edge",P.box.minGap,P.box.maxGap,.5,"in"]
  ]);
  sliders("swing-sliders",[
    ["timing","Timing offset",-80,115,.5,"ms"],["batSpeed","Nominal bat speed",55,85,1,"mph"],
    ["angle","Nominal attack angle",-10,30,1,"°"],["aimX","Horizontal aim",-22,22,.25,"in"],
    ["aimZ","Height at 12°",10,56,.25,"in"],["depth","Intercept from stance",2,28,.5,"in"]
  ]);
  sliders("sensors",[
    ["noise","Frame noise",.25,3,.25,"in"],
    ["prior","Four-seam prior",10,90,5,"%"]
  ]);
  function mark(group,field,value) {
    for(const b of $(group).querySelectorAll("button"))b.setAttribute("aria-pressed",b.dataset[field]===value);
  }
  const segment=(group,key,fn)=>$(group).querySelectorAll("button").forEach(b=>b.onclick=()=>fn(b.dataset[key]));
  function setView(view,sight=null) {
    [camera.yaw,camera.tilt]=scene.views[view];
    if(view==="3d"&&params.hand==="L")camera.yaw*=-1;
    camera.view=view;camera.zoom=1;
    $("field").dataset.view=view;
    $("sights").hidden=view==="mound";
    mark("views","view",view);
    if(sight){
      camera.yaw=FlightLab.park.sights[sight];camera.tilt=12;
    }
    mark("sights","sight",sight);
    if(model)paint();
  }
  segment("views","view",setView);
  segment("sights","sight",sight=>setView("3d",sight));
  $("family").onchange=()=>{
    if($("pitch").disabled)return;
    Object.assign(params,P.presets[$("family").value],{shape:0});
    breakIndex=baseShape=0;update();
  };
  $("shape").onchange=()=>{
    if(!$("pitch").disabled&&$("shape").value!=="replay"){
      params.shape=baseShape=Number($("shape").value);breakIndex=0;update();
    }
  };
  $("new-break").onclick=()=>{
    if($("pitch").disabled)return;
    Object.assign(params,M.vary(source,params.family,++breakIndex));
    update();
  };
  $("restore-break").onclick=()=>{params.shape=baseShape;breakIndex=0;update();};
  $("variable").onchange=()=>{
    params.variable=$("variable").checked;
    update();
  };
  segment("hand","hand",hand=>{
    // Mirror the starter viewpoint only. Keep manually chosen viewpoints fixed.
    if(hand!==params.hand&&camera.view==="3d"&&camera.tilt===scene.views["3d"][1]&&
       Math.abs(camera.yaw)===scene.views["3d"][0])camera.yaw*=-1;
    if(hand!==params.hand){
      params.aimX=-params.aimX;
      trim.aimX=-trim.aimX;
    }
    params.hand=hand;
    update();
  });
  function inspect(view){
    display(false);
    setView(view);
    $("field").scrollIntoView({block:"nearest"});
  }
  $("show-release").onclick=()=>inspect("full");
  $("show-stance").onclick=()=>inspect("top");
  $("center").onclick=()=>{
    params.plateGap=defaults.plateGap;params.boxDepth=defaults.boxDepth;update();
  };
  function zoneLimits(){
    const {bottom,top}=P.zoneFor(params.height);
    return fixed(bottom,3)+"–"+fixed(top,3)+" in";
  }
  function approach(flight){
    if(flight.groundTime<=flight.plateTime)return dirtLocation(flight);
    return signed(flight.horizontalApproach,2)+"° horizontal · "+signed(flight.verticalApproach,2)+"° vertical";
  }
  function signed(x,d=1){
    return (x>0&&+x.toFixed(d)>0?"+":"")+fixed(x,d);
  }
  function dirtLocation(flight){
    const y=flight.groundPoint[1];
    return "Ground "+(Math.abs(y)<.05?"at mid-plate":fixed(Math.abs(y))+" in "+
      (y>0?"before":"behind")+" mid-plate");
  }
  function movement(flight){
    const half=.5*(Math.min(flight.plateTime,flight.groundTime??Infinity)/1000)**2;
    return [signed(flight.acceleration[0]*half)+" in bend",
      signed((flight.acceleration[2]+386.09)*half)+" in lift"];
  }
  function compare(){
    if(!comparing)return;
    const {flight,forecast,showActual}=model;
    const palette=model.gameData?.palette??FlightLab.pitches;
    $("scouting").hidden=gameMode;
    if(gameMode){
      FlightLab.compare.render($("comparison"),model.comparison);
      return;
    }
    // Restrict this view to the public repertoire, forecast and optional reveal.
    const reference=forecast?null:Object.keys(P.presets).map(family=>P.pitch({
      family,pitcherHeight:params.pitcherHeight,extension:params.extension,rubberX:params.rubberX
    }));
    FlightLab.compare.render($("comparison"),{
      actual:showActual?flight:null,forecast,reference,prior:params.prior/100,palette,
      height:params.height,cutoff:params.cutoff,variable:params.variable
    });
    const sd=forecast&&!params.variable?0:P.movementSD;
    $("spread-note").textContent=forecast&&!params.variable?"Forecast uses family means. Delivery unchanged.":forecast?"Before → after "+params.cutoff+
      " ms. Each update assumes that pitch type. Values show mean ± one standard deviation.":
      "Before release, each pitch type has a mean ± one standard deviation.";
    const stat=(type,j)=>{
      const mu=P.accelerations[type][j];
      const base=signed(mu,0)+" ± "+sd;
      if(!forecast||!params.variable)return base;
      const p=forecast.shapeWeights[type];
      const v=P.shapes[type].map(shape=>shape.acceleration[j]);
      const avg=p.reduce((s,w,i)=>s+w*v[i],0);
      const updated=Math.sqrt(p.reduce((s,w,i)=>s+w*(v[i]-avg)**2,0));
      return base+"<br><strong>→ "+signed(avg)+" ± "+fixed(updated)+"</strong>";
    };
    $("shape-table").innerHTML=Object.keys(P.presets).map(type=>"<tr><th scope='row'>"+palette.mark(type)+pitchName[type]+
      "</th><td>"+stat(type,0)+"</td><td>"+stat(type,2)+"</td></tr>").join("");
  }
  function display(show){
    pause();comparing=show;
    $("stage").hidden=show;
    $("comparison").hidden=$("scouting").hidden=!show;
    $("field-view").setAttribute("aria-pressed",!show);
    $("compare-view").setAttribute("aria-pressed",show);
    if(model){compare();paint();}
  }
  $("field-view").onclick=()=>display(false);
  $("compare-view").onclick=()=>display(true);
  function heldValues(pitching,hidden){
    const values=$("held-values"),message=$("hidden-summary");
    values.replaceChildren();
    values.hidden=!pitching&&hidden;
    message.hidden=!values.hidden;
    message.textContent=values.hidden?"Delivery hidden. Overlay the actual pitch to inspect it.":"";
    if(values.hidden)return;

    const value=key=>$(key).getAttribute("aria-valuetext");
    function row(label,...items){
      const group=document.createElement("div");
      const dt=document.createElement("dt"),dd=document.createElement("dd");
      dt.textContent=label;
      for(const item of items){
        const span=document.createElement("span");
        span.textContent=item;
        if(dd.childNodes.length)dd.append(" · ");
        dd.append(span);
      }
      group.append(dt,dd);
      values.append(group);
    }
    if(!pitching){
      const {flight}=model;
      row("Pitcher",value("pitcherHeight")+" tall",fixed(flight.release[2],2)+" in release height");
      row("Pitch",$("family").selectedOptions[0].text,value("mph"));
      row("Movement",$("shape").selectedOptions[0].text,...movement(flight));
      row("Plate aim",value("plateX")+" across",value("plateZ")+" high");
      row("Rubber",value("rubberX"),value("extension")+" extension");
      const dirt=flight.groundTime<=flight.plateTime;
      row("Flight",dirt?fixed(flight.groundTime)+" ms to ground":fixed(flight.plateTime)+" ms to plate");
      row(dirt?"Landing":"Approach",approach(flight));
      return;
    }
    row("Batter",params.hand==="R"?"Right-handed":"Left-handed",value("height"));
    row("Hand path",fixed(hitterBody().handRadius,2)+" in radius");
    row("Zone",zoneLimits()+" above ground");
    row("Stance",value("boxDepth"),value("plateGap")+" gap");
    row("Swing",value("timing"),value("batSpeed"),value("angle"));
    if(model.swing.clearance>0)row("⚠ Clearance","Bat raised "+fixed(model.swing.clearance,2)+" in");
    row("Aim",value("aimX")+" across",value("aimZ")+" at 12°");
    row("Intercept",value("depth")+" from stance",fixed(model.swing.targetTime)+" ms");
    if(perception){
      row("Cues",params.cutoff+" ms after release",value("noise")+" noise");
      row("Prior",params.prior+"% four-seam");
    }
  }
  // Keep the inactive settings in the same model. Only the visible panel can
  // edit them, and the read-only summary respects the perception boundary.
  function panels(){
    const pitching=player==="pitcher", hidden=!model.showActual;
    for(const name of ["pitcher","hitter"]){
      const active=name===player,tab=$(name+"-tab");
      tab.setAttribute("aria-selected",active);
      tab.tabIndex=active?0:-1;
      $(name+"-panel").hidden=!active;
    }
    $("pitch").disabled=!pitching||hidden;
    $("bat").disabled=pitching;
    $("hidden-pitch").hidden=!hidden;
    $("reveal").parentElement.hidden=!perception;
    $("held").textContent=pitching?"Hitter fixed":"Pitcher fixed";
    heldValues(pitching,hidden);
  }
  function selectPlayer(name){
    player=name;
    panels();
    setView(name==="pitcher"?"mound":"top");
  }
  for(const name of ["pitcher","hitter"]){
    $(name+"-tab").onclick=()=>selectPlayer(name);
  }
  $("players").onkeydown=e=>{
    if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
    e.preventDefault();
    const next=e.key==="Home"?"pitcher":e.key==="End"?"hitter":player==="pitcher"?"hitter":"pitcher";
    selectPlayer(next);$(next+"-tab").focus();
  };
  function stats(){
    const {encounter:e,flight,swing,forecast:f,showActual}=model;
    const arrival=flight.cross(swing.interceptY),groundFirst=flight.groundTime<=arrival;
    const dirt=flight.groundTime<=flight.plateTime;
    const dt=swing.targetTime-arrival;
    const timing=groundFirst?"—":Math.abs(dt)<.1?"On time":fixed(Math.abs(dt))+" <small>ms "+(dt<0?"early":"late")+"</small>";
    const metric=(label,value,cls="")=>'<div><dt>'+label+'</dt><dd class="'+cls+'">'+value+'</dd></div>';
    const range=(a,unit,d=1)=>a?fixed(a[0],d)+" – "+fixed(a[2],d)+" <small>"+unit+"</small>":"—";
    const result=e.censored?metric("Flight ends","In dirt"):
      metric(e.hit?"First touch":"Minimum gap",e.hit?"Contact":scene.gapLabel(e.gap)+" <small>miss</small>",e.hit?"hit":"miss");
    const take=metric("If taken · 3D zone",P.isVolumeStrike(flight,params.height)?"Strike":"Ball");
    const body=hitterBody();
    $("zone-note").textContent="3D zone "+zoneLimits()+" · Hand path radius "+fixed(body.handRadius,2)+" in. "+
      (source===M.solo?"Height adjusts aim and intercept.":
        (source.swung?"Swing copy":"Hypothetical swing on a take")+" · "+params.swingReferenceHeight+" in reference.");
    const band=P.speedBounds[params.family];
    $("range-note").textContent=showActual?"Synthetic range "+band.min+"–"+band.max+" mph · "+
      (dirt?fixed(flight.groundTime)+" ms to ground. Target assumes free flight.":fixed(flight.plateTime)+" ms to plate"):"";
    $("restore-break").hidden=!breakIndex;
    $("shape-note").textContent=showActual?movement(flight).join(" · ")+(dirt?" to first ground touch.":". Speed and target stay fixed."):"";
    const pitcher=P.pitcherGeometry(params.pitcherHeight);
    $("release-note").textContent=showActual?
      "Release "+fixed(flight.release[2],2)+" in high · "+fixed(-pitcher.sideOffset,2)+" in left of stance. "+
      "Extension range "+fixed(pitcher.minExtension)+"–"+fixed(pitcher.maxExtension)+" in. "+
      fixed(flight.release[1]/12,2)+" ft to plate · "+approach(flight):"";
    const target=swing.at(swing.targetTime).sweet;
    const plane=swing.interceptY===0?"at mid-plate":fixed(Math.abs(swing.interceptY))+
      (swing.interceptY>0?" in ahead of mid-plate":" in behind mid-plate");
    $("plan").textContent="Starts at "+fixed(swing.start)+" ms · Target "+plane+
      " at "+fixed(swing.targetTime)+" ms, "+fixed(target[2])+" in high.";
    const warnings=[];
    if(swing.clearance>0){
      const realized=P.motion(swing,swing.neutralTime);
      warnings.push("Ground clearance raised the bat "+fixed(swing.clearance,2)+" in. Neutral swing "+
        fixed(realized.angle)+"° · "+fixed(realized.speed)+" mph.");
    }
    if(f&&swing.start<params.cutoff)warnings.push("Last cue follows swing start. Retrospective estimate only.");
    if(showActual&&groundFirst)warnings.push("The untouched pitch lands before the intercept.");
    $("caution").hidden=!warnings.length;
    $("caution").textContent=warnings.join(" ");
    $("align").disabled=showActual&&groundFirst;
    $("measured").hidden=!showActual;
    if(showActual&&e.censored){
      $("measured").innerHTML="<strong>"+dirtLocation(flight)+"</strong><span>No contact before ground · Bounce unmodeled</span>";
    }else if(showActual) {
      const measured=P.motion(swing,e.time);
      const angle=measured.angle===null?"Stationary":fixed(measured.angle)+"°";
      $("measured").innerHTML="<strong>"+(e.hit?"At touch":"At closest pass")+"</strong>"+
        "<span>Attack <b>"+angle+"</b></span><span>Speed <b>"+fixed(measured.speed)+" mph</b></span>"+
        "<span>Depth <b>"+fixed(e.surface[1])+" in</b></span>"+
        (e.hit?'<span class="bat-offset">From sweet spot <b>'+scene.contactLabel(e.offset)+"</b></span>":
          "<span>Offset <b>"+(e.offset>=.05?"+":"")+fixed(e.offset)+" in</b></span>");
    }else $("measured").replaceChildren();
    if(!f){
      $("metrics").innerHTML=result+metric(e.censored?"Ground time":e.hit?"Contact time":"Closest at",fixed(e.censored?flight.groundTime:e.time)+" <small>ms</small>")+
        metric("Swing timing",timing)+take;
    }else{
      $("metrics").innerHTML=metric("Airborne contact",pct(f.contactProbability))+
        metric("Strike estimate · 3D",pct(f.strikeProbability))+
        metric("Arrival · 80%",range(f.arrival,"ms",0))+
        (showActual?result:
          metric("Swing target",fixed(swing.targetTime)+" <small>ms</small>"));
      $("distribution").innerHTML="<small>Estimated pitch mix</small>"+
        Object.keys(P.presets).map(type=>"<span>"+pitchName[type]+"<b>"+
          pct(f.familyWeights[type])+"</b></span>").join("")+
        "<span>Ground by mid-plate<b>"+pct(f.groundProbability)+"</b></span>"+
        (f.interceptGroundProbability>.005||f.groundProbability>.005?
          "<span>Airborne at intercept<b>"+pct(1-f.interceptGroundProbability)+"</b></span>":"")+
        "<small>Middle 80% reaching the plate airborne</small><span>Horizontal<b>"+range(f.plateX,"in")+
        "</b></span><span>Height<b>"+range(f.plateZ,"in")+"</b></span>";
    }
    $("jump-title").textContent=!showActual?"Go to intercept":e.censored?"Go to dirt":e.hit?"Go to contact":"Closest pass";
    $("source").textContent=perception?"6 observations · 0–150 ms from release · Ranges for airborne pitches":
      source===M.solo?"Positions in inches · Time from release":
      "Game pitch "+source.pitchNumber+" · "+(source.swung?"Editable copy":"Take · Hypothetical swing")+" · 3D zone";
  }
  function update(){
    pause();
    if(gameMode){showPlay();return;}
    $("limit").hidden=true;
    const {flight,cue:observations}=sample(params),swing=P.swing(params),encounter=P.encounter(flight,swing);
    const showActual=!perception||$("reveal").checked;
    const cue=perception?observations:null;
    const forecast=cue?belief.predict(cue,{
      noise:params.noise,prior:params.prior/100,depth:swing.interceptY,height:params.height,
      variable:params.variable,groundAware:true,volumeZone:true,inferReleaseHeight:true,contactTester:P.contactTester(swing)
    }):null;
    const duration=Math.max(600,Math.ceil(swing.end/50)*50);
    model={flight,swing,encounter,cue,observations,forecast,params,showActual,duration};
    // A copied pitch keeps its replay key in Physics. In perception mode
    // no feature of the completed game can affect the forecast display.
    const palette=source!==M.solo&&copiedPalette&&!perception?copiedPalette:FlightLab.pitches;
    if(!perception)model.gameData={swung:true,colors:palette.colors,palette};
    $("pitch-key").innerHTML=perception?'<i class="sample pitch"></i>Ball':
      '<span style="color:'+palette.colors[flight.family]+'">'+palette.mark(flight.family)+pitchName[flight.family]+'</span>';
    $("bat-key").querySelector("i").style.color=perception?"":"#c6f5ff";
    $("scrub").max=duration;
    $("physical").setAttribute("aria-pressed",!perception);
    $("perception").setAttribute("aria-pressed",perception);
    for(const key of ["belief","obs-key","fore-key"])$(key).hidden=!perception;
    for(const key of ["pitch","pitch-key"])$(key).hidden=!showActual;
    $("align").hidden=perception;
    $("family").value=showActual?params.family:"";
    const imported=Array.isArray(params.shape);
    $("imported").hidden=!imported;
    $("imported").textContent=breakIndex?"Sample "+breakIndex:"Game delivery";
    $("variable").parentElement.hidden=!perception;
    $("shape").value=showActual?(imported?"replay":params.shape):"";
    $("variable").checked=params.variable;
    mark("hand","hand",params.hand);
    inputs.forEach(fn=>fn());
    panels();
    stats();details();compare();seek(followEvent?focusTime():time);
  }

  function focusTime(){
    if(!model.showActual)return model.swing.targetTime;
    if(model.encounter?.censored)return model.flight.groundTime;
    return model.encounter?.time??model.entry??model.flight.plateTime;
  }
  function paint(){
    if(!comparing)scene.field($("field"),model,time,camera);
    scene.timeline($("profile"),model,time);
    $("scrub").value=time;$("clock").value=time.toFixed(1)+" ms";
    const atContact=model.showActual&&model.encounter?.hit&&time===model.encounter.time;
    const atDirt=model.showActual&&model.encounter?.censored&&time===model.flight.groundTime;
    $("scrub").setAttribute("aria-valuetext",$("clock").value+(atContact?
      ", bat and ball contact, "+scene.contactLabel(model.encounter.offset):atDirt?", first ground contact":""));
    $("prev").disabled=time<=0;$("next").disabled=time>=model.duration;
  }
  function seek(ms){
    time=clamp(ms,0,model.duration);
    followEvent=Math.abs(time-focusTime())<.06;
    paint();
  }
  function pause(advance=false){
    if(!advance){
      clearTimeout(delay);auto=false;
      $("game-run").textContent=gameMode?replay.playLabel():"Play game";
    }
    if(!playing)return;
    cancelAnimationFrame(anim);playing=false;
    icon($("play"),"play");$("play").setAttribute("aria-label","Play");
  }
  function play(){
    if(gameMode&&auto){pause();return;}
    if(playing){pause();return;}
    if(Math.abs(time-focusTime())<.11||time>=model.duration)seek(0);
    const end=time<focusTime()?focusTime():model.duration;
    animate(end);
  }
  function animate(end){
    playing=true;icon($("play"),"pause");$("play").setAttribute("aria-label","Pause");
    last=performance.now();
    const frame=now=>{
      if(!playing)return;
      seek(Math.min(end,time+Math.max(0,now-last)*Number($("rate").value)));last=now;
      if(time<end)anim=requestAnimationFrame(frame);
      else if(auto&&!replay.last()){
        pause(true);
        delay=setTimeout(()=>{
          if(!auto)return;
          showPlay(replay.next(),true);
          animate(focusTime());
        },450);
      }else pause();
    };
    anim=requestAnimationFrame(frame);
  }
  function showPlay(index,fromStart=false){
    model=replay.frame(index);
    $("game-run").textContent=replay.playLabel(auto);
    $("scrub").max=model.duration;
    compare();
    seek(fromStart?0:focusTime());
  }
  let previousRate=".1";
  function changeMode(game){
    pause();
    if(gameMode===game)return;
    gameMode=game;
    document.querySelector(".workspace").classList.toggle("in-game",game);
    $("game").setAttribute("aria-pressed",game);
    for(const id of ["lab-panel","players"])$(id).hidden=game;
    for(const id of ["game-panel","game-board","history-mode","trail-key"])$(id).hidden=!game;
    $("bat-key").hidden=false;
    FlightLab.compare.reset();
    if(game){
      $("bat-key").querySelector("i").style.color="#c6f5ff";
      previousRate=$("rate").value;$("rate").value=".5";
      for(const id of ["physical","perception"])$(id).setAttribute("aria-pressed","false");
      for(const id of ["pitch-key","fore-key","obs-key"])$(id).hidden=true;
      comparing=false;$("comparison").hidden=$("scouting").hidden=true;
      $("stage").hidden=false;
      $("field-view").setAttribute("aria-pressed",true);
      $("compare-view").setAttribute("aria-pressed",false);
      showPlay();setView("catcher");
    }else{
      $("rate").value=previousRate;
      setView(player==="pitcher"?"mound":"3d");
    }
  }
  $("game").onclick=()=>changeMode(true);
  $("game-run").onclick=()=>{
    if(auto){pause();return;}
    pause();auto=true;
    if(replay.last()&&time>=focusTime()-.1)showPlay(0,true);
    else if(time>=focusTime()-.1)seek(0);
    $("game-run").textContent=replay.playLabel(true);
    animate(focusTime());
  };
  $("inspect-game").onclick=()=>{
    copiedPalette=model.gameData.palette;
    Object.assign(params,defaults,model.params,{swingReferenceHeight:model.params.height});
    startSetup(model.source);
    player="hitter";perception=false;changeMode(false);
    followEvent=true;update();display(false);
    $("field-view").focus({preventScroll:true});
    $("field").scrollIntoView({block:"nearest"});
  };
  $("play").onclick=play;
  $("jump").onclick=()=>{pause();seek(focusTime());};
  $("prev").onclick=()=>{pause();seek(time-1);};
  $("next").onclick=()=>{pause();seek(time+1);};
  $("scrub").oninput=()=>{
    pause();
    const t=$("scrub").valueAsNumber;
    seek(Math.abs(t-focusTime())<.05?focusTime():t);
  };
  document.addEventListener("keydown",e=>{
    if($("info").open||e.target.matches("input,button,select,a,summary")||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.code==="Space"){e.preventDefault();play();}
    if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();pause();seek(time+(e.key==="ArrowLeft"?-1:1));}
  });

  const field=$("field");
  let drag=null;
  function zoom(factor){
    camera.zoom=clamp(camera.zoom*factor,.45,3.5);
    paint();
  }
  field.addEventListener("wheel",e=>{
    if(e.ctrlKey||e.metaKey)return;
    e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-130,130)*.0018));
  },{passive:false});
  $("out").onclick=()=>zoom(.82);
  $("in").onclick=()=>zoom(1/.82);
  $("home").onclick=()=>setView(gameMode?"catcher":player==="pitcher"?"mound":"3d");
  field.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary||camera.view!=="3d")return;
    field.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,yaw:camera.yaw,tilt:camera.tilt};
  };
  field.onlostpointercapture=()=>{drag=null;};
  field.onpointermove=e=>{
    if(!drag||!field.hasPointerCapture(e.pointerId)||camera.view!=="3d")return;
    mark("sights","sight",null);
    camera.yaw=drag.yaw+(e.clientX-drag.x)*.45;
    camera.tilt=clamp(drag.tilt+(e.clientY-drag.y)*.36,0,90);
    paint();
  };
  $("resample").onclick=()=>{params.seed=M.draw(source,"cue",++cueIndex);update();};
  $("example").onclick=()=>{
    Object.assign(params,P.presets.SL,{mph:85,plateX:0,plateZ:30,shape:0,
      rubberX:0,pitcherHeight:defaults.pitcherHeight,extension:defaults.extension,seed:17,noise:.75,cutoff:150,prior:50,variable:true});
    startSetup(M.solo);
    $("reveal").checked=false;followEvent=true;
    FlightLab.compare.reset();
    update();display(true);
    $("compare-view").focus({preventScroll:true});
    $("comparison").scrollIntoView({block:"nearest"});
  };
  $("physical").onclick=()=>{changeMode(false);perception=false;followEvent=true;update();};
  $("perception").onclick=()=>{
    if(!perception||gameMode)$("reveal").checked=false;
    changeMode(false);
    if(player==="pitcher")selectPlayer("hitter");
    perception=true;followEvent=true;update();
  };
  $("reveal").onchange=()=>{followEvent=true;update();};
  $("align").onclick=()=>{
    if(perception||$("align").disabled)return;
    Object.assign(params,P.matchSwing(model.flight,params));
    rememberAim(["aimX","aimZ"]);
    followEvent=true;update();
    const arrival=model.flight.cross(model.swing.interceptY);
    const target=model.flight.at(arrival);
    const actual=model.swing.at(model.swing.targetTime).sweet;
    if(Math.hypot(actual[0]-target[0],actual[2]-target[2])>.22 ||
      Math.abs(model.swing.targetTime-arrival)>.26){
      $("limit").hidden=false;
      $("limit").textContent="Closest available setting. The target is outside the timing or aim range.";
    }
  };
  $("reset").onclick=()=>{
    changeMode(false);replay.reset();
    Object.assign(params,defaults);perception=false;$("reveal").checked=false;
    startSetup(M.solo);
    player="hitter";
    $("scouting").open=false;
    FlightLab.compare.reset();display(false);
    $("rate").value=".1";followEvent=true;setView("3d");update();
  };
  $("notes").onclick=()=>{pause();showSymbols();$("info").showModal();};
  $("close").onclick=()=>$("info").close();
  $("info").onclick=e=>{
    if(e.target!==$("info"))return;
    const rect=e.target.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)e.target.close();
  };
  document.querySelector(".workspace").hidden=false;
  setView("3d");update();
  // Role links open the single-pitch lab. Game links restore the first seed.
  function reviewLink(){
    if(location.hash==="#dirt"){
      $("reset").click();
      Object.assign(params,P.presets.SL,{plateZ:-5});
      startSetup(M.solo);
      selectPlayer("pitcher");update();setView("side");
      return;
    }
    if(location.hash==="#pitcher"||location.hash==="#hitter"){
      $("physical").click();
      display(false);
      selectPlayer(location.hash.slice(1));
      return;
    }
    const link=/^#game(?:\/(\d{1,4})\/(swings|pitches|compare))?$/.exec(location.hash);
    if(!link)return;
    replay.reset();
    changeMode(true);showPlay(0);
    $(link[2]==="swings"?"swing-history":"pitch-history").click();
    $("game-range").value=link[1]||1;
    $("game-range").dispatchEvent(new Event("input"));
    if(link[2]==="compare")display(true);
  }
  window.addEventListener("hashchange",reviewLink);
  reviewLink();
  const watcher=new ResizeObserver(paint);
  watcher.observe(field);watcher.observe($("profile"));
  const appearance=new MutationObserver(()=>requestAnimationFrame(paint));
  appearance.observe(document.documentElement,{attributes:true,attributeFilter:["data-font"]});
  if($("dark-palette")){
    appearance.observe($("dark-palette"),{attributes:true,attributeFilter:["media"]});
    $("dark-palette").addEventListener("load",paint);
  }
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change",paint);
  window.addEventListener("pageshow",()=>setTimeout(()=>{
    if(!gameMode)$("reveal").checked=perception&&model.showActual;
    update();
  },0));
})();
