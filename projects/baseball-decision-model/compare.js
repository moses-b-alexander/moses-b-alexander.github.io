// A read-only view. The caller supplies the delivery only when it is visible.
(() => {
  "use strict";
  const lab = globalThis.FlightLab;
  const {names}=lab.pitches;
  const signed = n => (n >= .05 ? "+" : "") + (Math.abs(n) < .05 ? "0.0" : n.toFixed(1).replace("-", "−"));
  const percent = p => p === 1 ? "100%" : p === 0 ? "0%" :
    p >= .995 ? "&gt;99%" : p < .005 ? "&lt;1%" : Math.round(p*100)+"%";
  const reachesPlate = p => p.plateTime < (p.groundTime ?? Infinity);
  function measure(flight) {
    const {family, acceleration, plateTime} = flight;
    const [across,,height] = flight.at(plateTime);
    const halfT2 = .5 * (plateTime/1000)**2;
    return {family, mph:flight.speedAt(0), across, height, bend:acceleration[0]*halfT2,
      lift:(acceleration[2]+386.09)*halfT2, weight:flight.weight};
  }

  function chart(location, groups, actual, zone, forecasting, inGame, palette) {
    const {symbol,series:seriesColor}=palette;
    const title = location ? "Mid-plate location" : "Movement";
    const horizontal = location ? "Across" : "Bend", vertical = location ? "Height" : "Lift vs. gravity";
    const x = p => location ? p.across : p.bend, y = p => location ? p.height : p.lift;
    // Keep one inch the same size on both axes. Extend for unusually wide
    // forecast clouds using only displayed evidence, independent of reveal.
    const center = location ? 30 : 0;
    const extent = Math.max(26,...groups.flatMap(g => g.points.map(p => Math.max(Math.abs(x(p)),Math.abs(y(p)-center)))));
    const step = 5*Math.ceil((extent+2)/15), k = 114/(3*step);
    const X = v => 178+v*k, Y = v => 126-(v-center)*k;
    const tick = n => (n>0 ? "+" : "") + String(n).replace("-","−");
    const parts = [`<rect class="pc-plane" x="64" y="12" width="228" height="228"/>`];
    for (let i=-3; i<=3; ++i) {
      const a = i*step, b = a+center;
      parts.push(`<path class="pc-grid${a===0 ? " pc-origin" : ""}" d="M${X(a)} 12v228"/>
        <path class="pc-grid${b===0 ? " pc-origin" : ""}" d="M64 ${Y(b)}h228"/>
        <text x="${X(a)}" y="258">${tick(a)}</text>
        <text x="57" y="${Y(b)+4}" text-anchor="end">${location ? b : tick(b)}</text>`);
    }
    parts.push(`<text x="178" y="279">${horizontal} (in)</text>
      <text transform="translate(16 126) rotate(-90)">${vertical} (in)</text>`);
    if (location) {
      const left = X(-zone.halfWidth), top = Y(zone.top);
      const w = 2*k*zone.halfWidth, h = k*(zone.top-zone.bottom);
      parts.push(`<rect x="${left}" y="${top}" width="${w}" height="${h}" class="pc-zone"/>`);
      for (const t of [1/3,2/3]) parts.push(`<path class="pc-guide" d="M${left+w*t} ${top}v${h}M${left} ${top+h*t}h${w}"/>`);
    }
    for (const {family,points,probability} of groups) {
      if (!points.length) continue;
      parts.push(`<g class="pc-group" data-family="${family}" style="--series:${seriesColor(family)}"><title>${names[family]}</title>`);
      if (inGame) {
        for (const p of points) {
          const value = location ? signed(p.across)+" in across, "+p.height.toFixed(1)+" in high" :
            signed(p.bend)+" in bend, "+signed(p.lift)+" in lift";
          parts.push(`<g class="pc-sample pc-thrown"><title>Pitch ${p.number} · ${names[family]} · ${p.mph.toFixed(1)} mph · ${value}</title>${symbol(family,X(x(p)),Y(y(p)),3.7)}</g>`);
        }
      } else if (forecasting) {
        const peak = Math.max(...points.map(p=>p.weight));
        for (const p of points) {
          const opacity = .08+.76*Math.sqrt(probability*p.weight/peak);
          parts.push(`<g class="pc-sample" opacity="${opacity}">${symbol(family,X(x(p)),Y(y(p)),3.3)}</g>`);
        }
      } else {
        const p = points[0];
        if (!location) parts.push(`<path class="pc-vector" d="M${X(0)} ${Y(0)}L${X(x(p))} ${Y(y(p))}"/>`);
        parts.push(`<g class="pc-preset">${symbol(family,X(x(p)),Y(y(p)),5.2)}</g>`);
      }
      parts.push("</g>");
    }
    if (actual) {
      const r = location ? lab.physics.ballRadius*k : 10;
      parts.push(`<g class="pc-actual" transform="translate(${X(x(actual))} ${Y(y(actual))})">
        <title>Actual ${names[actual.family]}</title><circle r="${r}"/>
        <path d="M0 ${-r-4}v4M0 ${r}v4M${-r-4} 0h4M${r} 0h4"/></g>`);
    }
    return `<figure class="pc-${location ? "location" : "movement"}">
      <figcaption>${title}</figcaption><svg viewBox="0 0 310 288" role="img"
      aria-label="${title} in inches, catcher's view. ${horizontal} increases to the right and ${vertical.toLowerCase()} upward. See the table for values.">
      ${parts.join("")}</svg></figure>`;
  }

  function coordinateCells(p) {
    return ["bend","lift","across","height"].map((key,i) =>
      `<td class="pc-${i < 2 ? "movement" : "location"}">${p ? key === "height" ? p.height.toFixed(1) : signed(p[key]) : "—"}</td>`).join("");
  }

  function table(groups, actual, cutoff, forecast, inGame, summaryLabel, palette) {
    const {symbol,series:seriesColor}=palette;
    const header = inGame ? '<th scope="col">Count</th><th scope="col">Usage</th><th scope="col">mph</th>' :
      forecast ? `<th scope="col">Prior</th><th scope="col">At <span>${cutoff} ms</span></th>` : '<th scope="col">mph</th>';
    const rows = groups.map(({family,points,count,probability,before}) => {
      const label = inGame ? `<span class="pc-long">${names[family]}</span><span class="pc-short">${family}</span>` : names[family];
      const start = `<th scope="row"><button type="button" data-key="${family}" aria-label="${names[family]}" aria-pressed="false" title="Highlight ${names[family].toLowerCase()}">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">${symbol(family,8,8,5)}</svg>${label}</button></th>`;
      // The coordinates describe this family's plotted samples, never a
      // pooled point across incompatible candidate pitches.
      const summary = {};
      if (points.length) {
        const weight = p => forecast ? p.weight : 1;
        const total = points.reduce((s,p)=>s+weight(p),0);
        for (const key of ["mph","bend","lift","across","height"])
          summary[key] = points.reduce((s,p)=>s+p[key]*weight(p),0)/total;
      }
      const usage = inGame ? (count ? Number((100*probability).toFixed(1))+"%" : "—") : percent(probability ?? 0);
      const share = inGame ? `<td class="pc-after">${usage}</td>` :
        `<td class="pc-after pc-forecast" style="--mass:${100*(probability ?? 0)}%">${usage}</td>`;
      const speed = `<td>${points.length ? summary.mph.toFixed(1) : "—"}</td>`;
      const numbers = inGame ? `<td>${count || "—"}</td>${share}${speed}` :
        forecast ? `<td>${percent(before)}</td>${share}` : speed;
      return `<tr data-family="${family}" style="--series:${seriesColor(family)}">${start}${numbers}${coordinateCells(points.length ? summary : null)}</tr>`;
    });
    if (actual) rows.push(`<tr class="pc-delivery"><th scope="row"><span aria-hidden="true">⊕</span> ${inGame ? "Now" : "Actual"}</th>
      ${forecast || inGame ? '<td colspan="2">'+names[actual.family]+'</td>' : ''}${!forecast ? '<td>'+actual.mph.toFixed(1)+'</td>' : ''}${coordinateCells(actual)}</tr>`);
    const caption = inGame ? summaryLabel+", with mean speed in mph and mean movement and location in inches" :
      forecast ? "Family probability and mean forecast coordinates in inches" : "Preset pitches in inches and miles per hour";
    return `<table aria-label="${caption}" class="${inGame ? "pc-game" : ""}">
      <thead><tr><th scope="col">${forecast || inGame ? "Pitch" : "Preset"}</th>${header}
      <th scope="col" class="pc-movement">Bend</th><th scope="col" class="pc-movement">Lift</th>
      <th scope="col" class="pc-location">Across</th><th scope="col" class="pc-location">Height</th>
      </tr></thead><tbody>${rows.join("")}</tbody></table>`;
  }

  let root, pinned, preview;
  function highlight() {
    for (const row of root.querySelectorAll("[data-family]")) {
      const family = row.dataset.family;
      const active = preview || pinned;
      row.classList.toggle("pc-selected", family===active);
      row.classList.toggle("pc-muted", !!active && family!==active);
      row.querySelector("button")?.setAttribute("aria-pressed", family===pinned);
    }
  }
  function chooseChart(name) {
    root.dataset.plot = name;
    for (const b of root.querySelectorAll("[data-plot]")) b.setAttribute("aria-pressed", b.dataset.plot===name);
  }
  function reset() {
    preview = pinned = null;
    if (root) { chooseChart("movement"); highlight(); }
  }
  function mount(el) {
    root = el;
    root.innerHTML = `<div class="pc-top"><strong>3B ← Catcher’s view → 1B</strong>
      <div class="seg" role="group" aria-label="Comparison plot">
        <button type="button" data-plot="movement">Movement</button><button type="button" data-plot="location">Plate location</button>
      </div></div><div class="pc-charts"></div><div class="pc-table"></div><p class="pc-note"></p>`;
    reset();
    root.onclick = e => {
      const plot = e.target.closest("button[data-plot]");
      if (plot) return chooseChart(plot.dataset.plot);
      const key = e.target.closest("[data-family]")?.dataset.family;
      if (key) {
        preview = null;
        pinned = pinned === key ? null : key;
        highlight();
      }
    };
    root.onpointerover = e => {
      if (e.pointerType !== "touch") {
        const key = e.target.closest("[data-family]")?.dataset.family;
        if (key !== preview) { preview = key; highlight(); }
      }
    };
    root.onpointerleave = root.onfocusout = () => { preview = null; highlight(); };
    root.onfocusin = e => {
      preview = e.target.dataset.key;
      highlight();
    };
  }
  // Chart marks can be pinned with a pointer without moving keyboard focus.
  if (typeof document !== "undefined") document.addEventListener("keydown", e => {
    if (e.key === "Escape" && root && !root.hidden && (preview || pinned)) {
      preview = pinned = null;
      highlight();
    }
  });
  function render(el, {actual, forecast, prior, cutoff, height, reference, series, numbers, families, period, pitcher, palette=lab.pitches}) {
    if (root !== el) mount(el);
    const inGame = Array.isArray(series);
    if (inGame) forecast = null;
    const delivery = actual && reachesPlate(actual) ? measure(actual) : null;
    const points = (inGame ? series : forecast ? forecast.paths : reference).map((p,i)=>
      reachesPlate(p) ? {...measure(p), number:numbers?.[i]??i+1} : {family:p.family,grounded:true,weight:p.weight});
    const keys=families??(inGame?[...new Set(points.map(p=>p.family))]:Object.keys(lab.physics.presets));
    if(!keys.includes(pinned))pinned=null;
    const groups = keys.map(family=>{
      const samples = points.filter(p=>p.family===family && (!forecast || p.weight>0));
      // Usage and type probabilities include dirt pitches. Neither chart has
      // a mid-plate measurement for them, so omit them from both averages.
      return {family, points:samples.filter(p=>!p.grounded), count:samples.length, before:family==="FF" ? prior : (1-prior)/2,
        probability:inGame ? samples.length / Math.max(points.length,1) : forecast?.familyWeights[family]};
    });
    const zone = lab.physics.zoneFor(height);
    root.querySelector(".pc-charts").innerHTML = [false,true].map(location =>
      chart(location,groups,delivery,zone,!!forecast,inGame,palette)).join("");
    const sample=period===""?"Current pitch only":`${points.length} ${points.length===1?"pitch":"pitches"} ${period??"so far"}`;
    const summaryLabel=inGame?`${pitcher??"Pitcher"} · ${sample}`:"";
    root.querySelector(".pc-table").innerHTML = table(groups,delivery,cutoff,forecast,inGame,summaryLabel,palette);
    const note = inGame ?
      summaryLabel+". Rows show average speed, movement and location by pitch type." +
      (delivery ? " The ring marks the current "+names[delivery.family].toLowerCase()+"." : "") +
      " The zone is for the current hitter." : (forecast ?
      "Points show possible pitches. Percentages give likelihood. Coordinates average each family’s plotted paths." :
      "Select a pitch name to highlight its preset.") +
      (delivery ? " The ring marks the actual "+names[delivery.family].toLowerCase()+"." : "") +
      " All distances are in inches. A pitch with positive lift can still drop.";
    const dirt = (actual && !delivery) || forecast?.groundProbability>0 || points.some(p=>p.grounded);
    root.querySelector(".pc-note").textContent = note +
      (actual && !delivery ? " The pitch hit the ground by mid-plate." : "") +
      (dirt ? " Plots and averages include only pitches airborne at mid-plate." : "");
    preview = null;
    highlight();
  }
  lab.compare = {render, reset};
})();
