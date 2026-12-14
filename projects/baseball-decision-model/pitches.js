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
  const styles={
    // Name, color on light backgrounds, color on dark backgrounds, marker
    FF:["Four-seam",       "#ac5100","#ffba59","circle"],
    SI:["Two-seam / sinker","#0759a3","#6bbcff",up],
    FC:["Cutter",          "#a63070","#ff94d1",plus],
    FS:["Splitter",        "#656604","#e6e868",up.map(([x,y])=>[x,-y])],
    CU:["Curveball",       "#b1363f","#ff9281",star],
    CH:["Changeup",        "#007765","#46dfbc",[[0,-1.3],[1.3,0],[0,1.3],[-1.3,0]]],
    SL:["Slider",          "#7138a7","#c9aeff","square"],
    FO:["Forkball",        "#3b6935","#a0e47a",plus.map(([x,y])=>[(x-y)*.68,(x+y)*.68])],
    ST:["Sweeper",         "#465371","#dae3f4",[[-1.45,-.52],[1.45,-.52],[1.45,.52],[-1.45,.52]]]
  };
  const column=i=>Object.freeze(Object.fromEntries(Object.entries(styles).map(([key,row])=>[key,row[i]])));
  const names=column(0), lightColors=column(1), colors=column(2);
  function shape(family) {
    if(!Object.hasOwn(styles,family))throw new RangeError("Unknown pitch style: "+family);
    return styles[family][3];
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
  lab.pitches=Object.freeze({names,colors,lightColors,series,symbol,mark,drawMarker});
})();
