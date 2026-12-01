// Use the displayed study table as the source for model IDs and scores.
const scores = new Map(Array.from(document.querySelectorAll("td[data-model]"), cell => [
  cell.dataset.model, Number.parseFloat(cell.textContent).toFixed(3)
]));

const spatialLayers = {
  C: ["GraphConv", "At each hour, two graph convolution layers combine each station’s features with features from neighboring stations."],
  D: ["DiffConv", "At each hour, two diffusion layers trace paths through the station graph to combine readings from connected stations."],
  A: ["GATConv", "At each hour, two graph-attention layers learn how much weight to give each neighboring station as they combine its features."]
};
const temporalLayers = {
  R: ["RNN", "For each station, a recurrent network reads the 20 hourly representations in order, updating its hidden state each hour."],
  L: ["LSTM", "For each station, an LSTM steps through the 20 hourly representations. Gates control what its memory keeps or forgets."],
  G: ["GRU", "For each station, a GRU steps through the 20 hourly representations. Its gates decide how much of the previous hidden state to carry forward."]
};
const inputs = {
  baseline: ["Use the observed features", "Pass each station’s reading and the temperature features to the spatial layers without adding a position code."],
  add: ["Add position features", "Project each reading into a feature vector. Add corresponding learned values for the hour’s place in the window, station connections and station degree. Append temperature features."],
  concat: ["Join position features", "Place each reading beside learned features for the hour’s place in the window, station connections and station degree. Append temperature features."]
};
const variants = {
  1: ["Baseline", "baseline", false],
  2: ["Add", "add", false],
  3: ["Concat", "concat", false],
  4: ["Add + attention", "add", true],
  5: ["Concat + attention", "concat", true]
};
const selectArchitecture = document.getElementById("architecture-select");

for (const code of Object.keys(spatialLayers)) {
  const group = document.createElement("optgroup");
  group.label = spatialLayers[code][0];
  for (const id of scores.keys()) {
    if (!id.startsWith(code)) continue;
    const temporal = temporalLayers[id[1]][0];
    const variant = variants[id.split("-")[1]][0];
    group.append(new Option(`${id} · ${spatialLayers[code][0]} + ${temporal} · ${variant}`, id));
  }
  selectArchitecture.append(group);
}

function showArchitecture() {
  const id = selectArchitecture.value;
  const [pair, number] = id.split("-");
  const [spatial, spatialDetail] = spatialLayers[pair[0]];
  const [temporal, temporalDetail] = temporalLayers[pair[1]];
  const [, input, hasAttention] = variants[number];
  const [encoding, encodingDetail] = inputs[input];
  const [readout, readoutDetail] = hasAttention
    ? ["Attend across stations and hours", "Four attention heads weight the station-hour states against one another. Average the resulting 20 states for each station."]
    : ["Keep the final hourly state", "Take each station’s last recurrent state as its summary for the forecast. This path skips the extra station-hour attention layer."];
  const baseline = pair + "-1";
  const score = scores.get(id);
  let result = `Test MAE ${score} · matched baseline for this layer pair.`;
  if (id !== baseline) {
    const baselineScore = scores.get(baseline);
    const change = (Number(score) / Number(baselineScore) - 1) * 100;
    const direction = change < 0 ? "lower" : "higher";
    result = `Test MAE ${score} · ${Math.abs(change).toFixed(1)}% ${direction} than ${baseline} (${baselineScore}).`;
  }

  document.getElementById("architecture-title").textContent = `${id} · ${spatial} + ${temporal}`;
  document.getElementById("architecture-encoding").textContent = encoding;
  document.getElementById("architecture-input-icon").setAttribute("href", "flow.svg#" + input);
  document.getElementById("architecture-encoding-detail").textContent = encodingDetail;
  document.getElementById("architecture-spatial").textContent = spatial + " · across stations";
  document.getElementById("architecture-spatial-detail").textContent = spatialDetail;
  document.getElementById("architecture-temporal").textContent = temporal + " · across hours";
  document.getElementById("architecture-temporal-detail").textContent = temporalDetail;
  document.getElementById("architecture-readout").textContent = readout;
  document.getElementById("architecture-readout-icon").setAttribute("href", "flow.svg#" + (hasAttention ? "attention" : "last"));
  document.getElementById("architecture-readout-detail").textContent = readoutDetail;
  document.getElementById("architecture-result").textContent = result;
}

selectArchitecture.value = "DL-5";
selectArchitecture.addEventListener("change", showArchitecture);
showArchitecture();
selectArchitecture.closest(".architecture-control").hidden = false;
