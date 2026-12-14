// Independent observation and inference. Only the sensor may inspect a delivery.
(() => {
  "use strict";
  const lab = globalThis.FlightLab ||= {};
  const grid = 0.5, bias = 0.5; // inches

  function observe(pitch, { cutoff = 150, noise = 0.75, seed = 17 } = {}) {
    if (!Number.isFinite(cutoff) || cutoff <= 0 || !Number.isFinite(noise) || noise < 0)
      throw new RangeError("Expected a positive cutoff and nonnegative noise.");
    let state = seed >>> 0;
    function uniform() {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return (state + 0.5) / 4294967296;
    }
    const gaussian = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
    const offsets = [0, 1, 2].map(() => uniform() < 0.5 ? -bias : bias);
    return Array.from({ length: 6 }, (_, i) => {
      const t = cutoff * i / 5;
      const pos = pitch.at(t).map((x, j) =>
        grid * Math.round((x + offsets[j] + noise * gaussian()) / grid));
      return { t, pos };
    });
  }

  // Standard normal CDF, absolute error below 8e-8 (Abramowitz & Stegun 26.2.17).
  function cdf(x) {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const tail = 0.3989422804014327 * Math.exp(-x * x / 2) * t *
      (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x < 0 ? tail : 1 - tail;
  }

  // Even a noisy 97 mph cue can be evaluated under an 80–88 mph family.
  // Work in log space and use the normal tail's continued fraction beyond 3 SD.
  function logTail(x) {
    if (x < 3) return Math.log(cdf(-x));
    let ratio = 0;
    for (let i = 14; i > 0; --i) ratio = i / (x + ratio);
    return -0.5 * x * x - 0.5 * Math.log(2 * Math.PI) - Math.log(x + ratio);
  }

  function logInterval(a, b) {
    if (a >= b) return -Infinity;
    if (b <= 0) return logInterval(-b, -a);
    if (a < 0) return Math.log(cdf(b) - cdf(a));
    const lo = logTail(a);
    return lo + Math.log(-Math.expm1(logTail(b) - lo));
  }

  function logAdd(a, b) {
    const top = Math.max(a, b);
    return top === -Infinity ? top : top + Math.log1p(Math.exp(Math.min(a, b) - top));
  }

  // One normal component per sign of the sensor's shared offset.
  function mixture([high, low], sd) {
    const total = logAdd(low.logP, high.logP);
    const p = Math.exp(low.logP - total);
    const logMass = (a, b) => logAdd(
      low.logP - total + logInterval((a - low.mean) / sd, (b - low.mean) / sd),
      high.logP - total + logInterval((a - high.mean) / sd, (b - high.mean) / sd)
    );
    const cumulative = v => p * cdf((v - low.mean) / sd) + (1 - p) * cdf((v - high.mean) / sd);
    return {
      logP: total - Math.LN2, logMass,
      // Invert the two-component CDF without averaging incompatible paths.
      quantile(q, lower, upper) {
        let left = lower ?? low.mean - 6 * sd, right = upper ?? high.mean + 6 * sd;
        const a = lower === undefined ? 0 : cumulative(lower);
        const b = upper === undefined ? 1 : cumulative(upper);
        // Only pay for log-space inversion if the allowed interval is in a tail.
        const tail = b - a < 1e-5;
        const target = tail ? Math.log(q) + logMass(left, right) : a + q * (b - a);
        for (let k = 0; k < 25; ++k) {
          const mid = (left + right) / 2;
          const mass = tail ? logMass(lower, mid) : cumulative(mid);
          if (mass < target) left = mid;
          else right = mid;
        }
        return (left + right) / 2;
      }
    };
  }

  // Subtract family acceleration, then regress position on time. Marginalize
  // the uncertain intercept analytically before fitting the velocity. When
  // originSD is zero this reduces to the original fixed-release model.
  function fitAxis(cue, axis, center, spread, acceleration, variance, originSD) {
    const release = lab.physics.release[axis];
    const t = cue.map(p => p.t / 1000);
    const sumT = t.reduce((s, v) => s + v, 0);
    const gain = originSD ** 2 / (variance + t.length * originSD ** 2);
    const time2 = t.reduce((s, x) => s + x * x, 0) - gain * sumT ** 2;
    const postVar = 1 / (1 / spread ** 2 + time2 / variance);
    const sd = Math.sqrt(postVar);
    const fits = [-bias, bias].map(offset => {
      let sum = 0, cross = 0, squares = 0;
      cue.forEach(({ pos }, i) => {
        const x = t[i];
        const residual = pos[axis] - release - offset - center * x - acceleration * x * x / 2;
        sum += residual;
        cross += x * residual;
        squares += residual * residual;
      });
      const delta = (cross - gain * sumT * sum) * postVar / variance;
      const logP = Math.log(sd / spread) - 0.5 * (Math.log1p(t.length * originSD ** 2 / variance)
        + (squares - gain * sum ** 2) / variance - delta ** 2 / postVar);
      return { mean: center + delta, sum, logP };
    });
    // For each sampled velocity draw a compatible origin from the same cues,
    // conditioning on the physical bounds at this last step.
    function origin(velocity, q, limits) {
      if (!gain) return release;
      const offsets = fits.map(({ sum, mean, logP }) => ({
        mean: release + gain * (sum - (velocity - center) * sumT),
        logP: logP - 0.5 * (velocity - mean) ** 2 / postVar
      }));
      return mixture(offsets, Math.sqrt(variance * gain)).quantile(q, ...limits);
    }
    return { ...mixture(fits, sd), origin };
  }

  // The family band limits |v|, not just |vy|. Conditional on vx and vz,
  // allowed vy is an interval on the negative branch toward the plate.
  function boundedVelocity(axes, band) {
    const [x, y, z] = axes;
    const fast2 = (band.max * 17.6) ** 2, slow2 = (band.min * 17.6) ** 2;
    function limits(vx, vz) {
      const side2 = vx * vx + vz * vz;
      return [-Math.sqrt(fast2 - side2), -Math.sqrt(slow2 - side2)];
    }

    // Quadrature in equal-probability bins of the two transverse slopes.
    // Each bin's weight is the probability of an admissible longitudinal slope.
    const bins = 21;
    const nodes = axis => Array.from({ length: bins }, (_, i) => axis.quantile((i + 0.5) / bins));
    const zs = nodes(z);
    const logs = nodes(x).map(vx => zs.map(vz => y.logMass(...limits(vx, vz))));
    const peak = Math.max(...logs.flat());
    if (!Number.isFinite(peak)) throw new RangeError("Cue outside the pitch model.");
    const rows = logs.map(row => row.map(value => Math.exp(value - peak)));
    const sum = row => row.reduce((a, b) => a + b, 0);
    const marginal = rows.map(sum);

    // Inverse of a piecewise-uniform CDF in probability space. Retain
    // continuous velocities within each bin to avoid piles at the endpoints.
    function select(q, weights) {
      let rest = q * sum(weights), i = 0;
      while (rest >= weights[i] && i < bins - 1) rest -= weights[i++];
      return { index: i, q: (i + rest / weights[i]) / bins };
    }
    return {
      logMass: peak + Math.log(sum(marginal) / (bins * bins)),
      sample(qx, qy, qz) {
        const row = select(qx, marginal);
        const vx = x.quantile(row.q);
        const vz = z.quantile(select(qz, rows[row.index]).q);
        return [vx, y.quantile(qy, ...limits(vx, vz)), vz];
      }
    };
  }

  const priorMass = new Map();

  function interval(draws, key, conditional) {
    // A crossing interval is conditional on the ball reaching that plane.
    // Sum surviving mass directly, even if the dirt probability rounds to 1.
    const total = conditional ? draws.reduce((sum, d) => sum + d.weight, 0) : 1;
    if (!total) return null;
    draws.sort((a, b) => a[key] - b[key]);
    let i = 0, mass = draws[0].weight;
    return [0.1, 0.5, 0.9].map(q => {
      while (mass < q * total && i + 1 < draws.length) mass += draws[++i].weight;
      return draws[i][key];
    });
  }

  function predict(cue, { noise = 0.75, prior = 0.5, depth = 12, height = lab.physics.defaults.height, contactTester = null,
                          knownDefaultRelease = false, inferReleaseHeight = false, variable = false, volumeZone = false,
                          groundAware = false } = {}) {
    if (!Array.isArray(cue) || !cue.length || cue.some(({ t, pos }) =>
      !Number.isFinite(t) || t < 0 || pos?.length !== 3 || !pos.every(Number.isFinite)))
      throw new TypeError("Expected timed 3D measurements.");
    if (!Number.isFinite(noise) || noise < 0 || !Number.isFinite(prior) ||
        prior < 0 || prior > 1 || !Number.isFinite(depth))
      throw new RangeError("Invalid noise, fastball prior or intercept depth.");
    if (contactTester !== null && typeof contactTester !== "function")
      throw new TypeError("Expected a fixed-swing contact test or null.");
    const physics = lab.physics;
    const strike = volumeZone ? physics.isVolumeStrike : physics.isStrike;
    const { release, mound, pitchingPlateY, heightBounds, pitcherGeometry } = physics;
    // The viewer estimates height from the six positions. Fixed-height callers
    // retain the original release prior, including the fixed-origin calibration.
    const estimateZ = inferReleaseHeight && !knownDefaultRelease;
    const originSD = knownDefaultRelease ? [0, 0, 0] : [7, 12, estimateZ ? 4.5 : 0]; // inches
    const zLimits = estimateZ && [pitcherGeometry(heightBounds.min).releaseHeight,
                                 pitcherGeometry(heightBounds.max).releaseHeight];
    function sampleOrigin(axes, velocity, q) {
      const z = estimateZ ? axes[2].origin(velocity[2], q[5], zLimits) : release[2];
      // Bound each draw by its own inferred reach. No private pitcher settings
      // enter the family prior or the release fit.
      const geometry = estimateZ ? physics.geometryAtRelease(z) : mound;
      const side = geometry.sideOffset ?? release[0];
      const xLimits = [side - mound.halfWidth, side + mound.halfWidth];
      const yLimits = [pitchingPlateY - geometry.maxExtension, pitchingPlateY - geometry.minExtension];
      return [axes[0].origin(velocity[0], q[3], xLimits), axes[1].origin(velocity[1], q[4], yLimits), z];
    }
    const variance = noise ** 2 + grid ** 2 / 12; // approximate binning as uniform noise
    const priors = { FF: prior, SL: (1 - prior) / 2, CH: (1 - prior) / 2 };
    const modes = Object.keys(priors).map(family => {
      // Keep this prior centered on the original reference zone. The hitter's
      // height changes how sampled paths are called, not which paths are drawn.
      const nominal = physics.pitch({
        family, mph: physics.presets[family].mph,
        plateX: 0, plateZ: (physics.zone.bottom + physics.zone.top) / 2
      });
      const seconds = nominal.plateTime / 1000;
      const band = physics.speedBounds[family];
      const spreads = [9 / seconds, band.sd * 17.6, 8 / seconds];
      // A common launch-velocity prior across shapes. The unknown acceleration
      // affects the likelihood, inferred launch vector and resulting flight.
      const fit = (data, acceleration) => nominal.velocity.map((v, j) =>
        fitAxis(data, j, v, spreads[j], acceleration[j], variance, originSD[j]));
      // P(cue | band) = P(cue) P(band | cue) / P(band). Fitting zero
      // observations gives the unconditioned prior, fixed for this repertoire.
      if (!priorMass.has(band)) priorMass.set(band, boundedVelocity(fit([],nominal.acceleration), band).logMass);
      const shapes = physics.shapes[family].slice(0, variable ? 9 : 1).map(node => {
        const axes = fit(cue, node.acceleration);
        const posterior = boundedVelocity(axes, band);
        const logP = Math.log(variable ? node.weight : 1) + axes.reduce((s, axis) => s + axis.logP, 0)
          + posterior.logMass - priorMass.get(band);
        return { index:node.index, axes, posterior, logP };
      }).sort((a,b) => b.logP - a.logP);
      const evidence = shapes.reduce((p,node) => logAdd(p,node.logP), -Infinity);
      for (const node of shapes) node.prob = Math.exp(node.logP - evidence);
      return { family, shapes, logP: Math.log(priors[family]) + evidence };
    }).sort((a, b) => b.logP - a.logP);
    const masses = modes.map(mode => Math.exp(mode.logP - modes[0].logP));
    const total = masses.reduce((a, b) => a + b);
    const familyWeights = {}, shapeWeights = {}, paths = [], crossings = [], arrivals = [];
    let strikeProbability = 0, contactProbability = 0;
    let groundProbability = 0, interceptGroundProbability = 0;
    modes.forEach(({ family, shapes }, index) => {
      const mass = familyWeights[family] = masses[index] / total;
      shapeWeights[family] = [];
      for (const node of shapes) shapeWeights[family][node.index] = node.prob;
      if (!mass) return;
      // Latin hypercube with different cyclic strides per axis. Each axis takes
      // every quantile once, starting at its median. No delivery RNG is reused.
      function sample(n, strides, visit, display=false) {
        // Allocate one dense test per node plus proportional counts. Use the
        // exact conditional mass for each group, even for rare shapes. The
        // small display sample uses equal weights and stratified frequencies.
        const slots = [];
        let cumulative = 0;
        for (const node of shapes) {
          cumulative += node.prob;
          const end = Math.round(cumulative * (display ? n : n-shapes.length));
          const count = end - slots.length + (display ? 0 : shapes.indexOf(node)+1);
          for (let j=0; j<count; j++) slots.push({node,weight:display ? mass/n : mass*node.prob/count});
        }
        for (let i = 0; i < n; ++i) {
          const {node,weight} = slots[(i * (display ? 5 : 47)) % n];
          const {axes,posterior} = node;
          const q = strides.map(stride => (((n >> 1) + i * stride) % n + 0.5) / n);
          const velocity = posterior.sample(q[0], q[1], q[2]);
          const origin = sampleOrigin(axes, velocity, q);
          const flight = physics.pitchFromVelocity(family, velocity, origin, node.index);
          visit(groundAware ? physics.untilGround(flight) : flight, weight);
        }
      }
      sample(19, [7, 1, 8, 3, 4, 6], (flight, weight) => paths.push({ ...flight, family, weight }),true);
      // Denser quadrature keeps the readouts responsive near the zone boundary.
      sample(257, [81, 1, 113, 87, 116, 108], (flight, weight) => {
        const stop = flight.groundTime ?? Infinity;
        const arrival = flight.cross(depth);
        if (arrival < stop) arrivals.push({arrival, weight});
        else interceptGroundProbability += weight;
        if (flight.plateTime < stop) {
          const [x, , z] = flight.at(flight.plateTime);
          crossings.push({x, z, weight});
        } else groundProbability += weight;
        // The zone and bat can be reached before dirt, even on paths that
        // never reach mid-plate. Score them against the full posterior.
        if (strike(flight, height)) strikeProbability += weight;
        if (contactTester) {
          const hit = contactTester(flight);
          if (typeof hit !== "boolean") throw new TypeError("Contact test must return a boolean.");
          if (hit) contactProbability += weight;
        }
      });
    });
    const result = {
      paths, familyWeights, shapeWeights, strikeProbability: Math.min(1, strikeProbability),
      contactProbability: contactTester ? Math.min(1, contactProbability) : null,
      arrival: interval(arrivals, "arrival", groundAware),
      plateX: interval(crossings, "x", groundAware), plateZ: interval(crossings, "z", groundAware)
    };
    if (groundAware) {
      result.groundProbability = result.plateX ? Math.min(1,groundProbability) : 1;
      result.interceptGroundProbability = result.arrival ? Math.min(1,interceptGroundProbability) : 1;
    }
    return result;
  }

  lab.perception = { observe, predict };
})();
