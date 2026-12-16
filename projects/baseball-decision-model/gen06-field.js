// GEN-06 playback. Only the supplied Julia samples move the ball and bat.
(() => {
  "use strict";
  const TAU = 2 * Math.PI, cache = new WeakMap();
  const ice = "#67edfc", gold = "#ffbd55", ivory = "#fff7da";
  const plate = [[-8.5,8.5],[8.5,8.5],[8.5,0],[0,-8.5],[-8.5,0]];
  // Station and radius in inches, from minimal/physics.jl.
  const bat = [[0,.93],[.6,.93],[1.1,.48],[12,.48],[17,.62],[25,1.22],[28,1.30],[34,1.30]];
  // Feet from the back tip. Fixed defense and panels from postcontact.toml and postcontact.jl.
  const fielders = [["P",0,55],["C",0,-6],["1B",69,78],["2B",48,126],["SS",-48,126],
    ["3B",-69,78],["LF",-152,245],["CF",0,312],["RF",152,245]];
  const pole = 330/Math.SQRT2, base = 90/Math.SQRT2;
  const right = [[30,-60],[72,-22],[235,180],[pole,pole],[375*Math.sin(Math.PI/8),375*Math.cos(Math.PI/8)],[0,400]];
  const fence = right.concat(right.slice(0,-1).reverse().map(([x,y])=>[-x,y]));
  const bases = [[base,base],[0,2*base],[-base,base]];
  const mix = (a,b,t) => a+(b-a)*t;
  const along = (a,b,t) => a.map((v,i)=>mix(v,b[i],t));

  function sample(rows,t) {
    if (t<=rows[0][0]) return rows[0];
    if (t>=rows.at(-1)[0]) return rows.at(-1);
    let lo=0, hi=rows.length-1;
    while (hi-lo>1) {
      const m=(lo+hi)>>1;
      if (rows[m][0]<=t) lo=m; else hi=m;
    }
    return along(rows[lo],rows[hi],(t-rows[lo][0])/(rows[hi][0]-rows[lo][0]));
  }

  function paint(c,w,h) {
    c.lineJoin=c.lineCap="round";
    function gradient(y0,y1,...colors) {
      const g=c.createLinearGradient(0,y0,0,y1);
      colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
      return g;
    }
    function rect(x,y,width,height,color) {
      c.fillStyle=color;c.fillRect(x,y,width,height);
    }
    function finish(fill,stroke,width) {
      if (fill) { c.fillStyle=fill;c.fill(); }
      if (stroke) { c.strokeStyle=stroke;c.lineWidth=width;c.stroke(); }
    }
    function path(points,fill,stroke,width=1,closed=!!fill) {
      c.beginPath();
      for (const [x,y] of points) c.lineTo(x,y);
      if (closed) c.closePath();
      finish(fill,stroke,width);
    }
    function oval([x,y],rx,ry,fill,stroke,width=1) {
      c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);finish(fill,stroke,width);
    }
    return {c,w,h,gradient,rect,path,oval};
  }

  // Texture is anchored to the scene and stays still through replay and seeks.
  function grain({w,h,rect},top=0) {
    let v=173;
    const noise=()=>((v=Math.imul(1664525,v)+1013904223>>>0)/4294967296);
    for (let i=0;i<w*(h-top)/34;i++) {
      rect(noise()*w,top+noise()*(h-top),.35+noise()*1.35,.4+noise(),
        i&1?"#fff1c61b":"#0a16201b");
    }
  }

  function stands(d,edge) {
    const {w,c,rect,gradient,path}=d;
    rect(0,0,w,edge,gradient(0,edge,"#081729","#1e4258","#568386"));
    const row=edge*.57;
    for (const fx of [.19,.81]) {
      const x=w*fx, y=edge*.24, unit=Math.min(w/160,edge/22);
      const glow=c.createRadialGradient(x,y,1,x,y,edge*.74);
      glow.addColorStop(0,"#ffebbdab");glow.addColorStop(.27,"#add8df36");glow.addColorStop(1,"#a2cfd900");
      rect(x-edge,y-edge,2*edge,2*edge,glow);
      rect(x-2,y,4,row,"#203844");
      rect(x-4.6*unit,y-1.6*unit,9.2*unit,3.2*unit,"#40565a");
      c.save();c.shadowColor="#fffacd";c.shadowBlur=5;
      for(let i=-4;i<=4;i++) for(const j of [-1,0,1])
        rect(x+(i-.36)*unit,y+(j-.33)*unit,.72*unit,.68*unit,"#fff8dc");
      c.restore();
    }
    rect(0,row-3,w,edge-row+3,gradient(row,edge,"#122837","#091f2c"));
    rect(0,row-4,w,1.5,"#719292");
    const crowd=["#57747a","#265059","#314e65","#a98c6f","#193646","#7d9691"];
    for(let j=0;j<6;j++) {
      const y=mix(row,edge*.822,j/6);
      for(let i=0;i<w/3;i++) if(i%28>2)
        rect(i*3+(j%2),y,1.6,1.8,crowd[(i*7+j*5+i*j)%crowd.length]);
    }
    rect(0,edge*.82,w,edge*.18+1,gradient(edge*.82,edge,"#104741","#0a3033"));
    for(let i=0;i<w;i+=19) rect(i,edge*.82,1,edge*.18,"#05192561");
    rect(0,edge*.82,w,1.6,"#dfb770");
    path([[w*.395,edge],[w*.412,row-7],[w*.588,row-7],[w*.605,edge]],"#082b31","#345454");
    rect(w*.412,row-7,w*.176,2,"#356364");
  }

  // Perspective from behind the catcher. The horizontal origin is midplate.
  function plateView(w,h,hand) {
    const s=Math.min(w/110,h/78), eye=48, horizon=h*.84-s*eye;
    const project=(x,y,z=0)=>{
      const k=s*126/Math.max(12,126+y);
      return [w*.5+k*(x+(hand==="R"?5:-5)),horizon+k*(eye-z),k];
    };
    return {project,horizon};
  }

  function diamond(d,view) {
    const {h,w,rect,gradient,oval,path}=d, {project:p,horizon}=view;
    const edge=horizon+h*.012;
    stands(d,edge);
    rect(0,edge,w,h-edge,gradient(edge,h*.48,"#296e57","#28684a","#20533b"));
    for(let i=-16;i<16;i+=2)
      path([p(i*95,4800),p((i+1)*95,4800),p((i+1)*95,0),p(i*95,0)],"#b2d88212");
    const mound=p(0,710), r=mound[2]*105;
    oval(mound,r,r*.074,"#1539287a");
    oval([mound[0],mound[1]-r*.03],r,r*.082,gradient(mound[1]-r*.12,mound[1]+2,"#dd9867","#924f38"));
    path([p(-12,717.5,8),p(12,717.5,8)],null,ivory,2.2);
    for(const side of [-1,1]) {
      path([p(0,-8.5),p(side*base*12,base*12-8.5)],null,"#a26043",10);
      path([p(0,-8.5),p(side*pole*12,pole*12-8.5)],null,"#fff0cbac",1.6);
    }
    const dirt=[p(-156,-70)];
    for(let i=0;i<=60;i++) {
      const a=i*Math.PI/60;
      dirt.push(p(-156*Math.cos(a),156*Math.sin(a)-8.5));
    }
    dirt.push(p(156,-70));
    path(dirt,gradient(h*.46,h,"#b36e49","#a35f43","#653829"));
    for(const side of [-1,1]) {
      for(let i=0;i<8;i++) oval(p(side*(31+i%3*4),-20+i*6),w*.07,h*.024,"#54291e17");
      path([[14.5,-36],[14.5,36],[62.5,36],[62.5,-36]].map(([x,y])=>p(side*x,y)),
        null,"#f7e6c9b3",2.1,true);
      path([p(side*62,53.5),p(side*144,135.5)],null,"#ffeac8cc",2.4);
    }
    grain(d,edge);
  }

  function zone(d,p,height) {
    const {path}=d, low=.27*height, high=.535*height;
    const at=z=>plate.map(([x,y])=>p(x,y,z));
    path(at(0),"#fff5d8","#562f27",2.6);
    path(at(.34),"#fff9e6","#f7e2c6");
    const l=at(low), u=at(high);
    for(let i=0;i<5;i++) {
      const j=(i+1)%5;
      path([l[i],u[i],u[j],l[j]],i===0?"#b0f8ee11":"#6ee4d20b","#b6efe487",.85);
    }
    path(l,"#d8fff812","#e2fff4bd",1.15);
    path(u,"#d8fff812","#e2fff4bd",1.15);
    for(const t of [1/3,2/3]) {
      path([along(l[0],u[0],t),along(l[1],u[1],t)],null,"#e4fff471",.8);
      path([along(l[0],l[1],t),along(u[0],u[1],t)],null,"#e4fff471",.8);
    }
  }

  function sideView(d,ball) {
    const {w,h,rect,gradient,path}=d;
    // Keep the plate and current ball together. Stop zooming at the hitting area.
    const s=Math.min(w/133,h/87,w*.61/Math.max(1,ball[2]),w*.29/Math.max(1,-ball[2]),
      h*.74/Math.max(1,.993*ball[3]-.118*ball[1]));
    const p=(x,y,z=0)=>[w*.34+s*y,h*.83+s*(.118*x-.993*z),s];
    const turf=h*.83;
    rect(0,turf-5*s,w,11*s,gradient(turf-5*s,turf+5*s,"#a16344","#b2714c","#7c4634"));
    for (const x of [-1,1]) path([p(x*14.5,-36),p(x*14.5,36)],null,"#ffefd1b5",1.5);
    path([p(-12,717.5,8),p(12,717.5,8)],null,ivory,2);
    return p;
  }

  function parkView(w,h,post) {
    // Orthographic stadium view. Allow room for the measured landing beyond a fence.
    let xMax=252, hi=343, lo=-61;
    for(const [,x,y,z] of post) {
      const depth=.82*(y+8.5)/12;
      xMax=Math.max(xMax,Math.abs(x/12)+12);
      hi=Math.max(hi,depth+.572*z/12+12);lo=Math.min(lo,depth-12);
    }
    const k=Math.min((w-34)/(2*xMax),(h-34)/(hi-lo));
    const feet=(x,y,z=0)=>[w/2+k*x,h/2+k*((hi+lo)/2-.82*y-.572*z),k/12];
    return {feet,k,project:(x,y,z=0)=>feet(x/12,(y+8.5)/12,z/12)};
  }

  function stadium(d,{feet:f,k}) {
    const {w,h,c,path,oval,gradient,rect}=d;
    rect(0,0,w,h,gradient(0,h,"#071827","#132d36","#071921"));
    const outline=fence.map(([x,y])=>f(x,y));
    for(let i=15;i>=1;i--) {
      path(outline,null,i%5===0?"#0a1b27":i%2?"#203d48":"#183540",i*9,true);
    }
    path(outline,gradient(0,h,"#205e4a","#2a7955","#1c5e44"),"#071d25",10,true);
    c.save();c.clip();
    const stripe=29;
    for(let i=-18;i<18;i+=2) {
      const x=i*stripe;
      path([f(x,-60),f(x+stripe,-60),f(x+stripe-150,410),f(x-150,410)],"#9ed57315");
      path([f(x,-60),f(x+stripe,-60),f(x+stripe+150,410),f(x+150,410)],"#092e2c12");
    }
    path(outline,null,"#ab6c47",k*26,true);
    path(outline,null,"#573623",k*4,true);
    const clay="#bf7950", green="#3c8259";
    const arc=[f(0,0)];
    for(let n=0;n<=60;n++) {
      const a=(n/60-.5)*Math.PI/2;
      const r=60*Math.cos(a)+Math.sqrt(95**2-(60*Math.sin(a))**2);
      arc.push(f(r*Math.sin(a),r*Math.cos(a)));
    }
    path(arc,clay);
    path([f(0,0),...bases.map(([x,y])=>f(x,y))],green,clay,k*16,true);
    oval(f(0,0),13*k,10.66*k,clay);
    oval(f(0,60.5),9*k,7.38*k,clay);
    for(const side of [-1,1]) path([f(0,0),f(side*pole,pole)],null,"#fff7d7df",1.3);
    path([f(0,0),...bases.map(([x,y])=>f(x,y))],null,"#ffe3bfa0",1,true);
    grain(d);
    c.restore();
    path(outline,null,"#83ada0",1.5,true);
    path(outline.slice(3,8),null,"#f8cb6f",2.2);
    for(const side of [-1,1]) path([f(side*pole,pole),f(side*pole,pole,31)],null,"#ffd551",2);
    c.textAlign="center";c.fillStyle="#c5deda";c.font="600 10px system-ui";
    const center=f(0,400);
    c.fillText("400",center[0],center[1]-9);
    for(const [id,x,y] of fielders) {
      const q=f(x,y);
      oval(q,12*k,12*.82*k,"#89dccd13","#b4eddb50");
      oval(q,3.4,3.4,"#122d40","#f9ffed",1.4);
      c.textAlign=x<0?"right":"left";c.fillStyle="#f1ffed";
      c.font="650 "+(w<460?9:11)+"px system-ui";
      c.shadowColor="#002222";c.shadowBlur=3;
      c.fillText(id,q[0]+(x<0?-8:8),q[1]+3);
      c.shadowBlur=0;
    }
  }

  function runners(d,view,pitch,t) {
    const {feet:f,k}=view;
    for(const [i,[x,y]] of bases.entries()) {
      const full=pitch.bases&(1<<i), [u,v]=f(x,y), r=full?6:4;
      d.path([[u-r,v],[u,v-r],[u+r,v],[u,v+r]],full?gold:ivory,"#372a21",1.1);
    }
    const [x,y]=f(0,0);
    d.path([[x-3,y-3],[x+3,y-3],[x+3,y],[x,y+3],[x-3,y]],ivory);
    if(pitch.terminal?.kind==="catch" && pitch.post.length && t>=pitch.post.at(-1)[0]) {
      const player=fielders.find(([id])=>id===pitch.terminal.id);
      if(player) d.oval(f(player[1],player[2]),12*k,12*.82*k,"#ffcf7244",gold,1.6);
    }
  }

  function lumber(d,p,row) {
    const {c,path,oval}=d;
    const knob=row.slice(4,7), tip=row.slice(7,10);
    const pos=n=>p(...along(knob,tip,n/34));
    const a=pos(0),b=pos(34), angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
    const nx=-Math.sin(angle),ny=Math.cos(angle);
    const rim=(s,r)=>{
      const [x,y,k]=pos(s);
      return [x+nx*k*r,y+ny*k*r];
    };
    const paint=c.createLinearGradient(...rim(28,-1.3),...rim(28,1.3));
    for(const [t,color] of [[0,"#955329"],[.23,"#ffdc91"],[.4,"#fff0bb"],[.75,"#df9651"],[1,"#75421f"]])
      paint.addColorStop(t,color);
    path([...bat.map(([s,r])=>rim(s,r)),...bat.map(([s,r])=>rim(s,-r)).reverse()],paint,"#48281b",1.2);
    const band=(s,e,r,color)=>path([rim(s,-r),rim(e,-r),rim(e,r),rim(s,r)],color);
    band(1.1,11.9,.47,"#203642");
    for(let i=2;i<12;i++) band(i,i+.14,.48,"#718183");
    band(16.8,17.6,.61,"#492519");band(18,18.3,.67,"#754022");
    const foreshortening=Math.min(1,Math.hypot(a[0]-b[0],a[1]-b[1])/(17*(a[2]+b[2])));
    const barrel=b[2]>=a[2];
    const end=barrel?b:a,r=end[2]*(barrel?1.3:.93);
    c.save();c.translate(end[0],end[1]);c.rotate(angle);
    oval([0,0],Math.max(.5,r*Math.sqrt(1-foreshortening**2)),r,"#ce8547","#67411e",1);
    c.restore();
  }

  function baseball(d,q,r,color) {
    const {c,oval}=d;
    c.save();c.translate(q[0],q[1]);c.scale(r,r);
    const fill=c.createRadialGradient(-.32,-.38,.08,0,0,1);
    fill.addColorStop(0,"#ffffff");fill.addColorStop(.6,"#fff6de");fill.addColorStop(1,"#c2baa3");
    oval([0,0],1.13,1.13,color+"40","#062330ab",.18);
    oval([0,0],1,1,fill);
    if(r>5) {
      c.rotate(-.56);
      for(const sign of [-1,1]) {
        c.beginPath();c.moveTo(sign*.71,-.66);c.quadraticCurveTo(sign*.05,0,sign*.71,.66);
        c.strokeStyle="#b64836";c.lineWidth=.105;c.stroke();
      }
    }
    c.restore();
  }

  function trail(d,p,rows,t,color,shadow=false) {
    const pts=[];
    for(const r of rows) {
      if(r[0]>=t) break;
      pts.push(p(r[1],r[2],shadow?0:r[3]));
    }
    const r=sample(rows,t);
    pts.push(p(r[1],r[2],shadow?0:r[3]));
    if(pts.length<2) return;
    if(shadow) {
      d.c.setLineDash([3,4]);d.path(pts,null,"#03201f9e",1.5);d.c.setLineDash([]);
    } else {
      d.path(pts,null,"#031d2b77",4.2);d.path(pts,null,color,2.2);
    }
  }

  window.drawGen06 = function(canvas,pitch,timeMs,camera) {
    const {width:w,height:h}=canvas.getBoundingClientRect();
    if(w<2||h<2||!pitch?.frames?.length) return;
    const ratio=window.devicePixelRatio||1, pw=Math.round(w*ratio), ph=Math.round(h*ratio);
    if(canvas.width!==pw) canvas.width=pw;
    if(canvas.height!==ph) canvas.height=ph;
    const park=camera==="park", side=camera==="side", post=pitch.post||[];
    const frame=sample(pitch.frames,timeMs), hit=post.length>0 && timeMs>=post[0][0];
    const ball=hit?sample(post,timeMs):frame;
    const key=[camera,w,h,ratio,park||side?"":pitch.hand].join("/");
    let bg=cache.get(canvas);
    if(!bg || bg.key!==key || (park && bg.pitch!==pitch)) {
      const image=document.createElement("canvas");
      image.width=pw;image.height=ph;
      const c=image.getContext("2d");c.scale(pw/w,ph/h);
      const d=paint(c,w,h);
      const view=park?parkView(w,h,post):plateView(w,h,pitch.hand);
      if(park) stadium(d,view);
      else if(side) {
        stands(d,h*.46);
        d.rect(0,h*.46,w,h*.54,d.gradient(h*.46,h,"#1c5145","#387856","#1a453b"));
        grain(d,h*.46);
      } else diamond(d,view);
      const vignette=c.createRadialGradient(w/2,h/2,h*.18,w/2,h/2,Math.hypot(w,h)/2);
      vignette.addColorStop(0,"#071a2400");vignette.addColorStop(1,"#0313227a");
      d.rect(0,0,w,h,vignette);
      bg={key,image,view,pitch};cache.set(canvas,bg);
    }
    const c=canvas.getContext("2d");
    c.save();c.setTransform(pw/w,0,0,ph/h,0,0);
    const d=paint(c,w,h);
    c.drawImage(bg.image,0,0,w,h);
    const p=side?sideView(d,ball):bg.view.project;
    if(park) runners(d,bg.view,pitch,timeMs);
    else zone(d,p,pitch.height);
    const q=p(ball[1],ball[2],ball[3]), ground=p(ball[1],ball[2],0);
    const r=park?4.5:Math.max(3.7,q[2]*1.45);
    if(park && hit) {
      trail(d,p,post,timeMs,gold,true);
      d.path([ground,q],null,"#fff9d69e",1.2);
    }
    d.oval(ground,r*1.16,r*(park ? .74 : .36),"#09252b78");
    trail(d,p,pitch.frames,timeMs,ice);
    if(frame.length===10&&!park) {
      c.save();c.globalAlpha=hit?Math.max(.23,1-(timeMs-post[0][0])/160):1;
      lumber(d,p,frame);c.restore();
    }
    if(hit) {
      const start=post[0], touch=p(start[1],start[2],start[3]);
      trail(d,p,post,timeMs,gold);
      const size=park?6:Math.max(8,2.3*touch[2]);
      d.oval(touch,size,size,"#ffc96719",gold,1.6);
    }
    if(park||side||ball[2]>-114) baseball(d,q,r,hit?gold:ice);
    c.restore();
  };
})();
