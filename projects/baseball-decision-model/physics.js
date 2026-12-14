// All positions are [x, y, z] inches, x to the catcher's right, y toward the
// mound from mid-plate, z up. API times are milliseconds after release.
(() => {
  "use strict";
  const lab = globalThis.FlightLab ||= {};
  const MPH = 17.6; // in/s per mph
  const RAD = Math.PI / 180;
  const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const clamp = x => Math.max(0, Math.min(1, x));
  // The plate's back tip is 8.5 in behind our y=0 plane.
  const pitchingPlateY = 60 * 12 + 6 - 8.5;
  const release = Object.freeze([-11, 642.4, 72]);
  // Synthetic effective accelerations in in/s², including gravity in z.
  const accelerations = Object.freeze({
    FF: Object.freeze([-50, 320, -210]),
    SL: Object.freeze([117, 250, -399]),
    CH: Object.freeze([-146, 250, -310]),
  });
  // Synthetic scouting prior. Independent transverse axes use a three-point
  // distribution with exact mean 0 and variance 1. No pitch tracking inputs.
  const movementSD = 25; // in/s² per axis
  const shapeOffsets = [[0,0],[-1,0],[1,0],[0,1],[0,-1],[-1,1],[1,1],[-1,-1],[1,-1]];
  const shapes = Object.freeze(Object.fromEntries(Object.entries(accelerations).map(([family, mean]) =>
    [family, Object.freeze(shapeOffsets.map(([x,z], index) => Object.freeze({
      index, weight: (x ? 1 : 4) * (z ? 1 : 4) / 36,
      acceleration: index === 0 ? mean : Object.freeze([
        mean[0] + x * movementSD * Math.sqrt(3), mean[1], mean[2] + z * movementSD * Math.sqrt(3)
      ])
    })))])));
  function movement(family, index) {
    // Replayed game pitches may lie between the nine quadrature nodes.
    if (Array.isArray(index) && index.length===2 && Object.hasOwn(shapes,family) &&
        [...index].every(x=>Number.isFinite(x)&&Math.abs(x)<=Math.sqrt(6))) {
      const [ax,ay,az]=accelerations[family];
      return Object.freeze([ax+index[0]*movementSD,ay,az+index[1]*movementSD]);
    }
    if (!Object.hasOwn(shapes,family) || !Number.isInteger(index) || !shapes[family][index])
      throw new RangeError("Invalid pitch family or movement.");
    return shapes[family][index].acceleration;
  }
  const presets = Object.freeze({
    FF: Object.freeze({family: "FF", mph: 93.3, plateX: 5.25, plateZ: 30}),
    SL: Object.freeze({family: "SL", mph: 84, plateX: 10, plateZ: 21}),
    CH: Object.freeze({family: "CH", mph: 86, plateX: -3, plateZ: 24}),
  });
  // One synthetic repertoire, centered on a 93.3 mph four-seam. Bounds are
  // scenario assumptions on total release speed, not population estimates.
  const speedBounds = Object.freeze({
    FF: Object.freeze({min:90, max:97, sd:2}),
    SL: Object.freeze({min:80, max:88, sd:2}),
    CH: Object.freeze({min:81, max:88, sd:2}),
  });
  function checkSpeed(family, mph) {
    const band = speedBounds[family];
    if (!Object.hasOwn(speedBounds, family) || !Number.isFinite(mph) ||
        mph < band.min - 1e-8 || mph > band.max + 1e-8) {
      throw new RangeError("Release speed outside this synthetic repertoire for " + family);
    }
  }
  const defaults = Object.freeze({
    ...presets.FF, batSpeed: 72, angle: 12, timing: 0, aimX: 4, aimZ: 31, depth: 12, hand: "R",
    boxDepth:0, plateGap:30, rubberX:0, extension:75.1, height:72,
  });
  // Heights are standing heights in inches. A 72-inch player defines the
  // reference geometry. Field dimensions and equipment never scale.
  const heightBounds = Object.freeze({min:63, max:81});
  function heightScale(height) {
    if (!Number.isFinite(height) || height < heightBounds.min || height > heightBounds.max)
      throw new RangeError("Player height must be between 63 and 81 inches.");
    return height / defaults.height;
  }
  function zoneFor(height = defaults.height) {
    heightScale(height);
    return {halfWidth: 8.5, bottom: height * 0.270, top: height * 0.535};
  }
  const zone = Object.freeze(zoneFor());
  const ballRadius = 1.45;
  // From the mound-facing edge around to the catcher's point, in [x,y].
  const w = zone.halfWidth;
  const plate = Object.freeze([[w,w],[-w,w],[-w,0],[0,-w],[w,0]].map(Object.freeze));

  // Stance midpoint between two shoe centers. Box depth is positive toward
  // the mound. Gap is unsigned and is measured from the nearest plate edge.
  const box = Object.freeze({inner:14.5, outer:62.5, halfDepth:36, halfStride:16,
    minGap:12, maxGap:48, travel:16});
  function stance(params={}) {
    const {hand, boxDepth, plateGap}={...defaults,...params};
    if (!["L","R"].includes(hand) || ![boxDepth,plateGap].every(Number.isFinite) ||
        Math.abs(boxDepth)>box.travel || plateGap<box.minGap || plateGap>box.maxGap)
      throw new RangeError("Stance outside the batter's box.");
    const sign=hand==="R"?-1:1;
    return {x:sign*(zone.halfWidth+plateGap), y:boxDepth, sign,
      shiftX:sign*(plateGap-defaults.plateGap)};
  }

  const mound = Object.freeze({height:10,halfWidth:12,minExtension:54,maxExtension:96});
  function pitcherGeometry(height=defaults.height) {
    const scale=heightScale(height);
    // Only the body above the fixed ten-inch mound changes. Extension
    // already includes forward reach. Keep the original scenario limits
    // and restrict the reference envelope to attainable slider ticks.
    return {scale, releaseHeight:mound.height+(release[2]-mound.height)*scale, sideOffset:release[0]*scale,
      extension:Math.round(defaults.extension*scale*10)/10,
      minExtension:Math.ceil(mound.minExtension*Math.max(1,scale)*10-1e-9)/10,
      maxExtension:Math.floor(mound.maxExtension*Math.min(1,scale)*10+1e-9)/10};
  }
  function geometryAtRelease(z) {
    const height=defaults.height*(z-mound.height)/(release[2]-mound.height);
    return pitcherGeometry(Math.max(heightBounds.min,Math.min(heightBounds.max,height)));
  }
  function releasePoint(params={}) {
    const body=pitcherGeometry(params.pitcherHeight);
    const {rubberX=defaults.rubberX,extension=body.extension}=params;
    if (![rubberX,extension].every(Number.isFinite) || Math.abs(rubberX)>mound.halfWidth ||
        extension<body.minExtension || extension>body.maxExtension)
      throw new RangeError("Invalid rubber position or extension.");
    return [body.sideOffset+rubberX, pitchingPlateY-extension, body.releaseHeight];
  }

  function pitchFromVelocity(family, initial, origin=release, shape=0) {
    const acceleration = movement(family,shape);
    if (!Array.isArray(acceleration) || initial.length !== 3 || !initial.every(Number.isFinite) || initial[1] >= 0 ||
        !Array.isArray(origin) || origin.length!==3 || !origin.every(Number.isFinite) || origin[1]<=0) {
      throw new RangeError("Expected a pitch family and a velocity toward the catcher.");
    }
    const release = Object.freeze([...origin]);
    const velocity = Object.freeze([...initial]);
    checkSpeed(family, Math.hypot(...velocity) / MPH);
    function at(ms) {
      const t = ms / 1000;
      return [
        release[0] + t * (velocity[0] + 0.5 * acceleration[0] * t),
        release[1] + t * (velocity[1] + 0.5 * acceleration[1] * t),
        release[2] + t * (velocity[2] + 0.5 * acceleration[2] * t),
      ];
    }
    function speedAt(ms) {
      return Math.hypot(...velocity.map((v, i) => v + acceleration[i] * ms / 1000)) / MPH;
    }
    function cross(y) {
      const distance = release[1] - y;
      const v = -velocity[1];
      return 2000 * distance / (v + Math.sqrt(v*v - 2*acceleration[1]*distance));
    }
    const plateTime = cross(0);
    if (!Number.isFinite(plateTime)) throw new RangeError("Pitch cannot reach the plate.");
    const atPlate = i => velocity[i] + acceleration[i] * plateTime / 1000;
    const horizontalApproach = Math.atan2(atPlate(0), -atPlate(1)) / RAD;
    const verticalApproach = Math.atan2(atPlate(2), Math.hypot(atPlate(0),atPlate(1))) / RAD;
    return {family, release, velocity, acceleration, at, cross, speedAt, plateTime, horizontalApproach, verticalApproach};
  }

  function pitch(params = {}) {
    const {family, mph, plateX, plateZ} = {...presets[params.family || "FF"], ...params};
    const a = movement(family,params.shape ?? 0);
    checkSpeed(family, mph);
    if (![plateX,plateZ].every(Number.isFinite)) throw new RangeError("Invalid plate target.");
    const origin=releasePoint(params);
    const d = [plateX - origin[0], -origin[1], plateZ - origin[2]];
    // Solve |d / T - a T / 2|² = speed² for the first crossing time T.
    const c = (mph * MPH) ** 2 + dot(d, a);
    const d2 = dot(d, d);
    const t = Math.sqrt(2 * d2 / (c + Math.sqrt(c*c - dot(a, a) * d2)));
    return pitchFromVelocity(family, d.map((distance, i) => distance / t - 0.5 * a[i] * t),origin,params.shape ?? 0);
  }

  // Viewer opt-in. Leave the analytic free-flight functions intact for
  // diagnostics, but stop scoring at the first touch of the ground.
  function untilGround(flight) {
    const height = flight.at(0)[2] - ballRadius;
    const vz = flight.velocity[2], gravity = -flight.acceleration[2];
    // Solve height + vz*t - gravity*t²/2 = 0. Rationalize the
    // descending-launch branch to avoid subtracting nearly equal values.
    const speed = Math.sqrt(vz*vz + 2*gravity*height);
    let groundTime = height <= 0 ? 0 : vz > 0 ? 1000*(speed + vz)/gravity : 2000*height/(speed - vz);
    if (!Number.isFinite(groundTime) || groundTime < 0) throw new RangeError("No forward ground contact.");
    if (Math.abs(groundTime-flight.plateTime) < 1e-9) groundTime = flight.plateTime;
    const [x,y] = flight.at(groundTime);
    return {...flight, groundTime, groundPoint:[x,y,ballRadius]};
  }

  // Keep the mid-plate rule for the original game, V2.1 and its diagnostics.
  function isStrike(flight, height = defaults.height) {
    const {halfWidth, bottom, top} = zoneFor(height);
    if (flight.groundTime <= flight.plateTime) return false;
    const [x, , z] = flight.at(flight.plateTime);
    const dx = Math.max(0, Math.abs(x) - halfWidth);
    const dz = Math.max(0, bottom - z, z - top);
    return Math.hypot(dx, dz) <= ballRadius + 1e-9;
  }

  // Can any part of the unobstructed ball touch the pentagonal prism?
  // Include the radius before the front edge and beyond the rear point.
  function zoneEntry(flight, height = defaults.height, first = true) {
    const {halfWidth:r, bottom, top} = zoneFor(height);
    const radius = ballRadius + 1e-9;
    const {velocity, acceleration} = flight;
    function search(start, end) {
      const mid = (start + end) / 2;
      const [x,y,z] = flight.at(mid);
      // Displacement from the nearest point in the solid. Reflect the rear
      // triangle onto the right half and project onto its finite diagonal.
      const u = Math.abs(x);
      let dx = 0, dy = 0;
      if (y >= 0) {
        dx = Math.max(0, u - r);
        dy = Math.max(0, y - r);
      } else if (u > y + r) {
        const edge = Math.max(0, Math.min(r, (u + y + r) / 2));
        dx = u - edge;
        dy = y - (edge - r);
      }
      const delta = [Math.sign(x)*dx, dy, z - Math.max(bottom, Math.min(top, z))];
      const d2 = dot(delta, delta);
      // Forecasts only need a yes/no answer. A replay can refine the first
      // touch, without assuming a curved pitch stays inside once it enters.
      const inside = d2 <= radius*radius;
      if (inside && (!first || end - start < 1e-7)) return mid;

      // The whole zone lies behind the supporting plane normal to delta.
      // Minimize that projection over the interval (a quadratic in seconds).
      // Subdivide only if a crossing is still possible between samples.
      const dt = (end - start) / 2000;
      const a = dot(acceleration, delta);
      const v = dot(velocity, delta) + a * mid / 1000;
      const t = a > 0 ? Math.min(dt, Math.abs(v)/a) : dt;
      const nearest = d2 - Math.abs(v)*t + a*t*t/2;
      if (nearest > radius*Math.sqrt(d2) || mid === start || mid === end) return null;
      return search(start, mid) ?? search(mid, end);
    }
    const edge = r + ballRadius, end = Math.min(flight.cross(-edge), flight.groundTime ?? Infinity);
    if (!Number.isFinite(end)) throw new RangeError("Pitch cannot clear the plate.");
    const start = Math.max(0, flight.cross(edge));
    return start > end ? null : search(start, end);
  }

  function isVolumeStrike(flight, height) {
    return zoneEntry(flight, height, false) !== null;
  }

  // Revolved profile in inches along the bat from the knob to the barrel.
  const batLength = 34;
  const sweetDistance = 28;
  const profile = [[0, 0.93], [0.6, 0.93], [1.1, 0.48], [12, 0.48],
                   [17, 0.62], [25, 1.22], [28, 1.30], [34, 1.30]];
  const batSections = Object.freeze(profile.map(([u]) => u / batLength));
  function batRadius(fraction) {
    const u = clamp(fraction) * batLength;
    for (let i = 1; i < profile.length; ++i) {
      const [a, ra] = profile[i-1], [b, rb] = profile[i];
      if (u <= b) return ra + (rb - ra) * (u - a) / (b - a);
    }
  }

  // A stance-anchored motor program. Scale the hand path, not the bat.
  const handRatio = 0.70, back = 143 * RAD, through = 133 * RAD;
  const baseTilt = -13 * RAD, baseAngle = defaults.angle * RAD;
  const lever = (tilt,radius) => radius * handRatio + sweetDistance * Math.cos(tilt);
  const baseLoadMs = 2000 * back * lever(baseTilt,14) / (defaults.batSpeed * MPH);
  function hitterGeometry(height=defaults.height,hand=defaults.hand,reference=defaults.height){
    // Scale from the exact original swing, including a copied legacy pose.
    const scale=heightScale(height)/heightScale(reference);
    const side=hand==="L"?-1:1;
    // Reach from stance midpoint to the knob at the neutral angle. Adding
    // the unscaled knob-to-sweet-spot projection recovers the target.
    const reach=zone.halfWidth+defaults.plateGap+defaults.aimX-sweetDistance*Math.cos(baseTilt);
    return {scale, handRadius:14*scale, pivot:16*scale, reach:reach*scale,
      aimX:side*(defaults.aimX+reach*(scale-1)), aimZ:defaults.aimZ*scale, depth:defaults.depth*scale};
  }
  function motion(bat, ms) {
    const dt = 0.01;
    const a = bat.at(ms - dt).sweet, b = bat.at(ms + dt).sweet;
    const [vx,vy,vz] = a.map((v,i) => (b[i] - v) * 500 / dt);
    const speed = Math.hypot(vx,vy,vz);
    return {speed: speed / MPH, angle: speed > 0.01 ? Math.atan2(vz, Math.hypot(vx,vy)) / RAD : null};
  }
  function groundLift(low) {
    if (low >= 4) return 0;
    const radius = batRadius(1), span = 4 - radius;
    return radius + span * Math.exp((low - 4) / span) - low;
  }
  function swing(params = {}) {
    const feet=stance(params);
    const {hand, timing, batSpeed, angle} = {...defaults, ...params};
    // Older scripted games and shared experiment callers use height only
    // for strike calls. The interactive swing opts into proportional reach.
    const body=hitterGeometry(params.proportionalSwing?params.height:undefined,hand,params.swingReferenceHeight);
    const {scale,handRadius}=body;
    const {aimX=params.proportionalSwing?body.aimX:defaults.aimX, aimZ=body.aimZ, depth=body.depth}=params;
    if (![aimX,aimZ,depth,timing,batSpeed,angle].every(Number.isFinite) ||
        batSpeed <= 0 || depth < 2 || depth > 28 || angle < -10 || angle > 30 ||
        !["L","R"].includes(hand)) throw new RangeError("Invalid swing settings.");
    const side = hand === "L" ? -1 : 1;
    const alpha = angle * RAD;
    const height = aimZ + body.pivot * (Math.tan(alpha) - Math.tan(baseAngle));
    const tilt = Math.max(-26, Math.min(-4, -13 + 0.9 * (height/scale - defaults.aimZ))) * RAD;
    const omega = batSpeed * MPH / lever(tilt,handRadius);
    const loadMs = 2000 * back / omega, throughMs = 2000 * through / omega;
    function pose(offset) {
      const load = offset < 0;
      const limit = load ? -back : through;
      const u = clamp(offset / (load ? -loadMs : throughMs));
      // Integral of a smoothstep deceleration. Zero velocity at both ends.
      const phase = 2*u - 2*u**3 + u**4;
      const theta = limit * phase;
      // Turn over the barrel progressively during the load and follow-through.
      // Leave the intended attack plane unchanged around the target instant.
      const curl = clamp((u - 0.12) / 0.72);
      const lift = curl * curl * (3 - 2 * curl);
      // Blend to the same loaded pose for all plans on this batting side.
      const setup = load ? lift : 0;
      const thetaPlane = alpha + setup * (baseAngle - alpha);
      const sin = Math.sin(thetaPlane), cos = Math.cos(thetaPlane);
      const wrist = tilt + setup * (baseTilt - tilt);
      const elevation = tilt + lift * ((load ? 50 : 24) * RAD - tilt);
      const forward = handRadius * Math.sin(handRatio * theta);
      const knob = [
        aimX + setup * (body.aimX - aimX) - side * sweetDistance * Math.cos(wrist)
          + side * handRadius * (Math.cos(handRatio * theta) - 1),
        body.depth + sweetDistance * Math.sin(wrist) * sin + forward * cos - (load ? 8 : 3) * scale * lift,
        height + setup * (body.aimZ - height) - sweetDistance * Math.sin(wrist) * cos
          + forward * sin + (load ? 11 : 6) * scale * lift,
      ];
      const along = Math.cos(elevation) * Math.sin(theta);
      const up = Math.sin(elevation);
      const direction = [side * Math.cos(elevation) * Math.cos(theta),
                         along * cos - up * sin, along * sin + up * cos];
      // Local vertical curvature (60 in radius for the reference player).
      // A later phase generally meets the ball farther out and more steeply.
      const dy = knob[1] + sweetDistance * direction[1] - body.depth;
      knob[2] += dy * dy / (120*scale + dy * dy / (12*scale));
      // On very low, steep swings raise the hands smoothly to keep the barrel
      // above ground. The adjustment vanishes above four inches of axis height.
      const low = knob[2] + Math.min(0, direction[2] * batLength);
      knob[2] += groundLift(low);
      const axis = distance => knob.map((x, i) => x + direction[i] * distance);
      return {knob, tip: axis(batLength), sweet: axis(sweetDistance)};
    }
    // Invert the forward branch. A farther intercept requires starting sooner.
    // Speed changes travel time from the load, not the specified launch delay.
    let early = -loadMs * .45, late = throughMs * .45;
    for(let i=0;i<38;i++) {
      const mid=(early+late)/2;
      if(pose(mid).sweet[1] < depth) early=mid;
      else late=mid;
    }
    const travel = (early+late)/2;
    const start = 400 - baseLoadMs + timing - travel;
    const neutralTime = start + loadMs, targetTime = neutralTime + travel;
    const end = neutralTime + throughMs;
    const at = ms => {
      const sample=pose(Math.max(-loadMs,Math.min(throughMs,ms-neutralTime)));
      for(const point of [sample.knob,sample.sweet,sample.tip]){
        point[0]+=feet.shiftX;
        point[1]+=feet.y;
      }
      return sample;
    };
    // At neutral the barrel slopes down from the uncorrected sweet spot.
    const clearance = groundLift(height + (batLength - sweetDistance)*Math.sin(tilt)*Math.cos(alpha));
    return {at, start, end, neutralTime, targetTime, stance:feet, interceptY:feet.y+depth, clearance};
  }

  // Privileged geometry control only. Invert the three controls that move
  // the program to the requested pitch without changing its speed or angle.
  function matchSwing(flight, params = {}) {
    const plan = {...defaults, ...params, timing:0};
    if(plan.proportionalSwing&&params.depth===undefined)plan.depth=hitterGeometry(plan.height,plan.hand,plan.swingReferenceHeight).depth;
    const time = flight.cross(swing(plan).interceptY);
    if (flight.groundTime <= time) throw new RangeError("Pitch reaches the ground at or before the intercept.");
    const [x,,z] = flight.at(time);
    const fit = (value, lo, hi, step) => Math.max(lo, Math.min(hi, Math.round(value/step)*step));
    for (let i=0;i<6;i++) {
      const bat = swing(plan), q = bat.at(bat.targetTime).sweet;
      plan.aimX = fit(plan.aimX + x - q[0], -22,22,.25);
      plan.aimZ = fit(plan.aimZ + z - q[2], 10,56,.25);
    }
    const timing = fit(time - swing(plan).targetTime, -80,115,.5);
    return {aimX:plan.aimX, aimZ:plan.aimZ, timing};
  }

  // Exact outside distance to the tapered solid, including both flat ends.
  // Use the radial cross section through the ball center and the bat axis.
  const outline = [[0, 0], ...profile, [batLength, 0]];
  function gapAt(ball, {knob, tip}, details, limit2 = Infinity) {
    const dx = ball[0] - knob[0], dy = ball[1] - knob[1], dz = ball[2] - knob[2];
    const u = (dx*(tip[0] - knob[0]) + dy*(tip[1] - knob[1]) + dz*(tip[2] - knob[2])) / batLength;
    const r2 = Math.max(0, dx*dx + dy*dy + dz*dz - u*u);
    const fraction = clamp(u / batLength);
    if (r2 + (u - batLength * fraction)**2 > limit2) return Infinity;
    const r = Math.sqrt(r2);
    const inside = u >= 0 && u <= batLength && r <= batRadius(fraction);
    let distance2 = inside ? 0 : Infinity, along = u, radial = r;
    for (let i = 1; i < outline.length && distance2 > 0; ++i) {
      const [x, y] = outline[i-1];
      const dx = outline[i][0] - x, dy = outline[i][1] - y;
      const t = clamp(((u - x) * dx + (r - y) * dy) / (dx*dx + dy*dy));
      const candidate = (u - x - t*dx)**2 + (r - y - t*dy)**2;
      if (candidate < distance2) {
        distance2 = candidate;
        if (details) {along = x + t*dx; radial = y + t*dy;}
      }
    }
    if (details) {
      details.point = knob.map((v, i) => v + fraction * (tip[i] - v));
      details.fraction = fraction;
      details.offset = along - sweetDistance;
      details.surface = knob.map((v,i) => {
        const dir = (tip[i]-v)/batLength;
        return v + along*dir + (r>1e-10 ? (ball[i]-v-u*dir)*radial/r : 0);
      });
    }
    return Math.sqrt(distance2) - ballRadius;
  }

  function valley(gap, a, b, hitOnly = false) {
    for (let i = 0; i < 32; ++i) {
      const step = (b - a) / 3;
      const left = gap(a + step), right = gap(b - step);
      // Every point in [a,b] lies within one step of either probe. For the
      // yes/no query, stop when neither can close the gap even at 8 in/ms.
      if (hitOnly && (Math.min(left, right) <= 0 || Math.min(left, right) > 8 * step)) {
        return left < right ? a + step : b - step;
      }
      if (left < right) b -= step;
      else a += step;
    }
    return (a + b) / 2;
  }

  // The last whole millisecond has no following integer sample to bracket
  // its valley. Include it and the fractional tail without sampling a bounce.
  function lastPass(gap, groundTime) {
    const from = Math.max(0, Math.ceil(groundTime) - 2);
    const nearest = valley(gap, from, groundTime);
    const minimum = gap(nearest), terminal = gap(groundTime);
    return terminal <= minimum ? {from, time:groundTime, gap:terminal} : {from, time:nearest, gap:minimum};
  }

  function encounter(flight, bat) {
    const gap = time => gapAt(flight.at(time), bat.at(time));
    function event(time, hit) {
      const ball = flight.at(time);
      const result = {time, ball, hit};
      result.gap = gapAt(ball, bat.at(time), result);
      if (hit) result.gap = 0;
      return result;
    }
    function contact(lo, hi) {
      for (let i = 0; i < 28; ++i) {
        const mid = (lo + hi) / 2;
        if (gap(mid) > 0) lo = mid;
        else hi = mid;
      }
      return event(hi, true);
    }
    // At lab speeds the bat and ball can cross within a single display frame.
    // Bracket locally at 1 ms, then minimize each valley, including near tangency.
    let prev, last = gap(0), best = last, time = 0;
    const stop = Math.min(Math.ceil(flight.plateTime + 100), flight.groundTime ?? Infinity);
    for (let t = 1; t <= stop; ++t) {
      const next = gap(t);
      if (next <= 0) return contact(t - 1, t);
      if (t > 1 && last <= prev && last < next) {
        const nearest = valley(gap, t - 2, t);
        const minimum = gap(nearest);
        if (minimum <= 0) return contact(t - 2, nearest);
        // An exact tangent need not produce a negative sample.
        if (minimum < 1e-9) return event(nearest, true);
        if (minimum < best) {best = minimum; time = nearest;}
      }
      if (next < best) {best = next; time = t;}
      prev = last;
      last = next;
    }
    if (stop === flight.groundTime) {
      const tail = lastPass(gap, stop);
      if (tail.gap <= 0) return contact(tail.from, tail.time);
      if (tail.gap < 1e-9) return event(tail.time, true);
      if (tail.gap < best) time = tail.time;
    }
    const result = event(time, false);
    if (Number.isFinite(flight.groundTime) && (time === flight.groundTime ||
        flight.groundTime <= flight.cross(-zone.halfWidth-ballRadius) ||
        (Number.isFinite(bat.interceptY) && flight.groundTime <= flight.cross(bat.interceptY)))) {
      result.censored = true;
    }
    return result;
  }

  // Reuse integer-ms poses across the entire posterior. The ball must pass
  // through the bat's y extent and come near the axis. Four extra inches cover
  // more than half a millisecond of relative travel at the lab's speeds.
  function contactTester(bat) {
    const start = Math.floor(bat.start), end = Math.ceil(bat.end);
    const padding = 4;
    const reach = batRadius(1) + ballRadius + padding;
    const frames = [];
    let low = Infinity, high = -Infinity;
    for (let t = start; t <= end; ++t) {
      const pose = bat.at(t);
      frames.push(pose);
      low = Math.min(low, pose.knob[1], pose.tip[1]);
      high = Math.max(high, pose.knob[1], pose.tip[1]);
    }
    return flight => {
      if (!flight.cross || !frames.length) return encounter(flight, bat).hit;
      const from = Math.max(0, Math.floor(flight.cross(high + reach)) - 1);
      const to = Math.min(Math.ceil(flight.plateTime + 100), Math.ceil(flight.cross(low - reach)) + 1,
        flight.groundTime ?? Infinity);
      if (from > to) return false;
      const gap = t => gapAt(flight.at(t), bat.at(t));
      let prev = Infinity, last = Infinity;
      for (let t = from; t <= to; ++t) {
        const pose = frames[Math.max(start, Math.min(t, end)) - start];
        const next = gapAt(flight.at(t), pose, null, reach * reach);
        if (next <= 0) return true;
        if (last < padding && last <= prev && last < next) {
          if (gap(valley(gap, t - 2, t, true)) < 1e-9) return true;
        }
        prev = last;
        last = next;
      }
      return to === flight.groundTime && lastPass(gap, to).gap < 1e-9;
    };
  }

  lab.physics = Object.freeze({
    defaults, presets, speedBounds, release, pitchingPlateY, releasePoint, pitcherGeometry, geometryAtRelease, mound, box, stance,
    accelerations, shapes, movementSD, pitch, pitchFromVelocity, untilGround, hitterGeometry, swing, encounter, contactTester,
    isStrike, isVolumeStrike, zoneEntry, plate, motion, matchSwing, zone, zoneFor, heightBounds,
    ballRadius, batRadius, batSections, batLength, sweetFraction: sweetDistance / batLength,
  });
})();
