// Projection and drawing only. Every view consumes the same world-space samples.
(() => {
  "use strict";
  const Lab = globalThis.FlightLab, P = Lab.physics;
  const colors = {ball:"#ffba59", bat:"#55dce1", forecast:"#c9aeff", oldSwing:"#79ceff", gameBat:"#c6f5ff"};
  const rad = Math.PI/180, tau = Math.PI*2;
  const mix = (a,b,f) => a.map((v,i)=>v+(b[i]-v)*f);
  const clamp = (a,lo,hi) => Math.max(lo,Math.min(a,hi));
  const samples = (n,fn) => Array.from({length:n+1},(_,i)=>fn(i/n));
  const views = { "3d":[24,23], catcher:[0,0], side:[90,0], top:[0,90], full:[90,0], mound:[38,31] };

  function createSurface(canvas) {
    const c=canvas.getContext("2d");
    const w=canvas.clientWidth, h=canvas.clientHeight, d=globalThis.window?.devicePixelRatio||1;
    const style=globalThis.getComputedStyle?.(canvas);
    const fontFamily=style?.fontFamily || "system-ui, sans-serif";
    if (canvas.width!==Math.round(w*d)||canvas.height!==Math.round(h*d)) {
      canvas.width=Math.round(w*d); canvas.height=Math.round(h*d);
    }
    c.setTransform(d,0,0,d,0,0);
    c.clearRect(0,0,w,h);
    c.lineJoin="round"; c.lineCap="round"; c.textBaseline="middle";
    c.font="12px "+fontFamily;
    function line(pts,color,width=1,dash=[]) {
      c.beginPath(); c.setLineDash(dash);
      for (const pt of pts) c.lineTo(pt[0],pt[1]);
      c.strokeStyle=color;c.lineWidth=width;c.stroke();c.setLineDash([]);
    }
    function fill(pts,color) {
      c.beginPath();for (const pt of pts) c.lineTo(pt[0],pt[1]);
      c.closePath();c.fillStyle=color;c.fill();
    }
    function circle([x,y],radius,color,stroke,size=1) {
      c.beginPath();c.arc(x,y,radius,0,tau);
      if(color){c.fillStyle=color;c.fill();}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=size;c.stroke();}
    }
    function text(str,[x,y],color,align="center"){
      c.fillStyle=color;c.textAlign=align;c.fillText(str,x,y);
    }
    return {c,w,h,line,fill,circle,text,style,fontFamily};
  }

  // Orthographic projection preserves distances in the selected viewing plane.
  // The oblique view widens smoothly to follow the approach during playback.
  function project(camera,w,h,focus,hand,landmark) {
    const {yaw,tilt,view,zoom}=camera;
    const a=yaw*rad, b=tilt*rad, cx=Math.cos(a),sx=Math.sin(a),cy=Math.cos(b),sy=Math.sin(b);
    const full=view==="full", top=view==="top", oblique=view==="3d";
    const origin=full?[0,333,37]:[0,top?2:0,top?0:27];
    const center=[w*(oblique&&w>500?(hand==="R"?.54:.46):.5),h*(top?.5:oblique?.49:.52)];
    const flatten=([x,y,z])=>{
      x-=origin[0]; y-=origin[1]; z-=origin[2];
      return [x*cx+y*sx,(x*sx-y*cx)*sy-z*cy];
    };
    let k=full?Math.min((w-40)/828,(h-120)/110):
      Math.min(w/(top?155:oblique?112:88),(h-55)/(top?102:oblique?64:55));
    if (oblique&&focus) {
      // Keep part of the approach in frame so the ball moves even as the
      // camera closes in. Fit only to the visible forecast in perception mode.
      const [u,v]=flatten(focus);
      const margin=.66+.34*clamp(focus[1]/P.release[1],0,1);
      k=Math.min(k,margin*(u<0?center[0]-32:w-center[0]-32)/(Math.abs(u)+1),
            margin*(v<0?center[1]-74:h-center[1]-55)/(Math.abs(v)+1));
    }
    // Leave the normal scale alone unless the revealed event (e.g. a low
    // pitch well in front of home or a late touch behind it) would be clipped.
    if (landmark) {
      const [u,v]=flatten(landmark);
      // The camera presets stack above the legend on compact layouts.
      const bottom=w<=520?96:65;
      k=Math.min(k,((u<0?center[0]:w-center[0])-16)/(Math.abs(u)+2),
        (v<0?center[1]-68:h-center[1]-bottom)/(Math.abs(v)+2));
    }
    k*=zoom;
    function pos(p) {
      const [u,v]=flatten(p);
      return [center[0]+u*k,center[1]+v*k];
    }
    return {pos,k};
  }

  const groundTime=p=>p.groundTime??Infinity;
  const reachesPlate=p=>p.plateTime<groundTime(p);
  const plateEnd=p=>Math.min(p.plateTime,groundTime(p));
  function traceEnd(p,swing,encounter) {
    // The bat can meet the ball behind the rear tip or the planned plane.
    // Analytical crossings after first ground contact are never drawn.
    const rear=p.cross(Math.min(-P.zone.halfWidth-P.ballRadius,swing?.interceptY??0));
    return Math.min(groundTime(p),Math.max(rear,encounter?.time??0));
  }

  function visiblePitch(model) {
    const game=model.showActual&&model.gameData;
    const activeSwing=game?.swung===false?null:model.swing;
    if(!model.showActual)return {activeSwing};
    const flight=model.flight;
    const event=activeSwing&&model.encounter;
    const encounter=event?.time<=groundTime(flight)?event:null;
    const end=traceEnd(flight,activeSwing,encounter);
    const dirt=!encounter?.hit&&end===groundTime(flight);
    const surface=dirt?[flight.groundPoint[0],flight.groundPoint[1],0]:null;
    return {game,activeSwing,flight,encounter,end,surface};
  }

  function drawDirt(ctx,[x,y]) {
    const mark=[[x-7,y],[x+7,y]];
    ctx.line(mark,"#362c23",4);
    ctx.line(mark,"#e5bd91",2);
    ctx.circle([x,y],2.8,"#e5bd91","#362c23",1);
  }

  function drawZone(ctx,pos,camera,height,midPlate) {
    const {bottom:lo,top:hi,halfWidth:r}=P.zoneFor(height);
    const path=(points,...args)=>ctx.line(points.map(pos),...args);
    const wash=(points,color)=>ctx.fill(points.map(pos),color);
    const rim=z=>P.plate.map(([x,y])=>[x,y,z]);
    const edge="#e7faf6cc", guide="#d3f5eb60";
    const {view,yaw,tilt}=camera;
    if(view==="top"){
      const base=rim(lo);
      path([...base,base[0]],edge,1.6);
      path([[-r,0,lo],[r,0,lo]],"#284949cc",midPlate?2:1,[4,4]);
      return;
    }
    if(view==="side"||view==="full"){
      // In elevation the front edge and the rear point are 17 inches apart.
      const side=[[0,-r,lo],[0,r,lo],[0,r,hi],[0,-r,hi]];
      wash(side,"#bcf4ed12");
      path([...side,side[0]],edge,1.4);
      if(view==="side")path([[0,0,lo],[0,0,hi]],midPlate?edge:guide,midPlate?2:1,[4,4]);
      return;
    }
    if(view==="3d"){
      const bottom=rim(lo),top=rim(hi);
      const near=top.map(([x,y],i)=>{
        const [u,v]=top[(i+1)%top.length];
        return (v-y)*Math.sin(yaw*rad)+(u-x)*Math.cos(yaw*rad)>1e-8;
      });
      // Fade the far edges so that the narrowing back of the zone is clear.
      for(let i=0;i<top.length;i++){
        const j=(i+1)%top.length;
        if(near[i])wash([bottom[i],bottom[j],top[j],top[i]],"#91e7d40e");
        path([bottom[i],bottom[j]],near[i]?edge:guide,1.3,near[i]?[]:[3,4]);
        const visible=near[i]||near[(i+top.length-1)%top.length];
        path([bottom[i],top[i]],visible?edge:guide,1.25,visible?[]:[3,4]);
        if(tilt>2)path([bottom[i],[...P.plate[i],0]],"#defff83d",1,[3,5]);
      }
      wash(top,"#a6f7e51c");
      path([...top,top[0]],edge,1.4);
      if(!midPlate)return;
    }
    // The catcher sees the full silhouette. In the original game this
    // gridded slice also identifies the precise plane of the take call.
    const grid=[[-r,0,lo],[r,0,lo],[r,0,hi],[-r,0,hi],[-r,0,lo]];
    wash(grid,"#eafffa0c");
    for(const i of [1,2]){
      const x=r*(i*2/3-1),z=lo+(hi-lo)*i/3;
      path([[x,0,lo],[x,0,hi]],guide);
      path([[-r,0,z],[r,0,z]],guide);
    }
    path(grid,edge,1.4);
  }

  // All of our projections are affine. The release, midpoint and crossing
  // determine an exact quadratic Bézier, even as the 3D camera turns. This
  // keeps a game's worth of past flights to one curve per pitch per view.
  function pitchHistory(ctx,game,projectPoint,radius) {
    if(!game?.trails?.length)return;
    const {c}=ctx;
    const markers=[];
    c.save();
    c.globalAlpha=clamp(.9/Math.sqrt(game.trails.length),.13,.48);
    c.lineWidth=1.25;
    for(const p of game.trails){
      const end=plateEnd(p), color=game.colors[p.family];
      const [x0,y0]=projectPoint(p.release,0), [xm,ym]=projectPoint(p.at(end/2),end/2);
      const [x,y]=projectPoint(p.at(end),end);
      c.beginPath();c.moveTo(x0,y0);
      c.quadraticCurveTo(2*xm-(x0+x)/2,2*ym-(y0+y)/2,x,y);
      c.strokeStyle=color;c.stroke();
      if(reachesPlate(p)&&x>=-radius&&x<=ctx.w+radius&&y>=-radius&&y<=ctx.h+radius)
        markers.push({x,y,color,family:p.family});
    }
    c.globalAlpha=.92;
    c.lineWidth=.75;c.strokeStyle="#082022";
    for(const {x,y,color,family} of markers){
      c.beginPath();
      (game.palette??Lab.pitches).drawMarker(c,family,x,y,radius);
      c.fillStyle=color;c.fill();c.stroke();
    }
    c.restore();
  }

  // Sample the entire sweet-spot arc once per swing in world coordinates.
  // Project afresh on every frame, so trails move with the 3D camera zoom.
  const swingArcs=new WeakMap();
  function swingHistory(ctx,game,projectPoint) {
    if(!game?.swingTrails?.length)return;
    const {c}=ctx;
    c.save();
    c.globalAlpha=clamp(.78/Math.sqrt(game.swingTrails.length),.13,.5);
    for(const bat of game.swingTrails){
      if(!swingArcs.has(bat))
        swingArcs.set(bat,samples(72,t=>bat.at(bat.start+t*(bat.end-bat.start)).sweet));
      ctx.line(swingArcs.get(bat).map(projectPoint),colors.oldSwing,1.45);
    }
    c.restore();
  }

  // A second orthographic projection exposes the lateral component that is
  // invisible in the side elevation. Both projections use the same inch scale.
  function overhead(ctx,pos,k,model,time,visible) {
    const {w,h,c,line,fill,circle,text}=ctx;
    const {showActual,swing,forecast,cue}=model;
    const {flight,game,activeSwing,end,surface}=visible;
    const mid=Math.min(h*(w<490?.735:.765),h-(w<=520?96:65));
    const point=([x,y])=>[pos([0,y,0])[0],mid+x*k];
    const plate=point([0,0]),rubber=point([0,P.pitchingPlateY]);
    const shape=(points,color)=>fill(points.map(point),color);
    const hw=P.mound.halfWidth,y=P.pitchingPlateY;
    line([plate,rubber],"#dbe7d85c",1,[4,4]);
    shape([[-hw,y],[hw,y],[hw,y+6],[-hw,y+6]],"#dce5d6");
    shape(P.plate,"#cbe2db");
    for(const dy of [-1,1]){
      const [x,t]=point([swing.stance.x,swing.stance.y+dy*P.box.halfStride]);
      line([[x,t-5*k],[x,t+5*k]],"#8bdbcd",Math.max(2,k*3));
    }
    function path(p,color,width,until=traceEnd(p,activeSwing)) {
      line(samples(50,f=>point(p.at(f*until))),color,width);
      circle(point(p.release),2.3,color);
      if(time<=until)circle(point(p.at(time)),3,color,"#f4f4ed");
    }
    if(forecast){
      for(const p of forecast.paths){
        c.globalAlpha=.24*Math.sqrt(p.weight*19);
        path(p,colors.forecast,1);
      }
      c.globalAlpha=1;
      path(forecast.paths[0],colors.forecast,1.5);
      for(const sample of cue)circle(point(sample.pos),2,"#1a3334","#fcfff9");
    }
    if(showActual){
      const color=game?game.colors[flight.family]:colors.ball;
      pitchHistory(ctx,game,point,2);
      swingHistory(ctx,game,point);
      const [x,t]=point([model.params.rubberX,y+3]);
      circle([x,t],3.2,color,"#173831");
      line([[x,t],point(flight.release)],game?color+"99":"#ffc87999",1,[3,4]);
      path(flight,color,2,end);
      if(surface&&time>=end)drawDirt(ctx,point(surface));
    }
    if(activeSwing) {
      const pose=swing.at(time);
      line([point(pose.knob),point(pose.tip)],game?colors.gameBat:colors.bat,Math.max(2,k*2));
    }
    text("Top",[w<520?8:16,mid],"#b8dcd4","left");
    text("Side",[w<520?8:16,pos([0,0,46])[1]],"#b8dcd4","left");
  }

  function drawStance(ctx,pos,k,feet) {
    const {x,y,sign}=feet, span=P.box.halfStride;
    const at=(dx,dy)=>pos([x-sign*dx,y+dy,0]);
    ctx.line([at(0,-span),at(0,span)],"#83e7dc99",1,[3,4]);
    const sole=[[-5.5,-.7],[-4.8,-1.7],[-2,-1.7],[.6,-2.15],[3.4,-2.1],
      [5,-1.6],[5.5,0],[5,1.6],[3.5,2.2],[.4,2.1],[-2,1.5],[-4.8,1.55],[-5.5,.7],[-5.5,-.7]];
    for(const foot of [-1,1]){
      const shoe=(u,v)=>at(u,foot*(span+v+.14*u));
      const shape=sole.map(([u,v])=>shoe(u,v));
      ctx.fill(shape,"#23726f");
      ctx.line(shape,"#a4e8db",Math.max(1,k*.2));
      if(k>2.2)for(const d of [-1,.25,1.5])ctx.line([shoe(d,-1),shoe(d,1)],"#c4f5e1",1);
    }
  }

  function drawBall(ctx,point,radius,ms,minRadius=3.8) {
    const {circle,c}=ctx;
    const [x,y]=point, r=Math.max(minRadius,radius);
    c.save();c.translate(x,y);c.rotate(ms*.067);
    const g=c.createRadialGradient(-.25*r,-.35*r,.04*r,0,0,r);
    g.addColorStop(0,"#ffffff");g.addColorStop(.65,"#fff9e7");g.addColorStop(1,"#bcb3a3");
    c.shadowColor="#01171699";c.shadowBlur=4;c.shadowOffsetY=2;
    circle([0,0],r,g);c.shadowBlur=0;c.shadowOffsetY=0;
    if (r>5) {
      c.clip();
      for(const side of [-1,1]){
        const curve=samples(18,f=>[side*r*(.34+2.6*(f-.5)**2),r*(f-.5)*1.92]);
        ctx.line(curve,"#ae4b3b",Math.max(.7,r*.058));
        for(let i=1;i<18;i+=2){
          const [u,v]=curve[i], d=r*.11;
          ctx.line([[u-d,v-d*.44],[u+d,v+d*.44]],"#a52f23",Math.max(.65,r*.057));
        }
      }
    }
    c.restore();
  }

  function drawBat(ctx,pos,k,bat) {
    const {c,fill,line}=ctx;
    const [x,y]=pos(bat.knob),tip=pos(bat.tip);
    const length=Math.hypot(tip[0]-x,tip[1]-y);
    const projected=Math.sqrt(Math.max(0,1-(length/(P.batLength*k))**2));
    const radius=f=>P.batRadius(f)*k;
    c.save(); c.translate(x,y); c.rotate(Math.atan2(tip[1]-y,tip[0]-x));
    const wood=c.createLinearGradient(0,-1.3*k,0,1.3*k);
    [[0,"#bf874a"],[.17,"#f1c589"],[.35,"#ffe3b7"],[.57,"#eab87b"],[.82,"#a96c34"],[1,"#774625"]]
      .forEach(([t,color])=>wood.addColorStop(t,color));
    function band(from,to,paint) {
      const side=[from,...P.batSections.filter(f=>f>from&&f<to),to];
      fill([...side.map(f=>[length*f,-radius(f)]),...side.reverse().map(f=>[length*f,radius(f)])],paint);
    }
    c.shadowColor="#02191588";c.shadowBlur=5;c.shadowOffsetY=3;
    band(0,1,wood);c.shadowBlur=0;c.shadowOffsetY=0;
    const leather=c.createLinearGradient(0,-k,0,k);
    leather.addColorStop(0,"#172828"); leather.addColorStop(.35,"#596465"); leather.addColorStop(.65,"#263534"); leather.addColorStop(1,"#142727");
    band(.03,.31,leather);
    for(let f=.045;f<.30;f+=.025) line([[length*f,-radius(f)],[length*(f+.012),radius(f)]],"#bac1ad55",.65);
    for(const f of [.31,.327,.652,.675])band(f,f+.009,"#644328");
    for(let j=0;j<5;j++) {
      const p=(j-2)/3;
      line(samples(40,f=>{const u=.35+f*.65;return [length*u,radius(u)*(p+Math.sin(u*16+j)*.045)];}),"#5d391c35",.6);
    }
    if(projected>1e-6){
      c.beginPath();c.ellipse(length,0,projected*1.3*k,1.3*k,0,0,tau);
      c.fillStyle="#cd945e";c.fill();c.strokeStyle="#88532c";c.lineWidth=.65;c.stroke();
    }
    c.restore();
  }

  const gapLabel=gap=>(gap<.005?"<0.01":gap.toFixed(2))+" in";
  function contactLabel(offset){
    const distance=Math.abs(offset);
    if(distance<1e-8)return "On the sweet spot";
    return gapLabel(distance)+" toward "+(offset<0?"handle":"tip");
  }
  const ballSurface=({surface,ball,gap})=>mix(surface,ball,gap/(gap+P.ballRadius));
  const contactColor="#ffe984", contactInk="#10292c";

  // Keep the annotation on the first point of contact, even if playback
  // continues along the original paths or the viewer moves the camera.
  function drawContact(ctx,pos,event,bat,full){
    const {w,h,c,line,circle,text,fontFamily}=ctx;
    const [x,y]=pos(event.surface);
    if(x<0||x>w||y<0||y>h)return;
    c.save();
    const compact=w<500, detail=contactLabel(event.offset);
    const detailFont=(compact?12:14)+"px "+fontFamily;
    c.font=detailFont;
    const width=Math.ceil(c.measureText(detail)?.width??detail.length*7)+22;
    const height=compact?44:49, reach=width/2+(compact?20:50);
    const direction=x<reach?1:x>w-reach?-1:x>pos(bat.knob)[0]?1:-1;
    // The zoom controls stack on the right in narrow views. Leave the
    // lower corners free for the legend and camera presets as well.
    const cy=clamp(y+(!full&&y<h*.53?1:-1)*(compact?66:82),84,h-(compact?110:72));
    const right=w<610&&cy-height/2<166?56:10;
    const cx=clamp(x+direction*reach,width/2+10,w-width/2-right);
    const leader=[[x,y],[cx,cy]];
    line(leader,contactInk,4);
    line(leader,contactColor,2);
    circle([x,y],compact?5.2:6.2,contactColor,contactInk,2);
    c.beginPath();c.roundRect(cx-width/2,cy-height/2,width,height,5);
    c.fillStyle="#08282b";c.fill();
    c.strokeStyle=contactColor;c.lineWidth=1.4;c.stroke();
    text(detail,[cx,cy+9],"#f6fbfa");
    c.font="bold "+(compact?13:15)+"px "+fontFamily;
    text("Contact",[cx,cy-9],contactColor);
    c.restore();
  }

  // Look squarely at the plane containing the bat axis and the ball center.
  // The two nearest surfaces also lie in it, even for a miss off the end cap.
  // This view preserves the full gap when a field projection hides it.
  function drawMiss(ctx,pos,bat,event) {
    const {w,h,c,line,text,fontFamily}=ctx;
    const {ball,surface,gap,time}=event;
    const cross=([x,y,z],[a,b,d])=>[y*d-z*b,z*a-x*d,x*b-y*a];
    const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n);};
    const axis=bat.tip.map((x,i)=>x-bat.knob[i]);
    let normal=cross(axis,ball.map((x,i)=>x-bat.knob[i]));
    if(Math.hypot(...normal)<1e-8)normal=cross(axis,[0,0,1]);
    normal=unit(normal);
    if(normal[1]>0)normal=normal.map(x=>-x);
    const right=Math.hypot(normal[0],normal[1])<1e-8?[1,0,0]:unit([-normal[1],normal[0],0]);
    const up=cross(normal,right);
    const ballEdge=ballSurface(event);
    const center=mix(surface,ballEdge,.5);
    const compact=w<500, width=compact?Math.min(108,w*.34):164, height=compact?94:134;
    const left=pos(center)[0]>w-width-30?12:w-width-12;
    const top=h-height-(compact?84:60);
    // Zoom in on the surfaces for sub-inch misses. Leave room for the
    // ball's far side on a wider miss.
    const scale=(height-26)/(gap+3.7+2.8*Math.min(1,gap));
    const project=point=>{
      const along=v=>v.reduce((sum,x,i)=>sum+x*(point[i]-center[i]),0);
      return [left+width/2+scale*along(right),top+(height-26)/2-scale*along(up)];
    };
    c.save();
    c.beginPath();c.roundRect(left,top,width,height,6);
    c.fillStyle="#08282b";c.fill();
    c.strokeStyle="#c2eae7a6";c.lineWidth=1.5;c.stroke();
    c.clip();
    drawBat(ctx,project,scale,bat);
    drawBall(ctx,project(ball),scale*P.ballRadius,time,0);
    if(gap*scale>5)line([project(surface),project(ballEdge)],"#ffdc88",2);
    c.fillStyle="#041c20";c.fillRect(left,top+height-26,width,26);
    c.font="600 "+(compact?12:14)+"px "+fontFamily;
    text(gapLabel(gap)+" gap",[left+width/2,top+height-13],"#ffdc88");
    c.restore();
  }

  // Orthographic view from above the plate side of the mound. The origin
  // for dimensions is the center of the rubber's front edge, 10 in high.
  function mound(ctx,model,time,camera) {
    const {w,h,c,line,fill,circle,text,fontFamily}=ctx;
    const {forecast,cue,showActual}=model;
    const ref=showActual?model.flight:forecast.paths[0];
    const [rx,ry,rz]=ref.release, rubberY=P.pitchingPlateY, half=P.mound.halfWidth;
    // Recover the arm slot from this visible release above the 10-inch
    // mound. A hidden view uses only the leading forecast path.
    const lateral=rx-P.geometryAtRelease(rz).sideOffset, extension=rubberY-ry;
    const game=showActual&&model.gameData;
    const color=game?game.colors[ref.family]:showActual?colors.ball:colors.forecast;
    const yaw=camera.yaw*rad, tilt=camera.tilt*rad;
    const ca=Math.cos(yaw), sa=Math.sin(yaw), cb=Math.cos(tilt), sb=Math.sin(tilt);
    const compact=w<550, top=compact?58:68, bottom=h-(w<490?90:60);
    const left=compact?10:22, right=w-(compact?48:28);
    // Fit the full projected height range (44 inches above the rubber,
    // 48 below) between the captions at the default zoom. The frame stays
    // fixed as the user changes pitcher height, extension or rubber position.
    const span=bottom-top-40-25;
    const cx=(left+right)/2, cy=top+40+span*44/92;
    const k=Math.max(.2,Math.min((right-left)/152,span/92))*(camera.zoom||1);
    const at=(x,y,z)=>[cx+k*(30+x*ca+y*sa),cy+k*((x*sa-y*ca)*sb-(z-10)*cb)];
    const pos=([x,y,z])=>at(x,y-rubberY,z);

    // The distant field is schematic. The mound, rubber, release, guides
    // and pitched ball share one inch scale and the same projection.
    Lab.park.draw(ctx,camera);
    const ring=(r,z)=>samples(80,t=>at(108*r*Math.cos(t*tau),94.5*r*Math.sin(t*tau)-11.5,z));
    const rim=ring(1,0), center=at(0,0,10);
    const dirt=c.createRadialGradient(...center,k*8,...center,k*102);
    dirt.addColorStop(0,"#a87952");dirt.addColorStop(.58,"#885a3c");dirt.addColorStop(1,"#503729");
    fill(rim,dirt);
    line(rim,"#e1b58466",1.3);
    for(const r of [.34,.68])line(ring(r,(1-r)*15),"#e8c39838",1);
    // Fixed seedless scuffs prevent flicker during playback.
    for(let i=1;i<=170;i++) {
      const radius=Math.sqrt((i*.754877666)%1);
      const x=106*radius*Math.cos(2.4*i), y=93*radius*Math.sin(2.4*i)-11.5;
      const z=Math.min(10,15*(1-radius));
      line([at(x,y,z),at(x+1+i%3,y+.5,z)],i%3?"#42280e34":"#f8d1a444",Math.max(.7,k*.35));
    }
    // Short ruler marks along the centerline point from the rubber to home.
    line([at(0,54,10),at(0,-145,10)],"#faedda88",1,[4,5]);
    for(let y=0;y>=-120;y-=12)line([at(-2,y,10),at(2,y,10)],"#ffeace8c");
    const rubber=[at(-half,0,10),at(half,0,10),at(half,6,10),at(-half,6,10)];
    fill([rubber[0],rubber[1],at(half,0,8.4),at(-half,0,8.4)],"#bbb8a7");
    fill(rubber,"#fffef4");
    line([...rubber,rubber[0]],"#f8f5de");
    for(let i=-9;i<half;i+=3)line([at(i,0,10),at(i,i===0?6:2,10)],"#4d554f",i===0?1.4:.9);

    const dot=at(lateral,3,10), release=pos(ref.release);
    const foot=at(rx,-extension,10), front=at(22,0,10), back=at(22,-extension,10);
    line([dot,foot],color+"ac",1.4,[5,4]);
    line([rubber[1],front],"#dff7f5ac",1,[3,3]);
    line([foot,back],"#dff7f5ac",1,[3,3]);
    line([front,back],"#daf5ea",1.4);
    for(const y of [0,-extension])line([at(19,y,10),at(25,y,10)],"#daf5ea",1.4);
    line([release,foot],color,1.5,[4,4]);
    circle(foot,3.5,"#352d24",color,1.5);
    // Draw the path all the way off the near edge, retaining the release
    // marker when the clock advances past the mound.
    const trace=(p,until=plateEnd(p))=>samples(50,t=>pos(p.at(until*t)));
    if(forecast){
      for(const p of forecast.paths){
        c.globalAlpha=.23*Math.sqrt(p.weight*19);
        line(trace(p),colors.forecast,1.4);
        circle(pos(p.release),2.5,colors.forecast);
        if(time<plateEnd(p))circle(pos(p.at(time)),2.5,colors.forecast);
      }
      c.globalAlpha=1;
      const lead=forecast.paths[0];
      line(trace(lead),"#e9dfff",1.8,[5,4]);
      for(const sample of cue)circle(pos(sample.pos),3.7,"#192b42","#fff",1.5);
    }
    if(showActual){
      pitchHistory(ctx,game,pos,2.6);
      const end=plateEnd(ref);
      line(trace(ref,end),game?color+"ba":"#ffcf8a",2,[6,5]);
      line(trace(ref,Math.min(time,end)),color,2.8);
      for(let t=10;t<end;t+=10)circle(pos(ref.at(t)),2.4,game?color:"#ffdda5");
    }

    // Keep the four captions clear of the camera controls and the legend.
    const shade=c.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,"#071d27e6");shade.addColorStop(.42,"#071d2700");
    shade.addColorStop(.67,"#071d2700");shade.addColorStop(1,"#071d27eb");
    c.fillStyle=shade;c.fillRect(0,0,w,h);
    const offset=Math.min((right-left)*.25,Math.max(60,48*k));
    const lx=cx-offset, hx=cx+offset, base=bottom-8;
    const leader=(pt,x,y)=>line([pt,[x,y]],"#eef7e0ad",1.1);
    leader(release,lx,top+31);
    leader(dot,hx,top+31);
    leader(mix(front,back,.5),hx,base-12);
    circle(dot,4.8,color,"#132e32",1.8);
    circle(release,6,"#163233",color,2);
    circle(release,2.2,color);
    if(showActual && time<plateEnd(ref))drawBall(ctx,pos(ref.at(time)),k*P.ballRadius,time);

    c.save();
    c.shadowColor="#03191f";c.shadowBlur=4;
    c.font=(compact?"600 12px ":"600 14px ")+fontFamily;
    text(showActual?"Release":"Est. release",[lx,top+5],"#fffef4");
    text("Rubber 24×6 in",[hx,top+5],"#fffef4");
    const amount=Math.abs(lateral);
    const placement=amount<.05?"Centered":amount.toFixed(1)+" in "+(lateral>0?"right":"left");
    c.font=(compact?"12px ":"13px ")+fontFamily;
    text(Number(rz.toFixed(2))+" in high",[lx,top+21],color);
    text(placement,[hx,top+21],color);
    text(extension.toFixed(1)+" in extension",[hx,base],"#f0fcf8");
    const arrow=lx-(compact?35:43);
    line([[arrow+10,base-6],[arrow,base+3],[arrow+1,base-4]],"#f0fcf8",1.7);
    line([[arrow,base+3],[arrow+7,base+3]],"#f0fcf8",1.7);
    text("To plate",[arrow+16,base],"#f0fcf8","left");
    c.restore();
  }

  function field(canvas,model,time,camera) {
    const {swing,forecast,cue,params,showActual}=model;
    const ctx=createSurface(canvas),{c,w,h,line,fill,circle,text}=ctx;
    const full=camera.view==="full", top=camera.view==="top";
    const visible=visiblePitch(model);
    const {game,activeSwing,flight,encounter,end,surface}=visible;
    const ref=showActual?flight:forecast.paths[0];
    const miss=encounter&&!encounter.hit&&!encounter.censored;
    const closest=miss&&time===encounter.time;
    const sweep=miss?clamp((Math.abs(time-encounter.time)-3)/22,0,1):1;
    const focus=ref.at(Math.min(time,end??traceEnd(ref,activeSwing)));
    const {pos,k}=project(camera,w,h,focus,params.hand,surface??encounter?.ball);
    const path=(xyz,...args)=>line(xyz.map(pos),...args);
    const poly=(xyz,color)=>fill(xyz.map(pos),color);
    const ground=(x,y)=>[x,y,0];
    const bg=c.createRadialGradient(.48*w,.49*h,4,.46*w,.53*h,w*.74);
    bg.addColorStop(0,"#1b4644");bg.addColorStop(.72,"#0c2b2e");bg.addColorStop(1,"#092428");
    c.fillStyle=bg;c.fillRect(0,0,w,h);
    if(camera.view==="mound")return mound(ctx,model,time,camera);
    const floor=camera.tilt>2;
    if(floor){
      const step=k>2.3?12:48;
      const span=Math.min(2600,Math.ceil(Math.max(w,h)/k/Math.max(.1,Math.sin(camera.tilt*rad))));
      for(let i=-span+span%step;i<=span;i+=step){
        path([ground(i,-span),ground(i,span)],"#bad7cd13");
        path([ground(-span,i),ground(span,i)],"#bad7cd13");
      }
      Lab.park.draw(ctx,camera);
      const {inner,outer,halfDepth:d}=P.box;
      for(const s of [1,-1]){
        const box=[[inner,-d],[outer,-d],[outer,d],[inner,d],[inner,-d]].map(([x,y])=>ground(s*x,y));
        const active=s===swing.stance.sign;
        if(active)poly(box,"#62e0ce0c");
        path(box,active?"#abe6d987":"#d5ebe644",Math.max(.7,k*.28));
        path([ground(s*8.5,0),ground(s*220,211.5)],"#e5efe422",Math.max(1,k*.22));
      }
      drawStance(ctx,pos,k,swing.stance);
      const plate=P.plate.map(([x,y])=>ground(x,y));
      poly(plate,"#cee1d7bb");path([...plate,plate[0]],"#e5f6ee",1.3);
      if(activeSwing&&sweep){
        const shade=samples(72,f=>swing.at(swing.start+f*(swing.end-swing.start)).sweet);
        c.save();c.globalAlpha=sweep;c.shadowColor="#041714";c.shadowBlur=5;
        path(shade.map(([x,y])=>ground(x,y)),"#05171739",Math.max(1,k*.65));
        c.restore();
      }
    } else {
      const spacing=full?60:12;
      for(let i=-30;i<=30;i++){
        const p=pos([0,0,0]);
        line([[p[0]+i*spacing*k,0],[p[0]+i*spacing*k,h]],"#d3ede711");
        line([[0,p[1]+i*spacing*k],[w,p[1]+i*spacing*k]],"#d3ede711");
      }
      Lab.park.draw(ctx,camera);
      path([[-400,-800,0],[400,1100,0]],"#aecbc865",1.3);
      if(!full)path([[-8.5,-8.5,0],[8.5,8.5,0]],"#e0eee6",3);
    }
    drawZone(ctx,pos,camera,params.height,model.midPlate);
    if(top){
      for(const side of [-1,1]){
        const offset=Math.min(w*.30,45*k);
        text(side===1?"1B ↗":"↖ 3B",[w/2+side*offset,Math.max(65,pos([0,36,0])[1]-15)],"#b8dcd4");
      }
    }

    if(full){
      const rubber=P.pitchingPlateY;
      const mound=[[rubber-106,0],[rubber-78,4],[rubber-6,10],[rubber+30,10],[rubber+83,0]]
        .map(([y,z])=>[0,y,z]);
      poly(mound,"#947758");path(mound,"#b69972",1);
      path([[0,rubber,10],[0,rubber+6,10]],"#fafff5",3);
      const [rx,ry]=pos([0,rubber,10]),[sx]=pos(ref.release);
      const ext=(rubber-ref.release[1]).toFixed(1);
      line([[sx,ry-4],[sx,ry-9],[rx,ry-9],[rx,ry-4]],"#e2eddbb0",1.2);
      const label=(showActual?"Release":"Est. release")+" · "+ext+" in";
      for(const [distance,name] of [[0,"Plate"],[ref.release[1],label]]){
        const p=pos([0,distance,0]);
        line([[p[0],p[1]-80*k-12],[p[0],p[1]]],"#dae6e764",1,[3,4]);
        text(name,[distance?rx+4:p[0],p[1]+17],"#c7ddd6",distance?"right":"left");
      }
      if(camera.zoom<=1.05)overhead(ctx,pos,k,model,time,visible);
    }
    pitchHistory(ctx,game,pos,full?2:clamp(k*.65,2.5,4));
    swingHistory(ctx,game,pos);
    if(activeSwing&&sweep){
      c.save();c.globalAlpha=sweep;
      // Trace the barrel's swept surface. Light ribs are synchronous snapshots.
      const blades=samples(112,t=>swing.at(swing.start+t*(swing.end-swing.start)));
      if (!full) {
        const ribbon=blades.map(b=>b.tip).concat(blades.slice().reverse().map(b=>mix(b.knob,b.tip,.56)));
        const sheet=c.createLinearGradient(0,0,0,h);
        sheet.addColorStop(0,"#66eff204");sheet.addColorStop(.45,"#5ae1eb2a");sheet.addColorStop(.74,"#5ae1eb14");sheet.addColorStop(1,"#5ae1eb00");
        poly(ribbon,sheet);
        path(blades.map(b=>b.tip),"#7bf5f556",1);
        for(let t=Math.ceil(swing.start/10)*10;t<swing.end;t+=10) {
          const b=swing.at(t);
          path([mix(b.knob,b.tip,.56),b.tip],"#a0faff29",1);
        }
      }
      path(blades.map(b=>b.sweet),game?colors.gameBat+"ac":"#5bdfe5b0",2);
      if(time>swing.start){
        path(samples(75,f=>swing.at(swing.start+f*(Math.min(time,swing.end)-swing.start)).sweet),game?colors.gameBat:colors.bat,2.6);
      }
      if (!full&&k>2) for(let t=swing.targetTime-80;t<swing.targetTime+90;t+=10) {
        circle(pos(swing.at(t).sweet),2.3,game?colors.gameBat:"#8ef1f1");
      }
      c.restore();
    }

    const arc=(p,until)=>samples(55,f=>p.at(f*until));
    if (forecast) {
      for (const p of forecast.paths) {
        const weight=Math.sqrt(p.weight*19);
        if(weight<.025)continue;
        c.globalAlpha=.25*weight;
        const until=traceEnd(p,activeSwing);
        path(arc(p,until),colors.forecast,1.3);
        c.globalAlpha=.74*weight;
        if(reachesPlate(p))circle(pos(p.at(p.plateTime)),full?1.3:2.5,colors.forecast);
        if(time<until)circle(pos(p.at(time)),full?1.8:3.2,"#192b42",colors.forecast,1.1);
      }
      c.globalAlpha=1;
      path(arc(forecast.paths[0],traceEnd(forecast.paths[0],activeSwing)),"#e0ceff",1.9,[6,5]);
    }
    if(showActual){
      const color=game?game.colors[flight.family]:colors.ball;
      path(arc(flight,end),color+"a0",2,[5,5]);
      path(arc(flight,Math.min(time,end)),color,2.8);
      for(let t=0;t<end;t+=full||k<2?50:10){
        circle(pos(flight.at(t)),full?1.9:2.6,game?color:"#ffcf8a");
      }
      if(reachesPlate(flight)){
        const [x,y]=pos(flight.at(flight.plateTime));
        if(game){
          c.beginPath();
          (game.palette??Lab.pitches).drawMarker(c,flight.family,x,y,4.5);
          c.fillStyle="#163233";c.fill();c.strokeStyle=color;c.lineWidth=1.8;c.stroke();
        }else circle([x,y],4,"#163233",color,1.8);
      }
    }
    if(forecast) {
      for(const sample of cue)circle(pos(sample.pos),3.7,"#1a3334","#fcfff9",1.6);
    }
    if(activeSwing){
      const bat=swing.at(time);
      drawBat(ctx,pos,k,bat);
      circle(pos(bat.sweet),Math.max(3,Math.min(5,k*.6)),"#2bafba","#e7fffc",1.5);
    }
    if(showActual && time<=groundTime(flight) && (time<=end||time<flight.plateTime+38)) {
      const ball=flight.at(time);
      if(floor)path([ground(ball[0],ball[1]),ball],game?game.colors[flight.family]+"66":"#ffcf8966",1,[2,4]);
      if(closest)path([ballSurface(encounter),encounter.surface],"#ffdc88",2);
      if(k<3)circle(pos(ball),7,null,"#fff4c4",1.3);
      drawBall(ctx,pos(ball),k*P.ballRadius,time);
    }
    if(surface&&time>=end)drawDirt(ctx,pos(surface));
    if (camera.view==="catcher"||camera.view==="side") {
      for (const z of [12,24,36,48,60]) {
        const [,y]=pos([0,0,z]);
        if(y>74&&y<h-42)text(z+" in",[16,y],"#b7d4ce","left");
      }
    }
    if (!full&&camera.view!=="catcher"&&camera.view!=="side") {
      const scale=k>=3||top?12:60;
      const x=18,y=h-62;
      line([[x,y-4],[x,y],[x+scale*k,y],[x+scale*k,y-4]],"#d3e8e2ac",1.2);
      text(scale+" in",[x+scale*k*.5,y-13],"#c9e3db");
    }
    const shade=c.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,"#082022b3");shade.addColorStop(.18,"#08202200");
    shade.addColorStop(.82,"#08202200");shade.addColorStop(1,"#082022ce");
    c.fillStyle=shade;c.fillRect(0,0,w,h);
    if(closest&&!full)drawMiss(ctx,pos,swing.at(time),encounter);
    if(showActual&&activeSwing&&encounter?.hit&&time>=encounter.time)
      drawContact(ctx,pos,encounter,swing.at(encounter.time),full);
  }

  function timeline(canvas,model,time) {
    const {swing,forecast,cue,showActual,duration}=model;
    const {game,activeSwing,flight,encounter,end,surface}=visiblePitch(model);
    const {c,w,h,line,circle,text,style}=createSurface(canvas);
    const scheme=globalThis.document?.documentElement?.dataset?.theme || style?.colorScheme;
    const dark=scheme==="dark" || (scheme==="light dark" && globalThis.window?.matchMedia?.("(prefers-color-scheme: dark)").matches);
    function token(name,fallback) {
      const value=style?.getPropertyValue?.(name)?.trim();
      // Standalone CSS stores an unresolved light-dark() expression. Unlike
      // the website's plain palette values, this may not be a canvas color.
      return value && !value.startsWith("light-dark(") ? value : fallback;
    }
    const ink=token("--ink",dark?"#eef4f6":"#15252e");
    const muted=token("--muted",dark?"#b5c6ce":"#52636d");
    const grid=token("--line",dark?"#40535f":"#cbd7dc");
    const panel=token("--panel",dark?"#17242c":"#ffffff");
    const ball=game?game.colors[flight.family]:token("--focus",dark?"#ffd181":"#ab5714");
    const bat=game?(dark?colors.gameBat:"#105e89"):token("--teal",dark?"#64d8d1":"#087e8b");
    const prediction=dark?"#d2b2ff":"#7040ad";
    // Use only visible data to size the chart, including a possible short
    // rise out of the hand and noisy cues above the release.
    function peak(p){
      if(p.velocity[2]<=0)return p.release[2];
      const apex=-1000*p.velocity[2]/p.acceleration[2];
      return p.at(Math.min(apex,traceEnd(p,activeSwing)))[2];
    }
    let high=showActual?peak(flight):0;
    if(forecast)high=Math.max(high,...forecast.paths.map(peak),...cue.map(p=>p.pos[2]));
    if(activeSwing)high=Math.max(high,swing.at(swing.start).sweet[2],swing.at(swing.end).sweet[2]);
    // In a blind forecast, infer the top guide only from the visible path.
    // The scripted game uses the reference pitcher, independent of the batter.
    const standing=showActual?(model.params.pitcherHeight??P.defaults.height):
      P.geometryAtRelease(forecast.paths[0].release[2]).scale*P.defaults.height;
    const top=standing+P.mound.height, zone=P.zoneFor(model.params.height);
    const maxZ=Math.max(top,high+5);
    const x=t=>38+(w-55)*t/duration, y=z=>h-24-(h-40)*z/maxZ;
    const label=showActual?top+" in":"≈"+Math.round(top)+"″";
    const inches=z=>Math.round(z*1000)/1000;
    const summary="Height in inches since release. "+(showActual?"":"Estimated ")+
      "pitcher plus mound "+inches(top)+". Strike zone "+inches(zone.bottom)+" to "+inches(zone.top)+". Dirt at zero.";
    if(canvas.title!==summary){
      canvas.title=summary;
      canvas.setAttribute?.("aria-label",summary);
    }
    line([[38,y(0)],[38,6]],grid);
    for(const [height,tick,dashed] of [[top,label,false],[zone.top,zone.top.toFixed(2),true],
      [zone.bottom,zone.bottom.toFixed(2),true],[0,"0",false]]) {
      const v=y(height);
      c.globalAlpha=dashed?.65:1;
      line([[38,v],[w-17,v]],dashed?muted:grid,1,dashed?[5,4]:[]);
      c.globalAlpha=1;
      c.textAlign="right";c.fillStyle=muted;c.fillText(tick,33,v,32);
    }
    const step=w<450?200:100;
    for(let t=0;t<=duration;t+=step)text(t+(t===0?" ms":""),[x(t),h-9],muted);
    function trace(p,color,width,until=traceEnd(p,activeSwing)){
      line(samples(50,f=>[x(f*until),y(p.at(f*until)[2])]),color,width);
    }
    if(forecast){
      const cutoff=cue.at(-1).t;
      c.fillStyle=prediction+"12";c.fillRect(x(0),3,x(cutoff)-x(0),y(0)-3);
      for (const p of forecast.paths){
        c.globalAlpha=Math.sqrt(p.weight*19)*.26;
        trace(p,prediction,1.5);
      }
      c.globalAlpha=1;
      line([[x(cutoff),6],[x(cutoff),y(0)]],prediction,1.2,[3,4]);
      trace(forecast.paths[0],prediction,1.8);
      for (const p of cue)circle([x(p.t),y(p.pos[2])],3.4,panel,prediction,1.5);
    }
    if(showActual){
      // The field palette needs a contrasting edge on light paper.
      if(game&&!dark)trace(flight,ink,4,end);
      trace(flight,ball,2.4,end);
    }
    if(activeSwing)line(samples(75,f=>{
      const t=swing.start+f*(swing.end-swing.start);
      return [x(t),y(swing.at(t).sweet[2])];
    }),bat,2.4);
    const px=x(time);
    line([[px,3],[px,y(0)]],ink,1.5);
    circle([px,5],4,ink);
    if(showActual&&time<=end){
      const py=y(flight.at(time)[2]);
      if(game){
        c.beginPath();
        (game.palette??Lab.pitches).drawMarker(c,flight.family,px,py,4);
        c.fillStyle=ball;c.fill();c.strokeStyle=dark?panel:ink;c.lineWidth=1.4;c.stroke();
      }else circle([px,py],4,ball,panel,1.4);
    }
    if(activeSwing&&time>=swing.start&&time<=swing.end)circle([px,y(swing.at(time).sweet[2])],4,bat,panel,1.4);
    if(surface&&time>=end){
      const tx=x(end),ty=y(0),right=tx<w-42;
      circle([tx,ty],3.6,dark?"#e5bd91":"#975422",panel,1.4);
      text("Dirt",[tx+(right?8:-8),ty-9],muted,right?"left":"right");
    }
    if(encounter?.hit&&time>=encounter.time){
      const tx=x(encounter.time),ty=y(encounter.surface[2]);
      line([[tx,7],[tx,ty-5]],dark?contactColor:contactInk,1.5,[3,3]);
      circle([tx,ty],5,contactColor,contactInk,1.6);
      circle([tx,6],5,contactColor,contactInk,1.6);
      const right=tx<w-66;
      text("Contact",[tx+(right?10:-10),9],muted,right?"left":"right");
    }
  }

  Lab.scene={views,field,timeline,gapLabel,contactLabel};
})();
