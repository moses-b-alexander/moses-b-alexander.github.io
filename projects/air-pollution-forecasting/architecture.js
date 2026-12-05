// Use the displayed study table as the source for model IDs and scores.
const scoreCells = document.querySelectorAll("td[data-model]");
const scores = new Map(Array.from(scoreCells, cell => [
  cell.dataset.model, Number.parseFloat(cell.textContent).toFixed(3)
]));

const spatialLayers = {
  C: ["GraphConv", "Average the projected features of a node’s immediate neighbors, then add a separate learned projection of the node itself."],
  D: ["DiffConv", "Propagate features one to four hops along graph edges in both directions. A learned linear map combines the results from each hop with the node’s own features."],
  A: ["GATConv", "Four attention heads score each node–neighbor pair. Each head applies softmax across the neighborhood, then sums the projected features with those weights."]
};
const temporalLayers = {
  R: ["RNN", "At each step, apply tanh to a learned linear combination of the current input and the previous hidden state."],
  L: ["LSTM", "Input and forget gates update a separate cell state. An output gate controls how much of that memory appears in the hidden state."],
  G: ["GRU", "A reset gate controls how much past information enters the candidate state. An update gate blends that candidate with the previous hidden state."]
};
const inputs = {
  baseline: ["Baseline input", "Use the reading and temperature features directly."],
  add: ["Add position features", "Sum the projected reading and learned embeddings for time step, adjacency and node degree."],
  concat: ["Concatenate position features", "Append the time-step, adjacency and degree embeddings as extra input channels."]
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
    ? ["Self-attention and pooling", "Four-head self-attention mixes all 720 node–hour states. Average the 20 outputs for each node."]
    : ["Final hidden state", "Use each node’s hidden state from the last time step."];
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
  document.getElementById("architecture-spatial").textContent = pair[0] + " · " + spatial;
  document.getElementById("architecture-spatial-detail").textContent = spatialDetail;
  document.getElementById("architecture-temporal").textContent = pair[1] + " · " + temporal;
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

for (const cell of scoreCells) {
  const id = cell.dataset.model;
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", `${cell.textContent.trim()} · View model ${id} setup`);
  button.setAttribute("aria-controls", "architecture-diagram");
  button.append(...cell.childNodes);
  cell.append(button);
  button.addEventListener("click", () => {
    selectArchitecture.value = id;
    showArchitecture();
    selectArchitecture.focus({ preventScroll: true });
    selectArchitecture.closest(".architecture-control").scrollIntoView({ block: "start" });
  });
}
document.getElementById("score-selection-hint").hidden = false;
