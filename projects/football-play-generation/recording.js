// Hudl StatsBomb American Football Open Data. Only the game identifiers, file
// hashes and timestamps of the last fully observed pre-snap frame are stored here.
(() => {
  "use strict";

  const source = "https://raw.githubusercontent.com/hudl/amf-open-data/0ef19db20d768f34ad0e260c9c19b85c30ab8984/data/tracking/";
  const games = [
    ["SB_tracking_20181230_NYJ_NE.json.gz", "2018_17_NYJ_NE", "beb64a5a4f7a87146216f1ae1bb6e7b353dc59a8ffdbb1262a1717985629bbb1"],
    ["SB_tracking_20190113_LAC_NE.json.gz", "2018_19_LAC_NE", "0c86b228bc7d95e92850dc84a690348d66878f3e9ec1c45f37a02c38548c63ef"],
    ["SB_tracking_20190120_NE_KC.json.gz", "2018_20_NE_KC", "3a9d8ce1db136742f7c01619e67f2abbddb40ca84fd9d9df3ef5a090f219a91b"]
  ];
  // Timestamps are in the source camera's microseconds.
  const plays = new Map(Object.entries({
    "ccf3986c-d71c-42bc-866f-e86913a259ea": [0, 606966666],
    "10b42d12-424e-4e42-a0ad-bc89f520c3a3": [0, 707566666],
    "5fd5cf02-127c-47e0-80d6-4948af041e6e": [0, 78533333],
    "580376ec-a679-4144-888d-447f7664eb7e": [1, 8833333],
    "22804331-0612-4f2a-9a00-d69d708fee99": [1, 38900000],
    "0f898609-8990-4ed0-976c-b3e1a55e4c5e": [1, 1054966666],
    "e2f26046-1839-402b-b48c-9774323a03a6": [2, 242166666],
    "35792946-3ba3-46a7-983f-20ba2fbd3d96": [2, 312366666]
  }));
  const cached = new Map();
  const localFiles = new Map();
  const halfWidth = 80 / 3;
  const players = 22;

  function roundEven(value) {
    const lower = Math.floor(value);
    return value - lower === 0.5 && lower % 2 === 0 ? lower : Math.round(value);
  }

  function sample(play, anchor) {
    const { fps, frames } = window.footballPlayback;
    const fieldXY = step => play.offense_left_to_right
      ? [step.x, step.y - halfWidth] : [100 - step.x, halfWidth - step.y];
    const tracks = [];
    for (const track of play.tracks) {
      const start = track.steps.find(step => step.timestamp === anchor);
      if (!start || !Number.isFinite(start.time_since_snap) || start.time_since_snap >= 0 ||
          !Number.isFinite(start.x) || !Number.isFinite(start.y)) {
        throw new Error("The camera roster differs from the verified snap.");
      }
      // Match the native model's stable slot ordering at the anchor.
      tracks.push({
        start: fieldXY(start),
        offense: track.team_id === play.play_offense_team_id,
        id: track.player.player_id,
        steps: track.steps
      });
    }
    tracks.sort((a, b) => a.offense - b.offense || a.start[0] - b.start[0] ||
      a.start[1] - b.start[1] || a.id - b.id);
    if (tracks.length !== players || tracks.filter(track => track.offense).length !== players / 2 ||
        new Set(tracks.map(track => track.id)).size !== players) {
      throw new Error("The recording is missing a player at the snap.");
    }
    const coords = new Int16Array(frames * players * 2);
    const mask = new Uint8Array(frames * players);
    tracks.forEach((track, slot) => {
      const measurements = new Array(frames);
      for (const step of track.steps) {
        if (step.timestamp <= anchor || !Number.isFinite(step.x) || !Number.isFinite(step.y)) continue;
        const index = roundEven((step.timestamp - anchor) * fps / 1e6) - 1;
        if (index >= 0 && index < frames) measurements[index] = fieldXY(step);
      }
      let last = track.start;
      for (let t = 0; t < frames; t++) {
        const i = t * players + slot;
        if (measurements[t]) {
          last = measurements[t];
          mask[i] = 1;
        }
        coords[i * 2] = roundEven(last[0] * 100);
        coords[i * 2 + 1] = roundEven(last[1] * 100);
      }
    });
    return { coords, mask };
  }

  async function download(filename) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const response = await fetch(source + filename, { signal: AbortSignal.timeout(45000) });
        if (!response.ok) throw new Error("The tracking source returned HTTP " + response.status + ".");
        return await response.arrayBuffer();
      } catch (error) {
        if (attempt === 1) throw error;
      }
    }
  }

  async function readGame(index) {
    const [filename, gameId, expectedHash] = games[index];
    const bytes = localFiles.has(filename)
      ? await localFiles.get(filename).arrayBuffer() : await download(filename);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    const hex = Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
    if (hex !== expectedHash) throw new Error("The tracking file differs from the verified source.");

    // This pinned file uses one play_uuid object at the start of each play.
    // Keep at most a single decompressed play in memory as the game passes through.
    const wanted = new Map([...plays].filter(([, entry]) => entry[0] === index));
    const found = new Map();
    const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))
      .pipeThrough(new TextDecoderStream()).getReader();
    const marker = /\{"play_uuid": "([\da-f-]{36})"/g;
    let buffer = "";
    let current;
    function consume(text) {
      if (!current) {
        const header = JSON.parse(text.replace(/,\s*"plays"\s*:\s*\[\s*$/, "}"));
        if (header.nfl_game_id !== gameId || header.frequency !== window.footballPlayback.fps ||
            header.units !== "yards") throw new Error("Unexpected tracking game, units or frame rate.");
      } else if (wanted.has(current)) {
        // The source exporter permits nonfinite bare numbers in tracking gaps.
        const safe = text.replace(/"(?:[^"\\]|\\.)*"|-?Infinity|\bNaN\b/g,
          token => token[0] === '"' ? token : "null");
        const play = JSON.parse(safe.replace(/,\s*$/, ""));
        if (play.play_uuid !== current) throw new Error("Unexpected recording identifier.");
        found.set(current, sample(play, wanted.get(current)[1]));
      }
    }
    try {
      while (found.size < wanted.size) {
        const { value, done } = await reader.read();
        if (done) {
          consume(buffer.replace(/\]\s*\}\s*$/, ""));
          break;
        }
        // Recheck the last 64 characters for a marker spanning two chunks.
        marker.lastIndex = Math.max(current ? 1 : 0, buffer.length - 64);
        buffer += value;
        let next;
        while ((next = marker.exec(buffer))) {
          consume(buffer.slice(0, next.index));
          buffer = buffer.slice(next.index);
          current = next[1];
          marker.lastIndex = next[0].length;
        }
      }
    } finally {
      await reader.cancel();
    }
    if (found.size !== wanted.size) throw new Error("A saved play is missing from the recording.");
    return found;
  }

  async function load(id) {
    if (!plays.has(id)) throw new Error("Unknown recorded play.");
    const [index] = plays.get(id);
    if (!cached.has(index)) {
      const pending = readGame(index).catch(error => {
        if (cached.get(index) === pending) cached.delete(index);
        throw error;
      });
      cached.set(index, pending);
    }
    return (await cached.get(index)).get(id);
  }

  // Optional offline source for a copy obtained directly from Hudl. The filename
  // and the same SHA-256 check apply, including when opening the site via file://.
  function useFile(file) {
    const index = games.findIndex(([filename]) => file.name === filename);
    if (index < 0 || typeof file.arrayBuffer !== "function") throw new Error("Unknown game file.");
    localFiles.set(file.name, file);
    cached.delete(index);
  }

  window.footballRecording = Object.freeze({ load, useFile });
})();
