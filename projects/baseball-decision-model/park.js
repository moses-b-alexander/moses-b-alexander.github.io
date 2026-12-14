// Original, schematic stadium panorama. Bearings match the field axes.
// The distant stands use their own angular scale, never the contact scale.
(() => {
  "use strict";
  const lab = globalThis.FlightLab ||= {};
  const wrap = deg => ((deg+180)%360+360)%360-180;
  const bearing = (azimuth,yaw) => wrap(azimuth+yaw);
  const sights = {first:-45,third:45,back:180};
  const clamp = x => Math.min(1,Math.max(0,x));
  function draw(ctx,camera) {
    const {c,w,h,line,fill,text,circle}=ctx;
    const {yaw,tilt}=camera;
    const alpha=clamp((65-tilt)/26);
    if (!alpha) return;
    const scale=w/126, x=deg=>w*.5+scale*bearing(deg,yaw);
    const horizon = Math.round(Math.min(220,h*.30+18-tilt*.72));
    const wall = horizon-16;
    const compact=w<550;
    // Draw a cylindrical strip, with repeated seats and lights at fixed
    // azimuths so a change in camera heading reveals different sections.
    function rect(a,b,width,height,color) {
      c.fillStyle=color;c.fillRect(a,b,width,height);
    }
    function gradient(start,end,pairs){
      const g=c.createLinearGradient(0,start,0,end);
      for(const [f,tint] of pairs)g.addColorStop(f,tint);
      return g;
    }
    c.save();
    c.globalAlpha=alpha;
    rect(0,0,w,horizon,gradient(0,horizon,[[0,"#102a3a"],[.72,"#53787d"],[1,"#81a29b"]]));
    for(let a=-180;a<180;a+=3) {
      const left=x(a);
      if(left < -4*scale||left>w)continue;
      const top=wall-49-8*Math.sin(a*1.7)-12*Math.cos(a*.67);
      rect(left,top,3*scale+1,wall-top,"#1d414a");
      for(let i=0;i<2;i++)rect(left+scale*.5,top+4+i*4,scale*.7,1,"#ced19252");
    }
    for(const a of [-146,-108,-69,-29,29,69,108,146]){
      const pos=x(a), y=wall-85;
      if(pos< -25||pos>w+25)continue;
      line([[pos,y],[pos,wall]],"#244152",3);
      rect(pos-14,y-5,28,11,"#426064");
      c.save(); c.shadowColor="#f7f2c3";c.shadowBlur=7;
      for(let i=0;i<6;i++)for(let j=0;j<2;j++)rect(pos-12+i*4.3,y-3+j*4,2.8,2.6,"#fff9d8");
      c.restore();
    }
    // Grandstand rows, seating sections, rail and padded wall.
    const band=gradient(wall-51,wall,[[0,"#315459"],[.3,"#122e3b"],[1,"#193942"]]);
    rect(0,wall-49,w,49,band);
    rect(0,wall-50,w,2,"#73968e");
    const seats=["#72928a","#516e73","#6f8585","#ac9f7a","#39565b"];
    for(let row=0;row<7;row++) {
      const y=wall-45+row*5;
      rect(0,y+2,w,1,"#091d2c7a");
      for(let i=0;i<720;i++){
        const at=x(i/2);
        if (at< -5||at>w||i%36<2)continue;
        rect(at,y,Math.max(1,scale*.33),1.6,seats[(i*17+row*7+i*row)%seats.length]);
      }
    }
    for(let a=-180;a<180;a+=18){
      const u=x(a);
      line([[u,wall-47],[u,wall-10]],"#9bb1a347",2);
    }
    rect(0,wall-11,w,27,gradient(wall-11,horizon,[[0,"#15443f"],[1,"#0d3536"]]));
    rect(0,wall-11,w,1.7,"#bca960");
    for(let a=-180;a<180;a+=5)rect(x(a),wall-9,1,25,"#061d2766");
    const fade=gradient(horizon,horizon+74,[[0,"#32705a"],[.45,"#245e50aa"],[1,"#18414300"]]);
    rect(0,horizon,w,74,fade);
    rect(0,horizon-2,w,2,"#bc8d62ab");

    // At the plate's inch scale the mound is far outside the close-up.
    // Keep it on the center-field bearing in the compressed panorama.
    // The Mound and Full flight cameras draw their own measured geometry.
    if(camera.view==="3d"){
      const center=x(0), radius=Math.max(23,scale*8.5);
      if(center+radius>0&&center-radius<w){
        const depth=radius*(.12+tilt*.0035);
        const y=horizon+10+depth;
        const oval=(dx,dy,rx,ry,paint)=>{
          c.beginPath();
          c.ellipse(center+dx,y+dy,rx,ry,0,0,Math.PI*2);
          c.fillStyle=paint;c.fill();
        };
        oval(0,2,radius+2,depth+1,"#051e2099");
        oval(0,0,radius,depth,gradient(y-depth,y+depth,[
          [0,"#97603d"],[.32,"#cc9060"],[.64,"#ac7146"],[1,"#71452f"]
        ]));
        oval(0,-depth*.28,.64*radius,.66*depth,"#e7ad755e");
        oval(0,depth*.2,.21*radius,.36*depth,"#74462d6b");
        // The front of the rubber faces the plate. Its angle tracks yaw.
        const a=yaw*Math.PI/180, half=Math.max(4,radius*.14);
        const dx=half*Math.cos(a),dy=half*Math.sin(a)*depth/radius;
        const rubber=y-depth*.36;
        line([[center-dx,rubber-dy+1.5],[center+dx,rubber+dy+1.5]],"#623b2c",3.5);
        line([[center-dx,rubber-dy],[center+dx,rubber+dy]],"#fff9e9",3);
      }
    }

    // A net and a stopped clock sit behind the catcher. No countdown runs
    // after release. The second clock is mounted on the center-field wall.
    for(const a of [0,180]){
      const u=x(a), behind=a===180;
      const width=scale*(behind?86:27);
      if(u+width/2<0||u-width/2>w)continue;
      if(behind){
        c.save();c.beginPath();c.rect(u-width/2,0,width,horizon);c.clip();
        rect(u-width/2,0,width,horizon,"#0a232c48");
        for(let j=-width/2-horizon;j<width/2+horizon;j+=12){
          for(const s of [-1,1])line([[u+j,0],[u+j+s*horizon,horizon]],"#0c242b8c",.75);
        }
        for(let j=-2;j<=2;j++){
          const v=u+j*width/4;
          line([[v,0],[v,horizon]],"#102b35",3);
        }
        rect(u-width/2,horizon-24,width,24,"#163137");
        rect(u-width/2,horizon-24,width,1.5,"#75938a");
        c.font="600 11px "+ctx.fontFamily;
        text("BACKSTOP",[u,horizon-12],"#bfd0c4");
        c.restore();
      } else {
        rect(u-width/2,wall-46,width,60,"#102f31");
        rect(u-width/2,wall-46,width,2,"#558078");
        text("400",[u,horizon-10],"#c4d5bf");
      }
      const clockX=u+(behind?0:Math.min(58,width*.29));
      const y=wall-31;
      rect(clockX-20,y-18,40,37,"#4c6660");
      rect(clockX-19,y-17,38,35,"#081b22");
      c.font="bold 9px "+ctx.fontFamily;
      text("PITCH",[clockX,y-9],"#bbd0ca");
      c.font='bold 18px Consolas,monospace';
      text("– –",[clockX,y+6],"#ffc869");
    }
    for(const side of [-1,1]){
      // Seen from the catcher: right field and first base are positive x.
      const u=x(45*side);
      if(u< -40||u>w+40)continue;
      const height=Math.min(103,horizon-12);
      rect(u-1.7,horizon-height,3.4,height,"#f6c652");
      const wing=side*-8;
      rect(u,horizon-height+3,wing,height*.57,"#e6bb493d");
      for(let j=3;j<height*.56;j+=6)rect(u,horizon-height+j,wing,1,"#ffcf688c");
      rect(u+wing,horizon-height+3,1,height*.55,"#ffd45d");
      c.font="600 11px "+ctx.fontFamily;
      text("330",[u-side*20,horizon-11],"#d9d6ab");
      const baseY=horizon+19, bag=u-(u-w/2)*.06;
      fill([[bag-29,baseY],[bag+6,baseY-5],[bag+32,baseY+1],[bag-6,baseY+7]],"#996d4d91");
      line([[u,horizon],[bag,baseY],[bag+(bag-u)*1.65,baseY+32]],"#dbead489",1.25);
      fill([[bag-9,baseY],[bag,baseY-3.4],[bag+9,baseY],[bag,baseY+3.4]],"#f1ead4");
      const label=side===1?"1B":"3B";
      text(label,[bag+(compact?16:23)*side,baseY-1],"#e4f5e5");
    }
    c.restore();
  }
  lab.park={draw,bearing,sights};
})();
