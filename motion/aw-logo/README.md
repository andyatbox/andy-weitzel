# AW logo animation

A 16:9 motion piece built from the storyboard `AW-storyboard.pdf` (9 pages).
It plays on the site's landing (components/AgentIntro.tsx) **live**: the
landing imports `web/player.mjs` and draws each frame on a canvas, and reads
its cues straight from `CUES` in `scene.mjs` -- when the reel starts
(`reelOn`, as the mark starts to scale up) and stops (`reelOff`, as it starts
to scale back down), and `fade`, the scale's duration, which the tint over
the reel eases across. The pill's hold (`holdStart` / `holdEnd`) is
stretched on the site to the reel's own length, so `TL.hold` there is only a
fallback. So a change to `TL` or `P` here is on the site at the
next reload; nothing needs rendering. The MP4 below is only for places code
can't run (social, decks, email), and `render.mjs` writes nothing into the
site.

- `out/AW-logo.mp4`: 1920x1080, 60fps, H.264 (rendered at older timings; re-render for the current ones). Pure black on pure white.
- `out/key-frames.png` and `out/stills/`: the storyboard's moments, rendered straight from the scene.
- `out/contact-sheet.png`: the finished MP4, one frame every 0.35s.

Re-render (Node and ffmpeg only, about 20s):

    node motion/aw-logo/render.mjs video
    node motion/aw-logo/render.mjs sheet
    node motion/aw-logo/render.mjs stills 0.5 2.5 4.3   # any times, in seconds

## Live, in the browser (web/)

The same film, drawn live in WebGL from the same `scene.mjs`: no video, sharp
at any size, and every number tunable while it plays. It needs a static
server (browsers won't load modules from a file:// page):

    python3 -m http.server 4173 --directory motion/aw-logo

then open http://localhost:4173/web/ (in the desktop app, the
`aw-logo-web` entry in `.claude/launch.json` starts it).

- **Play, scrub, step**: Space plays and pauses, the arrow keys step a frame
  (Shift: a second), and the chips jump to each phase. Speed and loop are in
  the bar; "16:9 frame" outlines the film's own frame inside the window.
- **Tune** opens the panel: every timing in `TL`, the build's character in
  `P` (drop position, roundness, the leading drop, the meniscus, both
  springs), and ink and paper colours. Changes apply on the next frame and
  are kept in this browser until Reset. **Copy settings** puts them on the
  clipboard as JSON; paste the numbers back into `TL` and `P` in
  `scene.mjs` to make them the film's, and the MP4 follows on its next render.
- **How**: each frame, `frameScene(t)` describes what is on screen as data
  (polygons and their rounding, the liquid's fronts, the parallelogram or
  pill), `web/player.mjs` packs it into a small float texture, and one
  fragment shader evaluates the same distance field the rasteriser does.
  Checked against the rasteriser at 1920x1080: the two agree to within a few
  antialiased corner pixels. `createPlayer(canvas, { ink, paper })` and
  `draw(seconds)` are all a page needs -- which is how the site's landing
  uses it -- and `dispose()` frees its GPU objects.
- Times in `TL` are absolute, so moving one phase later does not move the
  ones after it.

## What happens when

| time | storyboard | |
|---|---|---|
| 0.10-0.50s | pages 1-3 | five round drops grow from nothing, about 100px in from the top and bottom edges, each on its own stripe's line -- and each starts to pour the moment it is full (`pourLead`), so no drop ever sits still as a circle |
| 0.16-1.44s | pages 1-3 | each drop pours along its line into its shape: the middle stripe, then the pair either side of it, then the two triangles |
| 1.44-2.40s | page 3 | hold |
| 2.40-3.30s | page 4 | scale up, interpolated in log space so the zoom reads evenly |
| 3.30-4.00s | page 4 | hold |
| 4.00-4.95s | page 4 to 5 | liquid fill: each gap bridges at its middle and the two menisci run out to the edges, left to right |
| 5.00-5.16s | page 5 | a beat on the parallelogram |
| 5.16-5.31s | | its sides snap up: a 16:9 rectangle of the same height |
| 5.35-5.80s | | its corners round off into a pill |
| 5.80-11.60s | | hold on the pill |
| 11.60-17.43s | pages 6-9 | the same timeline played backwards (pill, rectangle, parallelogram, the stripes, the drops), to an empty frame |

Every number lives in `scene.mjs`. `TL` holds the timings. The springs
(`makeSpring`, `OMEGA`; `springBody` for the softer one) set the elastic
arrivals; `R_END`, `L_DROP` and `K_DROP` set how liquid they are, and
`Y_DROP` where the drops sit. `A_RECT` and `pillEase` set the rectangle and pill. `LAMBDA`, `FRONT_DUR` and
`frontEase` set the liquid.

## Notes

- The geometry is the storyboard's, read from the PDF's own vector paths, not
  `components/LogoMark.tsx`. Its gaps are a little wider than the site's mark:
  a 172px pitch at page-3 size, against 162px.
- Nothing in the build moves sideways. Each shape is its own stripe cut at
  each end by a line at a fixed angle (the mark's top or bottom, or a side of
  the parallelogram), and only those cuts move, only along the stripe. So
  every edge keeps its angle and every move runs down a stripe's own line.
- That rules out the storyboard's left-to-right order: keeping a half-built
  mark centred meant sliding the whole group sideways as it grew. The order
  is centre-out instead (the middle stripe, then the pair either side of it,
  then the two triangles), and each pair is the other's 180-degree turn,
  arriving at the same moment from opposite ends of the frame. Whatever has
  arrived is centred without anything moving to keep it there.
- Nothing comes in from off the frame. Each shape starts as a drop: a circle
  as wide as its stripe, centred on the stripe's line near the edge it pours
  from. It is the shape itself with its head and tail carried to the same
  point (`DROPS`, `deltaTo`), so the drop growing (scaled about its centre,
  `TL.grows`) and then pulling out are one continuous shape -- and one
  continuous move: the pull begins `TL.pourLead` before the drop is full.
- The liquid in the build: each shape pours in as a stream. Its leading drop
  rides one spring and the body behind it a softer one, so on the fast part of
  the entry the stroke stretches, necks and parts, and as the drop lands the
  body runs back into it. The break closes with the same smooth union as the
  page-5 fill. Travelling ends are rounded (as round as the stripe is wide) and
  set square as they land. The break's ends are square to the stripe, so the
  neck is an even hourglass, and they are only ever seen rounded: by the time
  they set square, the body has run into the drop and covers them.
- The video is fed to x264 as ready-made video-range YUV with neutral chroma.
  Letting ffmpeg convert grey itself writes V at 127, which decodes white as
  (255, 253, 255).
