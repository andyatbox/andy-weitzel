// The live page: plays the film, scrubs it, and tunes it.
//
// Every number under "Tune" is one of scene.mjs's own (TL for timings, P for
// the build's character), changed in place; retime() rebuilds what is worked
// out from them, so the film follows on the next frame. Tweaks are kept in
// this browser (localStorage) until Reset. "Copy settings" puts them on the
// clipboard as JSON, to paste back into scene.mjs's TL and P when they are
// right -- that file is still where the film is defined, and what the MP4 is
// rendered from.

import * as scene from "../scene.mjs";
import { createPlayer } from "./player.mjs";

const { TL, P, retime } = scene;
const $ = (id) => document.getElementById(id);
const STORE = "aw-logo-tune";

const DEFAULTS = {
  TL: structuredClone(TL),
  P: structuredClone(P),
  colours: { ink: "#000000", paper: "#ffffff" },
};
const colours = { ...DEFAULTS.colours };

// What can be tuned, with each slider's range.
const TIMING = [
  ["grows", "Drops appear (s, per shape L→R)"],
  ["growDur", "Drop grow", 0.05, 1.5],
  ["pourLead", "Pour starts before drop is full", 0, 0.3],
  ["scaleStart", "Scale up at", 0, 10],
  ["scaleDur", "Scale up for", 0.1, 3],
  ["liquidStart", "Liquid fill at", 0, 12],
  ["liquidDur", "Liquid fill for", 0.3, 3],
  ["pHold", "Hold parallelogram", 0, 5],
  ["straightenDur", "Straighten to 16:9", 0.1, 2],
  ["rectBeat", "Hold rectangle", 0, 2],
  ["pillDur", "Round into pill", 0.1, 2],
  ["hold", "Hold pill", 0, 6],
  ["tail", "White at the end", 0, 3],
];
const BUILD = [
  ["yDrop", "Drop distance from centre", 400, 1400],
  ["endRound", "End roundness", 0, 0.995],
  ["dropLen", "Leading drop length", 150, 900],
  ["overlap", "Drop/body overlap", 20, 400],
  ["meniscus", "Meniscus reach", 0, 2],
  ["headOmega", "Head spring stiffness", 6, 30],
  ["headZeta", "Head spring damping", 0.2, 0.99],
  ["bodyOmega", "Body spring stiffness", 6, 30],
  ["bodyZeta", "Body spring damping", 0.2, 0.99],
];

// --- restore saved tweaks -------------------------------------------------
// Only what differs from scene.mjs is kept, and laid over it on load, so an
// edit to the file itself still shows through everything not tweaked here.
function apply(saved) {
  Object.assign(TL, structuredClone(DEFAULTS.TL), structuredClone(saved.TL ?? {}));
  Object.assign(P, structuredClone(DEFAULTS.P), saved.P ?? {});
  Object.assign(colours, DEFAULTS.colours, saved.colours ?? {});
  retime();
}
try {
  const saved = JSON.parse(localStorage.getItem(STORE) || "null");
  if (saved) apply(saved);
} catch {}
const diff = (cur, def) =>
  Object.fromEntries(Object.entries(cur).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(def[k])));
function save() {
  const d = { TL: diff(TL, DEFAULTS.TL), P: diff(P, DEFAULTS.P), colours: diff(colours, DEFAULTS.colours) };
  if (Object.values(d).every((o) => !Object.keys(o).length)) localStorage.removeItem(STORE);
  else localStorage.setItem(STORE, JSON.stringify(d));
}

// --- player ---------------------------------------------------------------
let player;
try {
  player = createPlayer($("c"), colours);
} catch (e) {
  $("error").style.display = "grid";
  $("error").textContent = String(e.message || e);
  throw e;
}

let t = 0;
let playing = true;
let last = performance.now();

function setTime(v) {
  t = Math.min(Math.max(v, 0), scene.DURATION);
}

function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  if (playing) {
    t += dt * Number($("speed").value);
    if (t >= scene.DURATION) {
      if ($("loop").checked) t %= scene.DURATION;
      else { t = scene.DURATION; setPlaying(false); }
    }
  }
  player.draw(t);
  $("scrub").max = scene.DURATION;
  $("scrub").value = t;
  $("time").textContent = `${t.toFixed(2)} / ${scene.DURATION.toFixed(2)}s`;
  const r = player.frameRect();
  Object.assign($("frame").style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function setPlaying(v) {
  playing = v;
  $("play").textContent = v ? "Pause" : "Play";
  last = performance.now();
}
$("play").onclick = () => {
  if (!playing && t >= scene.DURATION) t = 0;
  setPlaying(!playing);
};
$("scrub").oninput = (e) => {
  setPlaying(false);
  setTime(Number(e.target.value));
};
$("showFrame").onchange = (e) => document.body.classList.toggle("show-frame", e.target.checked);
$("tune").onclick = () => document.body.classList.toggle("tuning");

addEventListener("keydown", (e) => {
  if (e.target.closest("input, select, textarea")) return;
  if (e.key === " ") { e.preventDefault(); $("play").click(); }
  else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
    setPlaying(false);
    const step = (e.shiftKey ? 1 : 1 / 60) * (e.key === "ArrowRight" ? 1 : -1);
    setTime(Math.round((t + step) * 60) / 60);
  } else if (e.key === "Home") setTime(0);
});

// --- jump-to chips: the film's moments, worked out from TL ---------------
function moments() {
  const solid = TL.liquidStart + TL.liquidDur;
  const straighten = solid + TL.pHold;
  const pill = straighten + TL.straightenDur + TL.rectBeat;
  const fwd = pill + TL.pillDur;
  return [
    ["Drops", Math.min(...TL.grows)],
    ["Pour", Math.min(...TL.grows) + Math.max(0, TL.growDur - TL.pourLead)],
    ["Built", TL.scaleStart - 0.3],
    ["Scale", TL.scaleStart],
    ["Liquid", TL.liquidStart],
    ["Parallelogram", solid + 0.2],
    ["16:9", straighten],
    ["Pill", pill],
    ["Reverse", fwd + TL.hold],
  ];
}
function renderChips() {
  const box = $("chips");
  box.replaceChildren();
  for (const [name, at] of moments()) {
    const b = document.createElement("button");
    b.textContent = name;
    b.onclick = () => { setTime(at); };
    box.append(b);
  }
}

// --- tuning panel ---------------------------------------------------------
function changed() {
  retime();
  setTime(t);
  renderChips();
  save();
}

function numberRow(obj, key, label, min, max) {
  const row = document.createElement("div");
  row.className = "row";
  const name = document.createElement("span");
  name.textContent = label;
  name.title = key;
  const range = document.createElement("input");
  range.type = "range";
  Object.assign(range, { min, max, step: (max - min) / 500 });
  const num = document.createElement("input");
  num.type = "number";
  num.step = "any";
  const sync = () => { range.value = obj[key]; num.value = +obj[key].toFixed(3); };
  range.oninput = () => { obj[key] = Number(range.value); num.value = +obj[key].toFixed(3); changed(); };
  num.onchange = () => { if (Number.isFinite(+num.value)) { obj[key] = Number(num.value); range.value = obj[key]; changed(); } };
  sync();
  row.append(name, range, num);
  row.sync = sync;
  return row;
}

function listRow(obj, key, label) {
  const row = document.createElement("div");
  row.className = "row wide";
  const name = document.createElement("span");
  name.textContent = label;
  name.title = key;
  const input = document.createElement("input");
  input.type = "text";
  const sync = () => { input.value = obj[key].join(", "); };
  input.onchange = () => {
    const v = input.value.split(",").map(Number);
    if (v.length === 5 && v.every(Number.isFinite)) { obj[key] = v; changed(); }
    else sync();
  };
  sync();
  row.append(name, input);
  row.sync = sync;
  return row;
}

function colourRow(key, label) {
  const row = document.createElement("div");
  row.className = "row wide";
  const name = document.createElement("span");
  name.textContent = label;
  const input = document.createElement("input");
  input.type = "color";
  const sync = () => { input.value = colours[key]; };
  input.oninput = () => { colours[key] = input.value; player.setColours(colours); save(); };
  sync();
  row.append(name, input);
  row.sync = sync;
  return row;
}

const rows = [];
function buildPanel() {
  const panel = $("panel");
  const h = (text) => { const e = document.createElement("h2"); e.textContent = text; panel.append(e); };
  h("Timing");
  for (const [key, label, min, max] of TIMING) {
    const row = Array.isArray(TL[key]) ? listRow(TL, key, label) : numberRow(TL, key, label, min, max);
    rows.push(row);
    panel.append(row);
  }
  const note = document.createElement("p");
  note.className = "note";
  note.textContent = "Times are absolute: moving one phase later doesn't move the ones after it.";
  panel.append(note);
  h("Build");
  for (const [key, label, min, max] of BUILD) {
    const row = numberRow(P, key, label, min, max);
    rows.push(row);
    panel.append(row);
  }
  h("Colour");
  for (const [key, label] of [["ink", "Ink"], ["paper", "Paper"]]) {
    const row = colourRow(key, label);
    rows.push(row);
    panel.append(row);
  }
  const actions = document.createElement("div");
  actions.className = "actions";
  const copy = document.createElement("button");
  copy.textContent = "Copy settings";
  copy.onclick = async () => {
    await navigator.clipboard.writeText(JSON.stringify({ TL, P, colours }, null, 2));
    copy.textContent = "Copied";
    setTimeout(() => (copy.textContent = "Copy settings"), 1200);
  };
  const reset = document.createElement("button");
  reset.textContent = "Reset";
  reset.onclick = () => {
    localStorage.removeItem(STORE);
    apply(DEFAULTS);
    player.setColours(colours);
    rows.forEach((r) => r.sync());
    changed();
  };
  actions.append(copy, reset);
  panel.append(actions);
}

player.setColours(colours);
buildPanel();
renderChips();
