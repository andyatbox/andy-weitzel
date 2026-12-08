// Render the AW logo animation.
//
//   node motion/aw-logo/render.mjs video            -> out/AW-logo.mp4 (1920x1080, 60fps)
//   node motion/aw-logo/render.mjs stills 0.5 1.2   -> out/stills/t0.500.png, ...
//   node motion/aw-logo/render.mjs sheet            -> out/contact-sheet.png (from the MP4)
//
// The site doesn't use any of this: its landing draws the film live from
// scene.mjs (see web/player.mjs). The MP4 is for everywhere code can't run --
// social, decks, email -- and is rendered only when one is wanted.
//
// Frames are rendered on worker threads and piped to ffmpeg in order as raw
// 8-bit grey, so nothing but Node and ffmpeg is needed.

import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";
import { renderFrame, WIDTH, HEIGHT, FPS, FRAMES, DURATION } from "./scene.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "out");

function ffmpeg(args) {
  const p = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args], {
    stdio: ["pipe", "inherit", "inherit"],
  });
  const done = new Promise((res, rej) =>
    p.on("close", (c) => (c === 0 ? res() : rej(new Error(`ffmpeg exited ${c}`)))),
  );
  return { stdin: p.stdin, done };
}

const RAW_IN = ["-f", "rawvideo", "-pix_fmt", "gray", "-s", `${WIDTH}x${HEIGHT}`, "-r", String(FPS), "-i", "-"];

// The video is handed to x264 as finished 4:2:0 video-range YUV, so ffmpeg does
// no colour conversion of its own: its grey-to-YUV path writes V at 127, which
// tints white to (255, 253, 255). Here white is exactly Y 235 and black Y 16,
// with both chroma planes at 128 -- neutral, and 255/0 again on decode.
const Y_OF = new Uint8Array(256);
for (let v = 0; v < 256; v++) Y_OF[v] = Math.round(16 + (v * 219) / 255);
function toYuv420(grey) {
  const out = new Uint8Array((WIDTH * HEIGHT * 3) / 2);
  for (let i = 0; i < grey.length; i++) out[i] = Y_OF[grey[i]];
  out.fill(128, WIDTH * HEIGHT);
  return out;
}

async function video(file) {
  const enc = ffmpeg([
    "-f", "rawvideo", "-pix_fmt", "yuv420p", "-color_range", "tv",
    "-s", `${WIDTH}x${HEIGHT}`, "-r", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "slow", "-crf", "6", "-tune", "animation",
    // Colour tags go in as x264's own VUI flags. Set as ffmpeg output
    // options they make it convert the matrix, which rounds V to 127 again.
    "-x264-params", "colorprim=bt709:transfer=bt709:colormatrix=bt709:range=tv",
    "-movflags", "+faststart",
    file,
  ]);
  const started = Date.now();
  const n = Math.max(1, os.cpus().length - 1);
  const workers = Array.from({ length: n }, () => new Worker(fileURLToPath(import.meta.url)));
  const ready = new Map();
  let nextToSend = 0;
  let nextToWrite = 0;

  await new Promise((resolve, reject) => {
    const feed = (w) => {
      // Keep the reorder buffer bounded.
      if (nextToSend < FRAMES && nextToSend - nextToWrite < n * 4) w.postMessage(nextToSend++);
      else w.idle = true;
    };
    const flush = async () => {
      while (ready.has(nextToWrite)) {
        const buf = ready.get(nextToWrite);
        ready.delete(nextToWrite);
        nextToWrite++;
        if (!enc.stdin.write(buf)) await new Promise((r) => enc.stdin.once("drain", r));
        if (nextToWrite % 60 === 0) process.stdout.write(`\r${nextToWrite}/${FRAMES} frames`);
      }
      for (const w of workers) if (w.idle) { w.idle = false; feed(w); }
      if (nextToWrite === FRAMES) resolve();
    };
    let flushing = Promise.resolve();
    for (const w of workers) {
      w.on("message", ({ i, buf }) => {
        ready.set(i, buf);
        feed(w);
        flushing = flushing.then(flush);
      });
      w.on("error", reject);
      feed(w);
    }
  });
  enc.stdin.end();
  await enc.done;
  for (const w of workers) w.terminate();
  console.log(`\n${FRAMES} frames (${DURATION.toFixed(2)}s) in ${((Date.now() - started) / 1000).toFixed(1)}s -> ${file}`);
}

async function stills(times) {
  const dir = path.join(OUT, "stills");
  mkdirSync(dir, { recursive: true });
  for (const t of times) {
    const file = path.join(dir, `t${t.toFixed(3)}.png`);
    const enc = ffmpeg([...RAW_IN, "-frames:v", "1", file]);
    enc.stdin.end(renderFrame(t));
    await enc.done;
    console.log(file);
  }
}

// Contact sheet of the finished MP4: one frame every SHEET_STEP seconds.
async function sheet() {
  const step = 0.35;
  const frames = [];
  for (let t = 0.25; t < DURATION; t += step) frames.push(Math.round(t * FPS));
  const cols = 8;
  const rows = Math.ceil(frames.length / cols);
  const select = frames.map((f) => `eq(n\\,${f})`).join("+");
  const enc = ffmpeg([
    "-i", path.join(OUT, "AW-logo.mp4"),
    "-vf", `select='${select}',scale=320:180,pad=324:184:2:2:color=0xBBBBBB,tile=${cols}x${rows}:color=0xBBBBBB`,
    "-fps_mode", "passthrough", "-frames:v", "1",
    path.join(OUT, "contact-sheet.png"),
  ]);
  enc.stdin.end();
  await enc.done;
  console.log(`contact sheet: ${frames.length} frames, ${step}s apart, from ${frames[0] / FPS}s`);
}

if (!isMainThread) {
  parentPort.on("message", (i) => {
    const buf = toYuv420(renderFrame(i / FPS));
    parentPort.postMessage({ i, buf }, [buf.buffer]);
  });
} else {
  const [mode = "video", ...rest] = process.argv.slice(2);
  mkdirSync(OUT, { recursive: true });
  if (mode === "video") {
    await video(rest[0] ?? path.join(OUT, "AW-logo.mp4"));
  } else if (mode === "stills") await stills(rest.map(Number));
  else if (mode === "sheet") await sheet();
  else throw new Error(`unknown mode ${mode}`);
}
