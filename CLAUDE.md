# Andy Weitzel — Creative Director Portfolio

Full-screen, WebGL-driven portfolio site. Next.js 15 (App Router) + React 19 +
Tailwind 4 + React Three Fiber 9 / Three.js, content from a public Sanity
dataset. `npm run dev` (defaults to port 3000).

Site is currently **noindex'd** (`app/layout.tsx` + `public/robots.txt`) while
content is being finished — remove both before public launch.

**One portfolio.** There were two, Experiential and Branding, with a switcher
between them; they were merged into a single list, now at `/work`, on
2026-11-30. The split asked a visitor to choose a category before seeing any
work, and the tag filter answers that question better. Everything the old
shape needed — the switch animation, the per-portfolio remount, the pills in
the rail and in the open project — is gone rather than hidden, so **the way
back is the git tag `pre-single-portfolio`**, not a flag.

## Architecture

- **`components/PortfolioApp.tsx`** — root orchestrator. Owns the open/close
  project animation state, the landing gate's fade, window-level scroll/drag
  input, the hover tooltip, the tag filter, and mounts everything else. Two
  lists live here: `everything`, the whole portfolio, and `items`, the part of
  it the tags let through. The filtered
  one is what everything counts in — the engine's slots, the menu's rows,
  prev/next, the bottom strip — while the gallery gets both, because a
  teaser that has just been filtered out still has to be on screen long
  enough to fade. The filter is deliberately not in the address: it is a way
  of looking at a portfolio, not a place.
  **Arriving is one move: the gate fades off the work.** The rail and the
  gallery are behind it from the first frame, laid out and textured — the
  gate is a `fixed` plate at z-80 over them — so `chooseStart` only fades
  that plate (`SPLASH_FADE`, which must match AgentIntro's own transition)
  and `started`, which unmounts it and wakes the teaser video, waits out the
  fade it would otherwise cut short. `returnToLanding` is the same move
  backwards and nothing is torn down or rearmed between the two, which is
  what lets them be each other's reverse.
  It used to arrive in two movements instead: the gate faded to an off-white
  (#eeeeee) field with the monogram on it, and after a hold (`SLIDE_HOLD`)
  the whole panel slid home from the window's edge (`SLIDE_DUR`), while the
  rail's own contents staggered in behind it (`intro`, passed to `Menu`).
  That made arriving a little film of its own, which the visitor then sat
  through again after every return to the landing. All of it is gone — the
  field, the slide, the stagger, `LogoMark`'s `still` variant that the field
  needed, and before the field, `public/logo-bg.svg` (a 650px tile of the
  mark knocked out of diagonal stripes, scaled to cover, so the stripes were
  most of what showed). The history has them, and so does
  `pre-single-portfolio`. The
  open project's nav — back, then
  prev/next — is one column at the top right; `closeProject` is what "All
  Projects" calls. The left corner used to hold the back button over two
  portfolio pills, and the project sheet's copy is still inset on both sides
  to clear a column, because a sheet indented on one side only reads as a
  mistake.
- **`components/AgentIntro.tsx`** — the landing gate: **the AW monogram with
  the sizzle reel playing inside it**, on a white page, with a row of
  location and weather data graphics (`WeatherPanel.tsx`; data from
  `app/api/greeting`, Open-Meteo + Vercel's geo headers) above it, and the
  wordmark, **Portfolio**, Reel, Resume and Contact below.
  Nothing is masked, clipped or composited. A white plate covers the window
  with `mix-blend-mode: screen` over the reel's box: under screen white
  stays white whatever is beneath it and black resolves to exactly what is
  beneath it, so the plate reads as the page and the mark's black
  letterforms read as windows cut through it. It is the same animated
  `LogoMark` the rail uses, with nothing done to it: it carries film
  because of what it is painted over. The page behind the plate is **black**, which is
  what the holes show before the stream arrives and if it never does — a
  white page there would leave the mark invisible rather than filmless.
  The gate was copy over a full-bleed film until 2026-12-01: a column
  stacked down one left edge, a `bg-black/45` scrim between it and the reel
  so the type could be read, and a measured shrink-to-fit (`capFit`)
  climbing to a size that fit the window. All three went with the film —
  there is no type over the reel to protect, and a mark centred between two
  edge-pinned rows has a size this arithmetic knows (`MARK_W` / `MARK_H`,
  the smaller of a width share and a height share) rather than one only the
  browser does. Before that it *typed* at the visitor, and asked "Where to
  begin?" of a gate with one way in.
  **Three rows, two bands.** The mark is centred in the window; what it
  leaves above is exactly what it leaves below (`band`), and each row is
  centred in its own. The bands are *given* that height rather than sharing
  what is left over, because a row centred inside a padded column is
  centred on the padding, while the band is defined against the mark, which
  knows nothing about padding. Both rows run the full width in the same
  gutters (`px-12 sm:px-20 md:px-24`) — the weather divided between its
  cells, the nav spread with `justify-between` — so the gate's two rows
  start and end on the same two lines. The nav spreads **four** units, not
  five: the wordmark and the way in are one lockup with a gap of their own,
  because spread evenly all five left the wordmark as far from the button
  it belongs with as from anything else on the row. The wordmark and the
  four controls share **one baseline**; see `NameWheel` for why that needs
  a strut. The wordmark is itself a lockup — **a second, small mark leads
  the name**, the same animated art a cap tall (`MARK_LOCKUP_H`, stated in
  `em` off the wordmark's own type so the two track each other at every
  width rather than being two numbers to keep in step). It stands on the
  row's baseline for free: a flex item with no text of its own has its
  baseline synthesised from the bottom of its box, which is exactly where
  the monogram's feet are. On a phone the name stays centred in the width
  the wheel reserves for "Creative Director", so the gap between mark and
  word breathes as the wheel rolls — the alternative, hugging the mark,
  throws the whole lockup left of centre whenever the shorter word is up. A phone and a desktop are written as two shapes rather than one
  with breakpoints on it, since a phone puts the wordmark on a line of its
  own over the four controls — it holds the width of "Creative Director",
  and a 390px line inside these gutters cannot carry both.
  Portfolio is an outlined pill that fills black on hover. **All four
  controls warp the reel inside the mark** while the cursor is on them (see
  IntroCube) — in the rail these same links play the psychedelic effect
  behind the panels, so the landing answers the hand the same way. It was a white slab with its own
  label knocked out of the reel by `mix-blend-mode: screen` — the only way
  to show film through type while the film was behind everything. The mark
  does that job now, and far better, so the button went back to being a
  button. The blend that remains is the plate's, and it only reaches the
  canvas while nothing between them isolates it, which is why neither the
  plate nor the copy layer carries a z-index (see the gotchas). It sits over
  **`IntroCube.tsx`** — the sizzle reel (HLS via
  `lib/hlsVideo.ts`) flat and cropped exactly as CSS `cover` would: a quad
  covering the clip volume with the crop done in texture coordinates, so
  there is no camera to pull back and no letterbox at any shape. It is
  given a **`box` the size of the mark plus `VIDEO_BLEED` (15px) all
  round**, not the window: the reel is only ever seen through the
  letterforms, so a full-bleed picture was cropped for a shape nobody saw
  it in and then mostly thrown away — sized to the mark, `cover` crops for
  the mark, and what survives is chosen rather than left over. A little
  larger than the mark so the crop has a margin to be wrong by: a video
  that lands a pixel off still has picture under every hole. Its darkening
  tint is **one** DOM layer at 20% over that box; the shader's own
  `REEL_DIM` is gone, because the two used to compound into a number nobody
  could name. What the pointer does there is the **gallery teasers' own
  effect** — the swirl and chromatic split from `lib/pointerFx.ts`, so the
  landing and the work answer the hand the same way. The teasers do it by
  displacing geometry and summing additive R/G/B planes; this is one quad
  with a fragment shader already, so it is done by sampling instead — the
  swirl inverted (rotate the *sample* back and the picture turns forward) and
  the channels taken from either side of the cursor's radial.
  Hovering **Portfolio** turns that up into the psychedelic warp the
  portfolio plays behind its own panels: the swirl opens from a patch under
  the cursor to the whole screen, the split widens, and a travelling ripple
  rolls through it (`WARP_*`, eased by `WARP_EASE`). Deliberately not
  `PsychedelicFX` — that samples a finished canvas into a second WebGL
  context, which here would mean reading the reel back every frame to redraw
  it. Every warp multiplier is 1 at rest, so the resting picture is exactly
  what it was. The shader's constants are interpolated into the GLSL template
  literal, so they are `${X.toFixed(3)}` in the source, not bare names.
  The reel used to be wrapped stereographically and shown through a lens bent
  away from that wrap (`DOME_BEND`, `DOME_FRAME`), which curved it like a
  planetarium dome and let the pointer turn the view inside it. Straight
  edges in the footage bowed, and the frame had to be held well inside the
  picture to leave room to turn — so it was both distorted and cropped. All
  of that, and the sway that answered the agent's typing (`DOME_STIR`, and
  the per-character `talking` state in `AgentIntro` that fed it), came out
  with it.
  Replacing a Gumlet asset in place regenerated only its
  DASH output, leaving the HLS ladder on the old video — upload a new asset
  and swap the id instead. The way-in button is `MagneticPill.tsx`,
  which leans it toward the cursor on a rAF lerp — gated on `(pointer: fine)
  and (hover: hover)`, not on touch points, so an iPad with a trackpad keeps
  it.
- **`components/WeatherPanel.tsx`** — the landing's dateline and weather, as
  small data graphics rather than a sentence. One row across the window
  from `md` up: where the visitor is and their local time, then conditions,
  today's range, rain, wind and the next three days. The place and time
  used to be a line centred above the row, which read as a caption for the
  weather rather than as the first fact in it. Every cell shares the row's
  slack equally (`flex-1`) **except the last**, which takes only the width
  of its own figures: it is pulled flush right, so an equal share left most
  of its width empty and that emptiness opened as a gap between it and the
  day before it. Flex rather than a grid of named columns because every
  reading is conditional, and a column count leaves empty columns at the
  end of the row whenever one of them is missing. The forecast is one cell
  on a phone and `display: contents` from `md`, so its three days become
  items of their own — which is why the rule in front of them lives on the
  first day, and the last day is the one cell with no rule, so nothing is
  stranded when it moves right. Dark type: the gate is a white plate now,
  and this is used nowhere else.
  Measuring it: `flex-1` grows the *content* box, and these cells carry
  different padding (a rule one side, a gap the other), so their border
  boxes differ by the padding even when the share is identical — compare
  content widths or the row looks lopsided when it isn't.
- **`components/Cursor.tsx`** — custom cursor for fine pointers (ring + dot,
  `mix-blend-mode: difference`), states via classes: link / drag / teaser
  (`body.cursor-teaser`, set by the gallery tooltip, whose "View … Project"
  pill rides beside the ring). Native cursor hidden except over text fields.
- **`components/LogoMark.tsx`** — the AW monogram: stripes sliding through a
  parallelogram clip (`.logo-slide` in globals.css). The slide is exactly five
  stripes (312.9721 units), so the last frame equals the first and the loop is
  seamless — keep that if the art changes. There are three on the site and
  all three animate: the big one in the landing's plate, the small one
  signing the landing's bottom row, and the rail's. It briefly took a `still`
  prop, for the field the old slide-in uncovered; that field and its one
  caller went together.
- **`components/FilterPanel.tsx`** — what takes the rail's place while the
  filters are up: the tags as pills, with a back arrow at the left of the
  header and Reset at the right. An arrow rather than a close X or an
  "Apply": nothing here is staged — the grid reflows under the panel as each
  pill is touched — so "Apply" would promise a step that has already
  happened, and an X reads as "discard" when the tags in fact stay on. The
  arrow only says where it goes, and it is the same arrow the open project
  uses to return to the gallery.
  In portrait the tags take the quiet row's size exactly, not a notch above
  it — they are a list to scan, not controls to aim at, and since the padding
  is derived from the type every pill narrows with it, which is what fits a
  dozen of them on a phone.
  The menu lays it out (pill sizes and left padding are passed in) because
  the two panels occupy the same rectangle half a second apart and anything
  measured twice drifts. The tag area shrinks and scrolls (`min-h-0`) rather
  than growing, so the two buttons sit under the last pill on a rail with
  room and stay on screen on a phone, where a dozen-odd tags do not fit;
  pushed off the bottom is where they were when the row simply wrapped.
  `data-filter-scroll` marks that scroller — the window swallows wheels *and*
  pointer-downs to drive the gallery, so both handlers have to be told where
  one belongs to the page. Escape closes the panel too.
- **`components/Pill.tsx`** — the rail's pill button, shared by the menu and
  the filter panel for the same reason.
- The rail's list rows are `02` then the title, and the step between them is
  three things, not one: the row's own gap, the index span's fixed width
  (wide enough for two digits and no wider — it was 1.4em, which left most
  of a figure of air after the number), and the title's `px-2`, which is
  there for the active pill and cannot come out. Measure the gap glyph to
  glyph; the boxes say nothing useful.
- **`components/Gallery.tsx`** — the R3F `<Canvas>` scene: infinite-scrolling
  image planes with bend distortion, additive-blended RGB shift, and a cursor
  swirl/chroma effect (desktop only; its numbers live in `lib/pointerFx.ts`,
  shared with the intro shape). Teasers show the project thumbnail; the
  active one swaps in a looping video (`lib/teaserVideo.ts`) or cycles the
  project's first gallery stills (`lib/teaserSlides.ts`), but only while the
  gallery is fully at rest. It takes every item in the portfolio plus
  `order`, the indices it should show, in sequence — the strip's order and
  the grid's reading order alike — so the engine counts *slots* in `order`
  rather than items, and anything the filter has dropped keeps its mesh and
  its texture and simply fades. That is what lets a tag click reflow the grid
  in place instead of rebuilding it. The scene is built once and lives for
  the session — it used to carry `key={portfolio}`, which threw away every
  texture on a switch. There are no titles in the canvas — project names
  live only in the DOM menu. A teaser's resting size comes from `restSize`:
  in landscape it fills the width the camera actually shows (a canvas-sized
  plane is drawn at `CAMERA_ZOOM`, leaving a tenth of the canvas blank each
  side) less one `ITEM_GAP_LANDSCAPE`, then takes the height that width wants
  at `MIN_ASPECT` — the canvas is three quarters of the window, so without
  that cap a full-height teaser came out nearly square from 16:9 source.
  Height given up that way returns as more of the prev/next item showing,
  half above and half below, which is what `MIN_HEIGHT_FILL` bounds; on a
  canvas near square it, not the aspect, is what binds. The gap doubles as
  the side margin so the gutter reads the same both ways. Portrait is the
  canvas itself — its cross axis is the short one, and filling it would make
  a teaser more upright rather than less. The open/close animation lerps
  `restSize` to the full canvas on both axes, and the resting value React
  writes drops to the canvas as soon as `opened` flips — an open project
  fills the window exactly.
  The **grid** the filters put it in is the same planes on a second blend:
  every position, size and texture crop lerps between the strip's and the
  cell's. What drives it is a **clock in milliseconds**, not an eased
  number, because the teasers leave one after another — each takes
  `GRID_MOVE_MS` from its own start and starts `GRID_STEP_MS` behind the one
  before it, so item 1 lands first. An exponential ease has no timeline to
  offset along: its tail asymptotes, so the last item in the queue would
  crawl. The step tightens on a long portfolio to hold the whole move under
  `GRID_TOTAL_CAP`. Because of that queue two teasers are rarely the same
  size on the same frame, so plane scale and texture crop are written per
  item inside the placement loop rather than once above it.
  Cells are laid out in what the lens covers (`W / CAMERA_ZOOM`), not in
  canvas px, or the grid would leave the strip's side margins empty; they
  keep the teasers' own 16:9 rather than the strip's squarer `MIN_ASPECT`,
  since a row of near-squares reads as a contact sheet. `gridColumns` judges
  2 or 3 by the *canvas's* width, not the window's — in landscape the rail
  has already taken a quarter. Every row reserves a band under it for its
  title, derived from the label's own type size rather than fixed, so
  resizing the labels cannot quietly leave them overlapping the row
  beneath — the band's room comes out of the pictures instead. The titles
  carry the rail list's own weight rather than a caption's, because while
  the grid is up the list has slid away and these are the only names on
  screen. Cells ease
  to their places separately from the scroll, so a tag click slides the
  survivors into their new cells while a drag stays 1:1. A tap goes through
  `hitRef`, a cell hit test published from the frame loop: the planes are
  bent and swirled and the question is which cell, not which triangle. The
  pointer swirl is off in the grid — it is sized against one teaser filling
  the view and over a page of cells it smears.
  In development only, the scene is published as `window.__scene` so a
  browser-driving test can read plane scales and texture crops directly —
  none of this layer is in the DOM, and judging a UV crop by eye is how the
  squashed-teaser bug above survived. It is compiled out of production by a
  `process.env.NODE_ENV` guard.
- **`components/Menu.tsx`** — the DOM nav/menu panel (logo, name, role
  ticker, then the **Filters** button and its reset, then Reel, Resume and
  Contact, then the infinite scrolling item list). Filters stands exactly
  where the Experiential and Branding pills used to; it keeps their size in
  landscape and on anything `md` or wider, but on a phone held upright it
  takes the quiet links' size instead — that size was set when two pills
  carrying the portfolio choice stood here, and as the block's only control,
  a third larger than the row beneath it, it read as a heading rather than
  as one of the rail's buttons. The smaller type is also what finally lets
  the grid icon stay on a 390px phone, where it had always been dropped.
  It carries the count inside itself: `Filters | <eye> 28 works`, or `Filters |
  <eye> 16 of 28` once a tag is on. One control rather than a button with a
  label beside it — how much work is on screen is what anyone who has just
  touched a tag wants to know, and a number next to a button is read as part
  of it anyway. The eye carries "showing", so the count can be a bare
  number. A badge of how many *tags* were selected used to sit on it; that
  counted the wrong thing, since two tags and six can leave the same grid.
  On a phone held upright the count shortens to `Filters | <eye> 15/27`: the
  long form plus a circular reset will not share a line at that width however
  much else is dropped, and the slash buys back exactly what the wrap costs.
  Only the filtered form shortens — `27 works` already fits, and the word is
  what says the bare number counts work rather than tags. The spoken label
  keeps the long form either way.
  Beside it, while and only while there is something to clear, a circular X
  that calls `onResetTags` — a control whose only state is "does nothing" is
  noise. It is drawn as a square of the *measured* button height rather than
  stretched: `aspect-square` derives one axis from the other only while that
  other is auto, and a stretched flex item's height is not. The row wraps, so
  on a phone — where "Filters | 16 of 28" plus a circle will not share a line
  however much is dropped — the X falls under the button instead of running
  out of the rail. The button lights up on what is *applied*, not on whether the panel
  is open — once the panel is open this whole block has slid away, and the
  count is the only thing that still has to be readable. It is the one
  control in the rail with no hover effect: the psychedelic warp and the
  morph into the grid are started by the same gesture, and the warp paints
  over the animation it triggered.
  **Fitting it** is measured, not guessed. The grid icon is dropped first
  when the label will not fit on one line, since it says what the words do;
  the reset button's own width is taken off the room before that is judged.
  Three traps, all of which bit: the room is computed from the
  window (`brandRoom`) rather than measured off the brand block, because in
  portrait that block is shrink-to-fit and its width is settled by this
  button; the children are measured with `getBoundingClientRect`, because the
  icon is an `<svg>` and SVG elements have no `offsetWidth` at all (the sum
  came out NaN and the icon vanished everywhere); and the label is held on
  one line for the measurement, because once it has wrapped its box is
  narrower, the sum fits, and the icon is kept — the state the wrap was the
  symptom of. It re-measures on `document.fonts.ready`, since the first pass
  measures Helvetica and the display face is wider.
  The logo and the wordmark are indented by the Filters pill's own left
  padding (`filterPadX`), so the mark, the wordmark and the pill's icon all
  begin on one line: a mark flush to the rail's edge with the pill's
  content stepped in under it read as the pill being wrong rather than the
  mark.
  (It was briefly up on the logo's own line, right-aligned to the
  chevrons; that is why `LogoButton` is `block` rather than `inline-block` —
  an inline box's baseline gap sat anything aligned to the logo's centre
  three px low, and it is worth keeping.) Opening the filters slides this
  block out (left in landscape, down in portrait) and `FilterPanel` in from
  the opposite edge, inside one clipped box; both stay mounted, since the
  rail's own metrics are measured off the brand box. A quick tap/click
  on the logo returns to the landing (`returnToLanding` in PortfolioApp);
  holding it plays the psychedelic effect instead, and a drag does neither.
  Landscape and portrait are materially different layouts, not just a CSS
  breakpoint. A phone held upright gives the brand block half a narrow
  window, which is why its pills were pinned to the list's own type size; the
  longest label needs less of that half than it was given, so `phoneRoom`
  spends what a bigger phone has (nothing at 340px, pills half again as large
  at 430px). Measure against the Filters button before raising it.
- **`components/PsychedelicFX.tsx`** — a *real* second WebGL context that
  samples the rendered gallery canvas as a texture and distorts it (swirl,
  domain warp, chromatic aberration). Triggered by hovering the logo/pills;
  requires `preserveDrawingBuffer: true` on the Gallery's `<Canvas>`.
- **`components/InfoModal.tsx`** — Resume / Contact popup. Contact posts
  natively to a Google Form (no iframe, no click-out); résumé is built from
  static JSX content mirroring the source PDF/docx, not fetched from Sanity.
  The PDF itself is `public/Andrew-Weitzel-Resume.pdf`, which the panel links
  to — so a new résumé is two changes, the file and the copy, and they are
  meant to say the same thing.
- **`components/ReelOverlay.tsx`** — "Reel", the pill that leads the row
  with Resume and Contact in both the landing gate and the menu: the sizzle
  reel full-screen and flat, the one place on the
  site it is shown with no shader between it and the viewer. A plain
  `<video>`, so none of the WebGL texture plumbing applies — only `attachHls`
  is shared, since how to play a Gumlet stream at all is the same question
  everywhere. **This and the landing backdrop are two different films**: the
  gate runs a shorter cut as wallpaper, and this is the full 4m35s reel
  someone chooses to sit through. Both ids live in `lib/reel.ts`
  (`REEL_WATCH_EMBED` / `REEL_BACKDROP_EMBED`) — a constant exported from
  `IntroCube` would drag R3F in behind it — and there is deliberately no
  shared `REEL_EMBED` name left to grab by accident, which is what a caller
  reaching for "the reel" used to get. Neither asset has an audio track
  (every rendition in either manifest is video-only), which is why there is
  no sound control. It rides
  `infoOpenRef` in `PortfolioApp` like the info panels, which is what tells
  the window-level scroll/drag and the hover tooltip to stand down.
- **`components/project/`** — the full-screen project detail overlay
  (`ProjectModal`), its image/video slider (`ProjectGallery`), portable-text
  rendering, multi-column layout, `ScrollHint` — "SCROLL" turned a quarter
  turn, hanging under the nav column at the right edge on that column's own
  inset and width (`right-5 w-11`), so the two share a centre line. It used
  to sit centred on the *left*, which is where the nav was, and it is given a
  box of its own to rotate inside, or half its length would spread back up
  into the buttons — and `ProjectStrip` — the looping prev/next
  teaser strip fixed along the bottom (scroll/drag, recentres after 3s idle).
  Its thumbs grow on hover, and always where there is no hover to ask with:
  portrait, or a landscape screen 1200px or taller. A phone held upright gets
  a taller thumb again (`MAX_H_PHONE`) — the strip is the only picture on
  screen beside a column of type, and the portrait height read as a row of
  stamps there. Touch only, so a narrow desktop window still grows on hover.
  The sheet scrolls with eased wheel input (`lib/useSmoothScroll.ts`; touch
  and keyboard stay native) and blocks marked `data-reveal` animate in on
  entry (`lib/useReveal.ts`). Closing a project only fades the sheet —
  nothing unmounts, deliberately, so the players survive the gallery's
  expand — which means a video left running goes on being *heard* over the
  portfolio behind it. `ProjectGallery` takes `active` and pauses on the way
  out for that.
- **`lib/ScrollEngine.ts`** — single source of truth for scroll position
  (`target`/`current`/`velocity`), shared by the WebGL gallery and the DOM
  menu so they stay locked in sync.
  **`LOOP_MIN` / `shouldLoop`**: below four items the list is not looped at
  all. A tag that leaves two or three projects would otherwise put the same
  teaser, and the same title, on screen twice at once, which reads as a fault
  rather than as an endless list. `setLayout(spacing, count, bounded)` then
  gives the engine hard ends — first item centred at one end of the travel,
  last at the other — and everything else about it is unchanged: it still
  plans one landing curve on to an item. The bound is enforced on `target`
  itself, which is a getter/setter pair for the purpose, because a dozen
  places move it and one of them (the drag in `PortfolioApp`) writes the
  field directly from outside. `Gallery`, `Menu` and `project/ProjectStrip`
  each ask `shouldLoop` the same question and drop their own wrap — the
  gallery's nearest-wrapped-copy placement, the menu's repeated node strip,
  the strip's `wrap()` — so all three agree about where the ends are. Scrolls land on an item in one motion:
  when input ends it plans a single quintic landing curve from the current
  position *and speed* to the chosen item (zero speed on arrival) — no
  coast-then-snap. Trackpad momentum tails are detected as they start and
  absorbed. Moving on to the next item takes intent — a wheel notch (its
  first event is notch-sized; trackpads ramp up from tiny deltas) or ~20% of
  an item of travel; anything less settles back. Equally, momentum rounds but
  never invents travel: the "too fast to stop here, carry on" rule may only
  reach an item the input was actually pointed at, and the chase is held to
  the speed a landing had when it handed back — without either guard the
  engine read its own lurch as speed and sent most one-item scrolls two on.
  It rests on the item *nearest* where the input pointed — no forward lean —
  and will settle back on to one the chase has already slipped past, but only
  while the settle curve's own overshoot keeps that pull inside a quarter of
  an item (`SETTLE_BACK`). Refusing to land behind at all, which is what it
  used to do, pushed every scroll whose chase had crept past its item a whole
  item further.
  A fresh nudge doesn't interrupt a landing in flight; a gesture still
  going after a hesitation resumes 1:1 from where the motion is.
  Interrupting landings by jumping the target to the landing's item once
  ratcheted the gallery an item per event.
  Check changes against the old engine on the full gesture set (taps, notch
  spins at several rates, swipes, a pause mid-scroll, a push over momentum,
  reversals) — each fix here has broken a different one of those. Wheel input goes through `engine.input(delta)`, drag release
  through `engine.release(fling)`. It's plain TS with no DOM, so tune it by
  feeding it input on a fake `performance.now()` and checking the
  frame-by-frame speed (it should only fall after its peak), not by eye.
- **`lib/GridScroll.ts`** — the grid's scroll position. Deliberately not the
  ScrollEngine: that engine's whole job is to land on an item — it plans a
  curve to the nearest one and treats the list as endless — and a grid has a
  first row, a last row and nothing to snap to. Teaching the engine about
  bounds would mean touching the one file here where every past fix broke a
  different gesture, so this is the small version: a target the input moves,
  a current that chases it, hard ends. It takes the same wheel and drag
  deltas in the same units, so the two feel like one scroll, and the strip's
  engine is left exactly where it was for when the filters close.
- **`lib/tags.ts`** — the tag slugs the CMS stores and the words a visitor
  reads for them, since the dataset holds only the slugs. Keep it in step
  with `tags` in the studio's `project` schema (the box-creative repo); an
  unknown slug title-cases rather than disappearing. `tagsPresent` scopes the
  filter row to the tags the portfolio in front of you actually carries — a
  pill that can only ever empty the grid is worse than no pill — and
  `matchesTags` is a **union**: any one of the selected tags is enough, so a
  second pill adds work to the grid rather than cutting it down. An
  intersection was tried and reverted, and the tagging is what rules it out —
  most projects carry five or six of these, and the overlap of any two
  specific ones is one or two projects when it isn't empty, so half the
  second clicks left a single teaser or a blank grid. The row answers "show
  me the AR work, and the illustration work", not "show me what is both".
  Because nothing can empty the grid, every pill is always live; the
  `tagCounts` / disabled-pill machinery that an intersection needed went with
  it.
- **`lib/gridMedia.ts`** — every teaser the grid is showing, playing at once.
  The strip's `useTeaserVideo` owns one element and swaps its source, which
  is right for one active teaser and wrong here, so this is a **pool**: a
  fixed few elements assigned to cells and handed back as they scroll out,
  never built per project. What makes it affordable is that a cell is a
  third of the canvas, so these stream at 360 where the strip streams at
  720 — about a seventh of the pixels a frame, so six together decode less
  than two full-size ones. Crossing back to the single column tears the pool
  down and the strip picks its item up at full size again: the resolution
  follows the surface, not the project. Beyond the pool's six, and on touch,
  a cell falls through to cycling its gallery stills — `gridSlides`, four
  frames at cell size, because a dozen cells each holding a project's full
  twenty at 1280 wide is a hundred megabytes of texture for a picture a
  third of the canvas across. Touch devices never stream here at all: iOS
  runs HLS through AVFoundation and several players at once is past what it
  will do. Cells are adopted only once the grid has been still for a moment,
  so a flick through four rows doesn't spin up twenty streams on the way,
  and they are taken in reading order with whole cells before clipped ones —
  sorting by distance from the middle of the view skipped the top row in
  favour of the second.
- **`lib/portfolios.ts`** — Sanity queries + types. `usePortfolioItems`
  returns **one list**, in Sanity's own `orderRank` across all of it, so the
  former Experiential and Branding work interleaves rather than sitting end
  to end. Which categories count is `CATEGORIES` in
  **`lib/portfolioMeta.ts`** (`immersive-ux`, `branding-print`);
  `advertising-rich-media` projects are dropped by having no entry there, as
  before. The label and that list live in `portfolioMeta` rather than here
  because a module the server reads cannot import a React hook — see the hard
  rules — and `portfolios.ts` re-exports them so client code still has one
  import. Each project also carries `tags`, a list of slugs (see
  `lib/tags.ts`). Gallery `imagesSlide` entries (multi-image uploads) are
  flattened into single slides here, so nothing downstream knows about them.
- **`lib/routes.ts`** — every URL on the site and the one place that maps
  between them and app state: `/`, `/work`, `/work/<slug>`, and
  `?panel=resume|contact|reel` for the three overlays (a query, so an overlay
  keeps whatever page it was opened over, and back closes it rather than
  leaving the page). `LEGACY_PATHS` / `legacyRedirect` carry *every* segment
  the work has lived under — `/experiential`, `/branding` and the
  `/portfolio` the merge first used — over with a 307: the projects never
  moved, and a link someone was given should not 404. Add to that list rather
  than replacing it whenever the path changes again.
  Also the document titles. No `"use client"`: the route segment reads it on
  the server.
- **`app/[[...path]]/page.tsx`** — *every* address resolves to this one page
  component, which validates the segments (`notFound()` otherwise, see
  `app/not-found.tsx`) and sets the title and canonical. The app then moves
  its own URL with `history.pushState` and plays `popstate` back into state
  (`go` / `applyRoute` in `PortfolioApp`). See the hard rules for why.
- **`lib/analytics.ts`** — the GA4 measurement id, loaded in `app/layout.tsx`,
  plus the `page_view` event every in-app move sends (the page never reloads,
  so gtag's own page view only ever fires for the address the visitor arrived
  on, and `page_location` has to be passed explicitly or every move is
  reported as that first address). Measured directly rather than through a
  Tag Manager container: there is one tag, so a container would only mean the
  switch for analytics lives outside the repo. The old container id is in the
  file's comment if tags ever need adding without a deploy.
- **`lib/videoEmbed.ts`** — resolves a pasted Vimeo/Gumlet URL or full embed
  code to a player src, plus postMessage helpers for detecting playback end
  across both providers' cross-origin iframes.
- **`app/api/video-poster/route.ts`** — server-side only: resolves a video
  embed to its poster image (Gumlet's poster needs a collection ID that only
  exists in CORS-blocked embed HTML; Vimeo via public oEmbed).

## Theme

**The page itself is white** (`html, body` in globals.css, and the
`themeColor` that matches it). That is the first paint: the app is
client-only, so until its bundle mounts that rule is the whole page, and it
used to be near-black — the site opened on a dark field and then turned
over. `body`'s `color` follows it to black, since it is the default for
anything that sets none.

The **menu rail's chrome is dark**: a near-black `main` (`#070707`), black
rail, white type, white-filled active pills. Everything else is light:

- **the open project** — `components/project/` plus the back / portfolio /
  prev-next buttons in `PortfolioApp`, which live there but are gated on
  `opened`. A light sheet with black type;
- **`InfoModal`** — both panels are black type on an **85% white** backdrop
  now. The résumé is a white sheet ringed in black; Contact has no
  background of its own and sits on the backdrop with the psychedelic
  effect showing faintly through it. They used to be inverted relative to
  *each other* — white sheet against white type over the effect — which is
  why the tokens are stated rather than inherited; the pair still moves
  together, and white type over 85% white is nothing at all;
- **`ReelOverlay`** — a white letterbox around the film, with the close
  control a solid black disc and the cross knocked out of it in white. An
  outlined mark there disappeared into whichever frame of the reel was
  behind it, since the picture runs under it on one side.

The landing gate is light too, and since 2026-12-01 it is a **white**
surface: a white plate with black type and a black mark knocked out of it.
`WeatherPanel`'s tints came straight across when it flipped —
`black/55` there is the `white/55` it was — and it is used nowhere else, so
it has no second caller to keep in step. What is still black is the page
*behind* the plate, and that is a mechanism, not theme: it is what the
mark's holes show before the reel arrives (see the gotchas).

Flipping the chrome is a find-and-replace on the Tailwind `*-white` /
`*-black` utilities plus that hex — but four colours in it are *mechanisms*,
not theme, and must never be swapped:

- the custom cursor's `#fff` ring and dot (`globals.css`) — under
  `mix-blend-mode: difference` white is a full inversion and black a no-op,
  so swapping it makes the cursor disappear;
- the gallery's `#000000` backing plane — what the additive R/G/B channels
  sum against, whatever the canvas clears to;
- the corner-mask canvas fill — white as an alpha operand, not as a colour;
- `Menu`'s list `linear-gradient` — a CSS mask, where black/white are alpha.

`body`'s own `color` is the default for anything that sets none, so it tracks
the chrome (white), not the light panels, which all set their own.

## Hard rules (violating these has broken things before)

- **Never navigate with the router.** `<Link>`, `router.push` and friends
  swap the page tree, which tears down both WebGL contexts, the video decode
  and the scroll position — the very things a move from a portfolio to a
  project animates. In-app moves go through `go()` in `PortfolioApp`, which
  pushes a `history` entry; back/forward come back in through `popstate` and
  `applyRoute`. Every address resolving to one page component
  (`app/[[...path]]`) is what makes that safe: nothing Next does on a
  restore can remount the app.
- **A module a server component imports cannot import a React hook** — the
  compiler refuses it outright, whether or not the hook is ever called. This
  is why the portfolio's label and categories sit in `lib/portfolioMeta.ts`
  apart from the hooks in `lib/portfolios.ts`: the route segment needs the
  label to title a page. Anything else both sides need goes there too, not into
  `portfolios.ts`.
- **Page metadata inherits, so leave `robots` alone.** The root layout sets
  `noindex, nofollow, nocache` and route metadata sets only a title and a
  canonical, which means a new route is noindex without anyone remembering
  to say so. Verified in the served HTML, not assumed.
- **Never use `100vh`** for sizing — always `window.innerHeight` via
  `lib/useViewport.ts`. Mobile browser chrome makes `100vh` wrong.
- **Hooks run unconditionally, before any early return.** This component tree
  returns `null` until `viewport`/`allItems` load. Any effect that reads a
  ref to DOM rendered *after* that guard must include the `ready` boolean in
  its dependency array, or it fires once during the loading render (captures
  a null ref) and never re-runs. This exact bug silently broke the hover
  tooltip for an entire session before being caught.
- **`ring`/`ring-inset` is a `box-shadow` — it paints *underneath* an
  element's children.** A full-bleed child (image/iframe with zero padding)
  completely hides an inset ring visually, even though the computed style is
  "correct." Use a real `border` for strokes around edge-to-edge media.
- **No `ShaderMaterial`** for the gallery's bend/RGB-shift effects — those are
  done via vertex displacement and additively-blended R/G/B channel meshes,
  intentionally, to avoid darkening. `PsychedelicFX` is the one place a real
  fragment shader is used, and it's a separate canvas, not part of the
  Gallery's own material pipeline.
- **Sanity CORS**: the dataset is public/read-only, no token — but the
  *browser origin* still needs to be allow-listed in the Sanity dashboard
  (sanity.io/manage, project `qdpuwnm5`) or fetches fail (blank page). Add any
  new dev port or deploy domain there before testing.

## Known gotchas worth remembering

- **A stacking context isolates `mix-blend-mode`.** The landing's white
  plate is screened over the reel so the mark's black letterforms show film
  through it, which only works while the plate can reach the reel's canvas:
  anything between them that creates a stacking context — a `z-index` on a
  positioned element, `opacity` below 1, a transform, a filter — becomes
  the blend group and the mark goes solid black. That is why neither the
  plate nor the copy layer in `AgentIntro` carries a z-index; they are
  positioned and come after the canvas in source order, which already puts
  them in front of it. The computed styles are "correct" either way, so
  check it the only way that proves anything (`blend-test`): diff two
  clipped screenshots of a letterform a second apart — if the reel is
  showing through, those pixels change while the white beside them is
  byte-identical.
- **Shaders live in JS template literals** — a backtick in a GLSL comment ends
  the string and breaks the build. Write names in comments without them.
- **Tailwind's `scale-*`/`rotate-*` set the standalone `scale`/`rotate`
  properties**, not `transform` — so `transition-[...,transform]` doesn't
  animate them and the element jumps to size. Name the property itself
  (`transition-[opacity,scale]`).
- **Don't select SVG attributes by name in CSS** (`[pathLength]`): Chrome
  matched it on first style but missed it when an ancestor class changed
  later, leaving the weather icons undrawn. Select by element or class.
- **R3F may copy a `uniforms` prop onto the material**, so mutating your own
  object later reaches nothing (a silent black mesh). Build the
  `ShaderMaterial` yourself (or drive it through a ref) and write its
  uniforms directly — see `IntroCube`.

- **`attachHls` has to say which path it took.** Callers that speed playback
  up need to know whether they are on native HLS (iOS), which trick-plays
  above 2x — keyframes only — where hls.js is unaffected. It cannot be read
  off the element afterwards: hls.js points `src` at a MediaSource blob, so
  an element with a `src` is evidence of neither. That is why `HlsHandle`
  carries `native`; testing the element instead quietly ran the whole grid
  at 2x while the strip ran at 3x.
- **Teaser video is HLS-only.** Gumlet publishes no usable MP4 (every variant
  401/403s), so playback needs `hls.js` — except on WebKit, which renders an
  MSE blob as a black frame through WebGL and must use native HLS instead.
  Chrome answers `"maybe"` to the HLS mime type despite being unable to play
  it, so `canPlayType` can never be the first branch in that decision.
- **A texture's crop is on the texture, not the mesh — so an item that stops
  showing one abandons it mid-animation.** The cover crop is `repeat`/
  `offset` on the `THREE.Texture`, and each item has several it might show:
  its thumbnail, the strip's teaser video, cycled stills, and the grid pool's
  own media. The frame loop crops *the one on screen*; React's effects crop
  the rest, but only when their deps (the texture object, the plane size)
  move — and swapping which texture is displayed moves neither. So when the
  grid pool adopted a cell, the thumbnail stopped being the displayed texture
  while still mid-morph, kept the cell's 16:9 UVs, and came back to the strip
  squashed flat in a portrait plane. Projects *with* a teaser video hid it,
  because that texture has a React effect of its own. The same hole has a
  second mouth: a texture is *born* at `repeat 1,1`, so each still in a
  slideshow's first pass was painted 13% narrow for a frame — the effect that
  crops it runs after the commit that displayed it, which is one paint too
  late. Measured, not guessed: every still arrived at `dist 1.131` and was
  right on the next sample. The fix is to crop the
  displayed texture **every frame**, not only while something is animating:
  a stale texture is then corrected on the first frame it is shown (`useFrame`
  runs before the render, so there is no bad frame) and it costs two vector
  writes, which feed the uv transform and upload nothing.
- **Additive planes that overlap sum past white.** The channels add over a
  black backing, which is exact while planes never overlap — and they never
  do in the strip, or in the grid at rest. They do on the way between the
  two, where a teaser crossing another left a hard white rectangle. The fix
  is a brightness dip through the middle of the morph (`dip` in Gallery),
  exactly 1 at both ends so it costs nothing at rest. Drawing each item's
  black backing immediately before its own channels would occlude instead of
  summing, but every backing shares a depth and a renderOrder, so that is a
  change to the open/close animation as much as to this.
- **A transparent source renders as a black teaser.** The gallery sums
  additively-blended R/G/B planes over the opaque black backing, so wherever
  an image is transparent the channels add nothing and the backing is what
  shows — NoHo B.I.D.'s first still is black artwork on a transparent ground
  and came out solid black. Painting the backing white is not the fix: the
  channels sum *on top of* it and every teaser clips to flat white (measured:
  centre pixel 255,255,255). `overWhite` in `lib/textures.ts` puts the ground
  under the artwork before the texture reaches the GPU instead, for both
  thumbnails and cycled stills.
- **Swapping a map between an image and a `VideoTexture` needs the material
  rebuilt.** three picks the sRGB decode with a shader define
  (`DECODE_VIDEO_TEXTURE`) baked in at program-compile time; changing `map` on
  a live material doesn't recompile it, and video silently renders with lifted
  blacks. `ChannelPlanes` keys its materials on the source kind for this.
- **A freshly uploaded Gumlet asset serves a partial ladder.** The top
  rendition is published first, at a provisional bitrate, and the rest appear
  over the next hour or so — the new reel's manifest advertised 1080p alone
  at ~9 Mbps and settled into a 360-1080 ladder at 2.3 Mbps. So a new asset
  that looks mis-encoded probably isn't: re-read the master manifest an hour
  later before changing code, or the player's rendition caps, to suit it.
  (`attachHls` is safe either way — it caps only when it finds a rendition
  that fits, and leaves playback uncapped when none does.)
- **Gumlet embeds**: `disable_player_controls=true` hides the scrubber/chrome
  but *not* the built-in center play button (which is purple and can't be
  removed via embed params). The only fix is covering the iframe entirely
  with our own opaque poster + play button until playback starts.
- **Next's `fetch` cache** (`next: { revalidate }`) can serve stale upstream
  data for the whole window — bit us on the video-poster route after a
  Gumlet re-upload. Keep revalidate short (minutes, not a day) for anything
  that mirrors externally-editable content.
- **Touch detection**: `navigator.maxTouchPoints > 0` is true on iPads *even
  with a physical mouse/trackpad attached* — don't assume touch-points-only
  means "no hover intent." Effects gated to "non-touch only" use this check
  and deliberately fall back to a modal-open trigger on touch.
- **Next dev HMR can wedge** after a parse error (duplicate declaration,
  etc.) — if things look broken after an edit that should have fixed them,
  `rm -rf .next` + restart the dev server, and hard-refresh the browser tab
  (it can hold a stale client bundle independent of the server). **Running
  `npm run build` while the dev server is up wedges it the same way**: the
  two share `.next`, so the build replaces the chunks the running server has
  already resolved and every request 500s with `Cannot find module
  './NNN.js'`. Nothing is wrong with the code — but a browser-driven suite
  started after that reports failures everywhere, which is a long way round
  to a stale directory. Build before the server is up, or after it is
  stopped.
- **DNS**: `andyweitzel.com` apex redirects to `www.andyweitzel.com` on
  Vercel (their recommended setup) — canonical/OG URLs in `app/layout.tsx`
  point to the `www` host accordingly.

## Working conventions

- Commit only when explicitly asked; push only when explicitly asked.
- Commit messages explain *why*, not *what* — the diff already shows what.
- Verify changes by actually checking (`tsc --noEmit`, hit the dev server,
  and for anything visual/interactive, drive a real headless browser rather
  than trusting a code read) — this codebase has burned that assumption more
  than once (see the hooks-timing and box-shadow-occlusion gotchas above).
