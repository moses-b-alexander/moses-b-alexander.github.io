// Presentation only. A marker does not add a delivery to a simulated repertoire.
(() => {
  "use strict";
  const lab=globalThis.FlightLab ||= {};
  // Silhouettes are shared by the field, comparison plots and text keys.
  // Polygon coordinates are multiples of the reference circle's radius.
  const up=[[0,-1.35],[1.25,1],[-1.25,1]];
  const plus=[[-.45,-1.25],[.45,-1.25],[.45,-.45],[1.25,-.45],[1.25,.45],[.45,.45],
    [.45,1.25],[-.45,1.25],[-.45,.45],[-1.25,.45],[-1.25,-.45],[-.45,-.45]];
  const star=[[0,-1.45],[.4,-.52],[1.4,-.44],[.64,.23],[.86,1.2],
    [0,.67],[-.86,1.2],[-.64,.23],[-1.4,-.44],[-.4,-.52]];
  // The default order also breaks usage ties, independent of pitch sequence.
  const names=Object.freeze({
    FF:"Four-seam", SL:"Slider", CH:"Changeup", SI:"Two-seam / sinker", CU:"Curveball",
    FS:"Splitter", ST:"Sweeper", FC:"Cutter", FO:"Forkball"
  });
  // Each rank gets light and dark colors and one silhouette. A pitcher with
  // six pitches or fewer never needs a star, plus or cross.
  const ranks=[
    ["#ac5100","#ffba59","circle"],
    ["#7138a7","#c9aeff","square"],
    ["#007765","#46dfbc",[[0,-1.3],[1.3,0],[0,1.3],[-1.3,0]]],
    ["#0759a3","#6bbcff",up],
    ["#b1363f","#ff9281",up.map(([x,y])=>[x,-y])],
    ["#656604","#e6e868",[[-1.45,-.52],[1.45,-.52],[1.45,.52],[-1.45,.52]]],
    ["#465371","#dae3f4",star],
    ["#a63070","#ff94d1",plus],
    ["#3b6935","#a0e47a",plus.map(([x,y])=>[(x-y)*.68,(x+y)*.68])]
  ];
  function byUsage(counts){
    for(const [family,n] of Object.entries(counts)){
      if(!Object.hasOwn(names,family))throw new RangeError("Unknown pitch style: "+family);
      if(!Number.isFinite(n)||n<0)throw new RangeError("Invalid pitch usage for "+family);
    }
    const order=Object.keys(names).filter(key=>Object.hasOwn(counts,key));
    return palette(order.sort((a,b)=>counts[b]-counts[a]));
  }
  function palette(order){
    Object.freeze(order);
    const column=i=>Object.freeze(Object.fromEntries(order.map((key,rank)=>[key,ranks[rank][i]])));
    const lightColors=column(0), colors=column(1), shapes=column(2);
    function shape(family) {
      if(!Object.hasOwn(shapes,family))throw new RangeError("Unknown pitch style: "+family);
      return shapes[family];
    }
    function series(family) {
      return "light-dark("+lightColors[family]+","+colors[family]+")";
    }
    function symbol(family,x,y,r) {
      const s=shape(family);
      if(s==="circle")return `<circle cx="${x}" cy="${y}" r="${r}"/>`;
      if(s==="square")return `<rect x="${x-r}" y="${y-r}" width="${2*r}" height="${2*r}"/>`;
      const points=s.map(([u,v])=>[x+r*u,y+r*v]);
      return `<path d="M${points.join("L")}Z"/>`;
    }
    // The adjacent pitch name or code supplies the accessible label.
    function mark(family) {
      return `<svg class="arm ${family}" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor" style="--series:${series(family)}">${symbol(family,8,8,5)}</svg>`;
    }
    function drawMarker(ctx,family,x,y,r) {
      const s=shape(family);
      if(s==="circle")return ctx.arc(x,y,r,0,2*Math.PI);
      if(s==="square")return ctx.rect(x-r,y-r,2*r,2*r);
      ctx.moveTo(x+r*s[0][0],y+r*s[0][1]);
      for(let i=1;i<s.length;i++)ctx.lineTo(x+r*s[i][0],y+r*s[i][1]);
      ctx.closePath();
    }
    return Object.freeze({names,order,colors,lightColors,series,symbol,mark,drawMarker,byUsage});
  }
  lab.pitches=palette(Object.keys(names));
})();
