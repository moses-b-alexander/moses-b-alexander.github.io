(() => {
  "use strict";

  const get = id => document.getElementById(id);
  const status = get("play-status");
  if (!window.footballPlayback) {
    status.textContent = "The play catalog could not be loaded. Reload the page to try again.";
    return;
  }
  const assetBase = document.currentScript.src;
  const { plays, field, samplesPerModel, fps, frames, sampleVersion } = window.footballPlayback;
  const playSelect = get("play-select");
  const sampleSelect = get("sample-select");
  const followSelect = get("follow-player");
  const modelButtons = [get("model-yardage"), get("model-role")];
  const frameInput = get("frame");
  const recordedFrame = get("recorded-frame");
  const releaseMarkers = document.querySelectorAll(".release-scale button");
  const playButtons = [get("play-pause"), get("recorded-toggle")];
  const recordedDetails = get("recorded-play");
  const recordedStatus = get("recorded-status");
  const roleNames = {
    QB: "Quarterback", RB: "Running Back", WR: "Wide Receiver",
    TE: "Tight End", OL: "Offensive Lineman", DL: "Defensive Lineman",
    LB: "Linebacker", DB: "Defensive Back",
  };
  const modelDescriptions = [
    "During training, the yardage model gave a higher reward to recorded plays that gained more yards.",
    "During training, the model rewarded movement and spacing typical of each player’s role. For example, it considered how far a lineman traveled and how his distance to the nearest opposing lineman changed.",
  ];
  const loads = new Map();
  let playVersion = 0;
  let data = null;
  let model = 0;
  let roster = [];
  let recordingState = "idle";
  let animation = null;

  function svg(tag, attrs = {}) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
    return node;
  }

  function marker(role, r) {
    if (role === "DB" || role === "LB") return svg("circle", { r });
    if (role === "OL" || role === "DL") {
      return svg("rect", { x: -r, y: -r, width: 2 * r, height: 2 * r });
    }
    if (role === "QB") {
      return svg("polygon", { points: `0,${-1.3*r} ${1.15*r},0 0,${1.3*r} ${-1.15*r},0` });
    }
    return svg("polygon", { points: `0,${-1.25*r} ${1.2*r},${r} ${-1.2*r},${r}` });
  }

  const legend = get("role-legend");
  for (const group of [["DB", "LB"], ["DL", "OL"], ["WR", "TE", "RB"], ["QB"]]) {
    const item = document.createElement(legend.matches("ul, ol") ? "li" : "span");
    item.className = "role-key";
    const icon = svg("svg", { viewBox: "-8 -8 16 16", width: 16, height: 16,
      fill: "currentColor", "aria-hidden": "true" });
    icon.append(marker(group[0], 4.5));
    item.append(icon);
    const labels = document.createElement("span");
    group.forEach((role, index) => {
      if (index > 0) labels.append(" / ");
      const abbr = document.createElement("abbr");
      abbr.title = roleNames[role];
      abbr.textContent = role;
      abbr.setAttribute("aria-label", roleNames[role]);
      labels.append(abbr);
    });
    item.append(labels);
    legend.append(item);
  }

  function createBoard(board) {
    board.setAttribute("viewBox", `0 0 ${field.w} ${field.h}`);
    if (!board.querySelector("image, use")) {
      board.append(svg("image", { href: new URL("field.svg", assetBase).href,
        width: field.w, height: field.h, "aria-hidden": "true" }));
    }
    const trails = svg("g", { "aria-hidden": "true" });
    const markers = svg("g");
    board.append(trails, markers);
    return { trails, markers, players: [] };
  }
  const generated = createBoard(get("field-svg"));
  const recorded = createBoard(get("recorded-field"));
  playSelect.replaceChildren(...plays.map(p => new Option(p.label, p.id)));
  sampleSelect.replaceChildren(...Array.from({ length: samplesPerModel }, (_, i) =>
    new Option(`Sample ${i + 1}`, i)));
  for (const input of [frameInput, recordedFrame]) {
    input.min = 1;
    input.max = frames;
    input.step = 1;
    input.value = 1;
  }
  followSelect.replaceChildren(new Option("All players", ""));

  function loadPlay(id) {
    const store = window.footballPlayData_3s;
    const path = `plays_3s/${id}.js?v=${sampleVersion}`;
    if (store[id]) return Promise.resolve(store[id]);
    if (!loads.has(path)) {
      const script = document.createElement("script");
      script.src = new URL(path, assetBase).href;
      const pending = new Promise((resolve, reject) => {
        script.onload = () => {
          if (store[id]) resolve(store[id]);
          else reject(new Error("Play data missing"));
        };
        script.onerror = () => reject(new Error("Play file could not be loaded"));
      }).finally(() => { script.remove(); loads.delete(path); });
      loads.set(path, pending);
      document.head.append(script);
    }
    return loads.get(path);
  }

  function decode(encoded, size) {
    const raw = atob(encoded);
    if (raw.length !== size * 2) throw new Error("Coordinate count does not match the catalog");
    const values = new Int16Array(size);
    for (let i = 0; i < size; i++) {
      values[i] = raw.charCodeAt(2 * i) | (raw.charCodeAt(2 * i + 1) << 8);
    }
    return values;
  }

  function setRoster(roles, sides) {
    const previous = followSelect.value;
    followSelect.replaceChildren(new Option("All players", ""));
    const counts = new Map();
    roster = roles.map((role, index) => {
      const side = sides[index];
      const key = `${side}-${role}`;
      const ordinal = (counts.get(key) || 0) + 1;
      counts.set(key, ordinal);
      const playerKey = `${key}-${ordinal}`;
      const name = `${side === "offense" ? "Offense" : "Defense"} · ${roleNames[role]} ${ordinal}`;
      followSelect.add(new Option(name, playerKey));
      return { key: playerKey, name, side, role };
    });
    if (roster.some(p => p.key === previous)) followSelect.value = previous;
  }

  function clearBoard(board) {
    board.trails.replaceChildren();
    board.markers.replaceChildren();
    board.players = [];
  }

  function buildPlayers(board) {
    board.players = roster.map(({ key, name, role, side }) => {
      const trail = svg("path", { class: `player-trail ${side}`, fill: "none",
        "stroke-linejoin": "round", "stroke-linecap": "round" });
      const dot = svg("g", { class: `player-marker ${side}`, role: "img", "aria-label": name });
      const title = svg("title");
      title.textContent = name;
      dot.append(title);
      const shape = marker(role, field.radius);
      if (side === "defense") {
        // Separate the ring from adjacent players and yard lines.
        const halo = shape.cloneNode(false);
        halo.setAttribute("class", "marker-halo");
        dot.append(halo);
      }
      dot.append(shape);
      return { key, trail, dot, points: [], commands: [] };
    });
    board.trails.replaceChildren(...board.players.map(p => p.trail));
    board.markers.replaceChildren(...board.players.map(p => p.dot));
  }

  function setPoints(board, values, start, mask) {
    if (!board.players.length) buildPlayers(board);
    const count = board.players.length;
    board.players.forEach((player, slot) => {
      player.points = Array.from({ length: frames }, (_, t) => {
        const sample = t * count + slot;
        if (mask && !mask[sample]) return null;
        const i = start + sample * 2;
        const x = (values[i] / 100 - field.x[0]) * field.w / (field.x[1] - field.x[0]);
        const y = (values[i + 1] / 100 - field.y[1]) * field.h / (field.y[0] - field.y[1]);
        return `${x.toFixed(3)},${y.toFixed(3)}`;
      });
      player.commands = player.points.map((point, t) =>
        point ? (player.points[t - 1] ? "L" : "M") + point : "");
    });
  }

  function updatePoints() {
    if (!data) return;
    const start = Number(sampleSelect.value) * frames * roster.length * 2;
    setPoints(generated, data[model], start);
    paint();
  }

  function paintBoard(board, frame) {
    const selected = followSelect.value;
    for (const { key, trail, dot, points, commands } of board.players) {
      const active = !selected || selected === key;
      trail.setAttribute("d", commands.slice(0, frame).join(""));
      trail.setAttribute("opacity", active ? "1" : ".17");
      trail.setAttribute("stroke-width", selected === key ? "2.1" : "1.25");
      dot.setAttribute("opacity", active ? "1" : ".30");
      const point = points[frame - 1];
      dot.setAttribute("visibility", point ? "visible" : "hidden");
      if (point) dot.setAttribute("transform", `translate(${point})`);
    }
  }

  function paint() {
    const frame = Number(frameInput.value);
    const seconds = (frame / fps).toFixed(2);
    const label = `Frame ${frame} of ${frames} · ${seconds} s`;
    recordedFrame.value = frame;
    get("frame-label").textContent = label;
    get("recorded-time").textContent = label;
    for (const input of [frameInput, recordedFrame]) {
      input.setAttribute("aria-valuetext", `Frame ${frame} of ${frames}, ${seconds} seconds`);
    }
    paintBoard(generated, frame);
    if (recordedDetails.open) paintBoard(recorded, frame);
  }

  function syncControls() {
    const hasRecording = recordingState === "ready";
    sampleSelect.disabled = !data;
    followSelect.disabled = !data && !hasRecording;
    frameInput.disabled = !data && !hasRecording;
    playButtons[0].disabled = frameInput.disabled;
    recordedFrame.disabled = !hasRecording;
    playButtons[1].disabled = !hasRecording;
  }

  function setPlaying(playing) {
    for (const button of playButtons) {
      button.textContent = playing ? "Pause" : "Play";
      button.setAttribute("aria-label", playing ? "Pause animation" : "Play animation");
    }
  }

  function stop() {
    if (animation !== null) cancelAnimationFrame(animation);
    animation = null;
    setPlaying(false);
  }

  function seek(frame) {
    stop();
    frameInput.value = frame;
    paint();
  }

  function togglePlay() {
    if (animation !== null) { stop(); return; }
    if (!data && recordingState !== "ready") return;
    if (Number(frameInput.value) >= frames) frameInput.value = 1;
    const first = Number(frameInput.value);
    const start = performance.now();
    setPlaying(true);
    paint();
    function tick(now) {
      const next = Math.min(frames, first + Math.floor((now - start) * fps / 1000));
      if (next !== Number(frameInput.value)) { frameInput.value = next; paint(); }
      if (next === frames) stop();
      else animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }

  function chooseModel(i) {
    if (i !== model) seek(1);
    model = i;
    modelButtons.forEach((button, n) => button.setAttribute("aria-pressed", String(n === i)));
    get("model-description").textContent = modelDescriptions[i];
    updatePoints();
  }

  async function loadRecording() {
    if (!recordedDetails.open || !roster.length || recordingState !== "idle") return;
    const version = playVersion;
    recordingState = "loading";
    recordedStatus.textContent = "Loading recorded player tracking…";
    try {
      const { coords, mask } = await window.footballRecording.load(playSelect.value);
      if (version !== playVersion) return;
      const count = frames * roster.length;
      if (!(coords instanceof Int16Array) || coords.length !== count * 2 ||
          !(mask instanceof Uint8Array) || mask.length !== count) {
        throw new Error("Recording dimensions do not match the selected play");
      }
      setPoints(recorded, coords, 0, mask);
      recordingState = "ready";
      const gaps = mask.reduce((total, observed) => total + (observed === 0), 0);
      recordedStatus.textContent = gaps
        ? `The camera missed ${gaps} player ${gaps === 1 ? "measurement" : "measurements"}. Trails break at those gaps.`
        : "";
      paint();
    } catch {
      if (version !== playVersion) return;
      recordingState = "failed";
      clearBoard(recorded);
      const retry = document.createElement("button");
      retry.type = "button";
      retry.textContent = "Retry recording";
      retry.addEventListener("click", () => {
        recordingState = "idle";
        loadRecording();
      });
      recordedStatus.replaceChildren("The recorded tracking could not be loaded. ", retry);
    }
    syncControls();
  }

  async function choosePlay() {
    const version = ++playVersion;
    const play = plays.find(p => p.id === playSelect.value);
    data = null;
    roster = [];
    recordingState = "idle";
    recordedStatus.textContent = "";
    clearBoard(recorded);
    clearBoard(generated);
    seek(1);
    syncControls();
    get("play-context").textContent = play.context;
    get("play-description").textContent = play.description;
    const sinceSnap = play.releaseSeconds.toFixed(2);
    const releaseNote = `Tom Brady released the pass ${sinceSnap} seconds after the snap.`;
    get("play-note").textContent = [releaseNote, play.trackingNote].filter(Boolean).join(" ");
    // Frame 1 is one sampling interval after the anchor, which precedes the snap.
    const releaseFrame = (play.snapOffsetSeconds + play.releaseSeconds) * fps;
    const releasePosition = (releaseFrame - 1) / (frames - 1);
    const nearestFrame = Math.round(releaseFrame);
    for (const marker of releaseMarkers) {
      marker.style.left = `${releasePosition * 100}%`;
      marker.value = nearestFrame;
      marker.labels[0].textContent = `${marker.title} · ${sinceSnap} s after the snap (nearest frame ${nearestFrame})`;
      marker.disabled = false;
    }
    status.textContent = "Loading generated paths…";
    try {
      const { draws, roles, sides } = await loadPlay(play.id);
      if (version !== playVersion) return;
      if (roles.length === 0 || roles.length !== sides.length ||
          roles.some(r => !Object.hasOwn(roleNames, r)) ||
          sides.some(s => s !== "offense" && s !== "defense")) {
        throw new Error("Play roster contains an unknown player role or team side");
      }
      setRoster(roles, sides);
      loadRecording();
      if (draws.length !== modelButtons.length) throw new Error("Expected paths from both models");
      const size = samplesPerModel * frames * roles.length * 2;
      data = draws.map(d => decode(d, size));
      updatePoints();
      status.textContent = "";
    } catch {
      if (version !== playVersion) return;
      data = null;
      clearBoard(generated);
      status.textContent = "These paths could not be loaded. Choose another play or reload the page to retry.";
      if (!roster.length) recordedStatus.textContent = "The player list for this recording could not be loaded.";
    }
    syncControls();
  }

  modelButtons.forEach((button, idx) => button.addEventListener("click", () => chooseModel(idx)));
  playSelect.addEventListener("change", choosePlay);
  sampleSelect.addEventListener("change", updatePoints);
  followSelect.addEventListener("change", paint);
  for (const input of [frameInput, recordedFrame]) {
    input.addEventListener("input", () => seek(input.value));
  }
  for (const marker of releaseMarkers) {
    marker.addEventListener("click", () => seek(marker.value));
  }
  for (const button of playButtons) button.addEventListener("click", togglePlay);
  recordedDetails.addEventListener("toggle", () => {
    if (recordedDetails.open) { loadRecording(); paint(); }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
  chooseModel(0);
  choosePlay();
})();
