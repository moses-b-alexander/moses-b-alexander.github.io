// Seeded exhibition game. The decisions, contact quality and scoring rules are
// synthetic scenarios for replay, independent of the training and cue models.
(() => {
  "use strict";
  const lab = globalThis.FlightLab;
  const P = lab.physics;
  const fit = (value, lo, hi, step) =>
    Math.min(hi, Math.max(lo, Math.round(value * step) / step));
  const hits = ["", "Single", "Double", "Triple", "Home run"];

  // Retrospective detail for the browser game's existing fair outs only.
  // The elevation of the normal at first touch is a proxy. The simulation
  // does not compute a rebound, a launch angle or a fielder's play.
  function estimateOut(call, touch){
    if(call!=="In play, out"||!touch?.hit||!touch.ball||!touch.surface)return null;
    const [x,y,z]=touch.ball.map((v,i)=>v-touch.surface[i]);
    if(!(Math.hypot(x,y,z)>0))return null;
    const elevation=Math.atan2(z,Math.hypot(x,y))*180/Math.PI;
    return elevation<10?"Groundout":elevation<25?"Lineout":elevation<50?"Flyout":"Popout";
  }

  // Index by batting side. These synthetic profiles use FF/SL shares (the
  // remainder is CH), a speed offset in mph and a multiplier on target error.
  const pitchers = {
    top: [
      {id:"home-1", name:"Home starter",  ff:.54, slider:.30, speed: .7, rubberX:-5, extension:78, command:1},
      {id:"home-2", name:"Home relief 1", ff:.38, slider:.46, speed: .1, rubberX:-2, extension:75, command:.94},
      {id:"home-3", name:"Home relief 2", ff:.63, slider:.27, speed:1.5, rubberX:-7, extension:81, command:1.06}
    ],
    bottom: [
      {id:"away-1", name:"Away starter",  ff:.44, slider:.25, speed:-.6, rubberX:4, extension:72, command:1},
      {id:"away-2", name:"Away relief 1", ff:.41, slider:.18, speed:-.9, rubberX:1, extension:74, command:.90},
      {id:"away-3", name:"Away relief 2", ff:.56, slider:.34, speed:1.2, rubberX:6, extension:77, command:1.03}
    ]
  };
  const hitterId = (half, slot) => (half==="top" ? "away" : "home")+"-hitter-"+slot;

  function withProfiles(seed=271828, variable=true, {volumeZone=false, bullpen=false}={}) {
    if (!Number.isSafeInteger(seed)) throw new RangeError("Expected an integer game seed.");
    const strike = volumeZone ? P.isVolumeStrike : P.isStrike;
    let state = seed >>> 0;
    function random() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), state | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const normal = () => Math.sqrt(-2*Math.log(1-random())) * Math.cos(2*Math.PI*random());
    const roster = () => Array.from({length:9}, (_, i) => ({
      hand: random() < .38 ? "L" : "R",
      height: fit(72 + 3*normal(), 65, 80, 1),
      plateGap: fit(30 + 2*normal(), 24, 36, 2),
      boxDepth: fit(4*normal(), -9, 9, 2),
      depth: fit(12 + 2*normal(), 7, 17, 2),
      batSpeed: fit((i>=1 && i<=4 ? 76 : 71) + 2*normal(), 65, 82, 1),
      angle: fit(12 + 4*normal(), 5, 22, 1)
    }));
    const players = {top:roster(), bottom:roster()};
    // Snapshot the scripted rosters before delivery variation and two-strike
    // adjustments. Keep these profiles outside the original pitch records.
    const arms = {}, hitters = {};
    for (const half of ["top", "bottom"]) {
      for (const arm of bullpen ? pitchers[half] : [pitchers[half][0]]) {
        arms[arm.id] = Object.freeze({...arm});
      }
      players[half].forEach((player,i) => {
        hitters[hitterId(half,i+1)] = Object.freeze({...player});
      });
    }
    const next = {top:0, bottom:0};
    const pitches = [];
    let pa=1, inning=1, half="top";
    let s = {away:0, home:0, balls:0, strikes:0, outs:0, bases:0};

    function delivery(batter, arm) {
      const ahead = s.strikes > s.balls;
      const choice = random() + (ahead ? .07 : s.balls > s.strikes ? -.08 : 0);
      const family = choice < arm.ff ? "FF" : choice < arm.ff + arm.slider ? "SL" : "CH";
      const band = P.speedBounds[family];
      const mph = P.presets[family].mph + arm.speed + 1.35*normal();
      // A target near a corner, with extra chase pitches when ahead.
      const side = random() < (family==="SL" ? .78 : family==="CH" ? .26 : .5) ? 1 : -1;
      const high = random() < (family==="FF" ? .73 : .18) ? 1 : -1;
      const edge = ahead && random() < .44 ? 11 : s.balls===3 ? 7 : 7.5;
      const plateX = edge * side + 4.1*arm.command*normal();
      const plateZ = .4025*batter.height + edge * high + 4.7*arm.command*normal();
      // Split a uniform 32-bit draw into two independent 16-bit quantiles.
      // The symmetric triangular approximation has mean 0, SD 1 and bounded
      // tails. This avoids quantizing all the game's breaks to the 3×3 grid.
      const bits=random()*4294967296;
      function deviation(word) {
        const u=(word+.5)/65536;
        return Math.sqrt(6)*(u<.5?Math.sqrt(2*u)-1:1-Math.sqrt(2*(1-u)));
      }
      const shape=variable?[deviation(bits>>>16),deviation(bits&65535)]:0;
      return {...P.defaults, ...batter, family, shape,
        mph:fit(mph, band.min, band.max, 10),
        plateX:fit(plateX, -18, 18, 4), plateZ:fit(plateZ, 12, 48, 4),
        rubberX:arm.rubberX, extension:fit(arm.extension + 2*normal(), 54, 96, 10)};
    }

    function play(params) {
      const flight = P.pitch(params);
      const zone = P.zoneFor(params.height);
      // A noisy location judgment governs both the decision and the swing.
      // This shortcut uses the simulated truth plus error, not a learned policy.
      const dx = 2.5*normal(), dz = 2.3*normal();
      const protect = s.strikes===2;
      const fringe = protect ? 2.3 : .6;
      const nearby = Math.abs(params.plateX+dx) < zone.halfWidth+fringe &&
        params.plateZ+dz > zone.bottom-fringe && params.plateZ+dz < zone.top+fringe;
      const swung = random() < (nearby ? protect ? .94 : .74 : protect ? .22 : .10);
      if (protect) {
        params.batSpeed -= 4;
        params.angle = Math.max(5,params.angle-3);
      }
      if (!swung) return {swung, contact:false, call:strike(flight,params.height) ? "Called strike" : "Ball"};
      const y = params.boxDepth + params.depth;
      const t = flight.cross(y);
      const [x,,z] = flight.at(t);
      const delay = (protect ? 9 : 12)*normal();
      const target = {cross:()=>t+delay, at:()=>[x+dx,y,z+dz]};
      Object.assign(params,P.matchSwing(target,params));
      const bat = P.swing(params);
      const touch = P.encounter(flight,bat);
      if (!touch.hit) return {swung, contact:false, call:"Swinging strike"};

      // Geometry establishes contact. A proxy for barrel quality then supplies
      // the foul, fair-out and hit probabilities. No batted-ball reconstruction.
      const speed = P.motion(bat,touch.time).speed;
      const quality = Math.min(1,speed/76)*Math.exp(-.5*((touch.offset/4.5)**2 + (delay/18)**2));
      let call;
      if (random() < .61 - .31*quality) call = "Foul";
      else if (random() > .10 + .32*quality) call = "In play, out";
      else {
        const draw = random();
        call = draw < .24*quality**2 ? "Home run" : draw < .24*quality**2+.02 ? "Triple" :
          draw < .24*quality**2+.22 ? "Double" : "Single";
      }
      return {swung, contact:true, call};
    }

    while (true) {
      const offense = half==="top" ? "away" : "home";
      const batter = next[half]+1;
      // Change arms only between innings. The last reliever handles extras.
      const arm = pitchers[half][!bullpen || inning<=5 ? 0 : inning<=7 ? 1 : 2];
      const params = delivery(players[half][batter-1], arm);
      const {swung, contact, call:result} = play(params);
      const after = {...s};
      let call=result, runs=0, ended=false;
      if (call==="Ball") {
        if (++after.balls===4) {
          ended=true;
          call="Walk";
          runs=Number(s.bases===7);
          // Force the consecutive occupied bases beginning with first.
          after.bases=(s.bases | (s.bases+1)) & 7;
        }
      } else if (call==="Foul") {
        after.strikes=Math.min(2,s.strikes+1);
      } else if (!contact) {
        if (++after.strikes===3) {
          ended=true;
          after.outs++;
          call=swung ? "Strikeout swinging" : "Strikeout looking";
        }
      } else {
        ended=true;
        if (call==="In play, out") after.outs++;
        else {
          const n = hits.indexOf(call);
          // Advance all runners one base at a time. Stop a walk-off as soon
          // as the winning run scores, except on a home run.
          let runners = s.bases << 1 | 1;
          for (let step=1; step<=n; step++) {
            runs += runners >> 3;
            after.bases=runners & 7;
            if (n<4 && inning>=9 && half==="bottom" && s.home+runs>s.away) {
              call=hits[step];
              break;
            }
            runners=after.bases << 1;
          }
        }
      }
      after[offense]+=runs;
      if (ended) {
        after.balls=after.strikes=0;
        next[half]=batter%9;
      }
      const record = {inning,half,batter,pa,...s,params,swung,contact,call,runs,ended,after};
      if (bullpen) {
        record.pitcherId = arm.id;
        record.pitcherName = arm.name;
      }
      pitches.push(record);
      if (ended) pa++;
      s=after;
      if (inning>=9 && half==="bottom" && s.home>s.away) break;
      if (s.outs===3) {
        if (inning>=9 && (s.home>s.away || (half==="bottom" && s.away>s.home))) break;
        if (half==="bottom") inning++;
        half=half==="top" ? "bottom" : "top";
        // Both lineups continue in order. Extras also begin with empty bases.
        s={...s, outs:0, bases:0};
      }
    }
    const game = {seed,pitches,final:{away:s.away,home:s.home},innings:inning};
    return Object.freeze({game,pitchers:Object.freeze(arms),hitters:Object.freeze(hitters)});
  }
  function generate(...args) {
    return withProfiles(...args).game;
  }
  lab.game = Object.freeze({generate,withProfiles,hitterId,estimateOut});
})();
