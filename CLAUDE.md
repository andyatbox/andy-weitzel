# Andy Weitzel — Creative Director Portfolio

Full-screen, WebGL-driven portfolio site. Next.js 15 (App Router) + React 19 +
Tailwind 4 + React Three Fiber 9 / Three.js, content from a public Sanity
dataset. `npm run dev` (defaults to port 3000).

Site is **open to search engines, every page** (`robots` in
`app/layout.tsx` and `public/robots.txt`), like any ordinary site. It was
launched that way on 2026-12-02, made noindex for part of 2026-12-08, and
put back the same day: Andy wants nothing between the site and anyone
looking for it. The two have to agree: a meta tag that says index while
robots.txt disallows the crawl means the page is never fetched to read the
tag. Every page inherits the layout's `robots`, so a route added later is
indexable without anyone saying so.

**Office web filters.** On 2026-12-08 a corporate network's Fortinet filter
refused the site with a FortiGate "Web Page Blocked! … belongs to a category
that is blocked" page, while a phone on the same Wi-Fi opened it. That is
categorisation, not anything wrong with the site, and it is fixed by a
re-review request at the vendor (fortiguard.com/webfilter for Fortinet),
not here. Keep the crawl open for that reason as much as for search: the
filters categorise a site by crawling it, and an address nothing can read
is one they block as unknown.

That day's site changes were for the same filters:
- unknown addresses are real 404s now (see `lib/routes.ts`), where every
  probe a scanner made (`/wp-login.php`, `/.env`) used to get the gallery
  back with a 200;
- `/sitemap.xml` is a real sitemap (`app/sitemap.ts`), where it used to be
  the page's HTML;
- `next.config.ts` sends `nosniff`, a referrer policy and `SAMEORIGIN`
  framing on every response.

**One portfolio.** There were two, Experiential and Branding, with a switcher
between them; they were merged into a single list, now at `/work`, on
2026-11-30. The split asked a visitor to choose a category before seeing any
work, and the tag filter answers that question better. Everything the old
shape needed — the switch animation, the per-portfolio remount, the pills in
the rail and in the open project — is gone rather than hidden, so **the way
back is the git tag `pre-single-portfolio`**, not a flag.

**One page, and it does not scroll.** The landing and the work are two
viewport-sized layers stacked one above the other, both `position: fixed`,
both placed by a single number (`lib/PageScroll.ts`) that a single loop in
`PortfolioApp` writes to three `translateY`s. The portfolio is no longer
*launched over* the landing; it is under it.

The journey between them is asked for by name: the navbar's **Portfolio**
pill goes down (as does a bouncing chevron at the foot of the landing), and
the navbar's **logo** comes back. A wheel down or a swipe up on the landing
is read as **one press of that pill** and nothing more: it disarms the
instant it fires, the rest of the gesture (a trackpad's momentum) is
swallowed until the wheel goes quiet at the work, and it is armed again only
once the page is back at rest on the landing (`landingArmedRef` /
`swallowWheelRef` in `PortfolioApp`). At the work the wheel belongs to the
gallery. It did briefly answer the wheel, and that is exactly
the thing to not reintroduce: the same gesture was both "go to the
portfolio" and "read the portfolio", so a notch on the landing scrolled the
teasers of a gallery nobody had arrived at yet.

**One address.** The site is one page and says so: `/` is the landing and
the work alike, and the only thing the address still carries is which
project is open (`/<slug>`). `/work` is gone — see `lib/routes.ts` for what
that costs and why it is worth it.

**One navbar** (`components/SiteNav.tsx`), which travels: it rests in the
landing's bottom band, rides up with the page and docks at the top of the
window over the work. There is no second copy of anything in it.

**One surface, side by side.** A project is not an overlay. The work's
region is a white rail of titles and a `#F8F8F8` field of teasers; opening a
project narrows that field to a named **teaser column** about 200px wide and
puts the project beside it, and the rail's titles slide away. Nothing is laid
over anything, there is no bottom strip (`ProjectStrip` is deleted), and the
only two controls are a row at the top left of the project and the scroll
hint at the bottom right. The project **slides in from the right**
as the field narrows, its left edge riding the field's right edge, so the
two read as one move; parked, it sits one whole region off the side of the
site. The site is light throughout — there is no dark surface left anywhere
on it.

**Pacing.** Every move on the site is slow and eased on purpose, and there
are four places that set it: `OPEN_MS` / `OPEN_EASE` in `PortfolioApp` (a
project opening or closing), `GLIDE_MS` in `lib/PageScroll.ts` (the journey),
`PILL_MS` in `SiteNav`, and `--default-transition-duration` /
`--default-transition-timing-function` in `app/globals.css`, which are what
every bare `transition-*` utility in the codebase runs at. Reach for the
shared one before adding a `duration-*`.

## Architecture

- **`components/PortfolioApp.tsx`** — root orchestrator. Owns the page's own
  position, the open/close project animation, window-level wheel and drag,
  the hover tooltip, the tag filter, and mounts everything else. Two lists
  live here: `everything`, the whole portfolio, and `items`, the part of it
  the tags let through. The filtered one is what everything counts in — the
  engine's slots, the menu's rows, prev/next, the teaser column — while the
  gallery gets both, because a teaser that has just been filtered out still
  has to be on screen long enough to fade. The filter is deliberately not in
  the address: it is a way of looking at a portfolio, not a place.
  **The project arrives from the right.** Its box is laid out where it will
  come to rest — against the right edge of the open teaser column — and
  parked one whole region to the right of that by a `translateX` the
  open/close loop writes beside the gallery's own rect, so its left edge *is*
  the gallery's right edge on every frame. One rule covers both orientations,
  since the gallery's right edge goes to the column in landscape and to zero
  in portrait. It used to sit still behind the gallery and be uncovered as
  the gallery narrowed: the same geometry, but from the front that reads as
  the project fading up *through* the teasers rather than arriving from
  anywhere. Translated rather than re-laid-out, so the sheet keeps one width
  for the whole move and nothing inside it reflows; `overflow-hidden` on the
  region is what keeps the parked sheet off the page.
  **The page.** The landing, the work and the navbar are three `fixed`
  layers placed from one number by one loop:

      landing   translateY(-y)
      work      translateY(-y)       (its own top is one landing down)
      navbar    translateY(max(0, navRest - y))

  so the bar rises with the landing and then simply stops, and the work
  arrives flush underneath it. The travel is `height - navH`, which is
  exactly the distance that takes the landing off the window and brings the
  work's top to the bar's bottom edge — one number, and nothing in the three
  layers has to agree about anything else. It is written imperatively because
  it is a journey, and a React render per frame of it would be a render of
  the R3F scene in the landing *and* of the gallery's whole tree; the four
  pieces of state the loop does set (`stuck`, `workNear`, `atWork`) each flip
  once per journey and are compared against a ref first.
  `goToWork` and `returnToLanding` are the only two things that move it —
  see the preamble — and nothing is torn down or rearmed between them, which
  is what lets them be each other's reverse.
  Arriving used to be its own little film: a gate that faded off the work,
  and before that an off-white (#eeeeee) field with the monogram on it that
  the rail slid home over, with its contents staggered in behind. All of it
  is gone — the field, the slide, the stagger, `LogoMark`'s `still` variant
  that the field needed, and `public/logo-bg.svg` before them. The history
  has them, and so does `pre-single-portfolio`.
  The open project's nav — back, then prev/next — is one row at the **top
  left** of the project's region, with `ScrollHint` at the bottom right; `closeProject` is what "All Projects" calls. The project sheet's
  copy is inset on both sides, because a sheet indented on one side only
  reads as a mistake.
  **`OPEN_MS` / `OPEN_EASE`** are the open/close move: a *timed* cubic
  in-out, not a chase. A chase closes a share of the gap each frame, so it is
  at its fastest the instant it starts and then crawls — the teasers leapt to
  their new size and the last tenth of the move was the part anyone had time
  to look at. Three things move at once there (the list leaves, the gallery
  narrows to its column, the project is uncovered behind them) and a visitor
  has to be able to see that they are one move and not three.
- **`components/AgentIntro.tsx`** — the landing: **the AW logo film with the
  sizzle reel playing inside it**, on a white page, with a row of location
  and weather data graphics (`WeatherPanel.tsx`; data from
  `app/api/greeting`, Open-Meteo + Vercel's geo headers) above it. The row
  of links below it belongs to `SiteNav`, not here — the bar leaves, so the
  landing cannot own it.
  It is a *section*, not a gate: the work is one viewport below rather than
  behind it, and there is nothing here to dismiss.
  Nothing is masked, clipped or composited. A white plate covers the section
  with `mix-blend-mode: screen` over the reel's box, and inside it plays the
  **logo film**, drawn live on a `<canvas>` by `motion/aw-logo`'s own WebGL2
  player (`web/player.mjs`) from the same `scene.mjs` its MP4 is rendered
  from — there is no video file on the site, it is sharp at any size, and a
  timing changed in `scene.mjs` is on the landing at the next reload:
  the mark building itself in black on white, scaling up, pouring into a
  parallelogram, a 16:9 rectangle and a pill, then running all of it
  backwards to an empty frame, looped. Under screen, white stays white
  whatever is beneath it and black resolves to exactly what is beneath it,
  so the plate and the film's white read as one page and its black shapes
  read as windows cut through it. The page behind the plate is **black**,
  which is what the holes show before the stream arrives and if it never
  does — a white page there would leave the mark invisible rather than
  filmless.
  **The film runs the reel, and the reel shows only while the mark is
  large.** A tint over the reel's box is opaque black while the mark is
  small, so the build and the unbuild are plain black ink. As the mark
  starts to scale up (`reelOn`) the reel starts and the tint lets down to
  `TINT_LIT` — **0**, so the reel shows at its own brightness with no black
  left over it (it was 35% while the reel was a dimmed backdrop) — over the
  scale's own duration (`fade`); as the mark,
  running backwards, starts to scale back down (`reelOff`) the tint closes
  to black over the same and only then does the reel pause. Whenever the
  reel cannot be seen it is paused. **The pill is held for the whole reel**:
  the reel starts from the top as the mark opens, and the film waits on the
  pill (`CUES.holdStart`) until the reel has only `REVERSE_LEAD` left — the
  time the reverse takes to get from the pill to `reelOff` — so its last
  frame lands as the mark starts to shrink. That wait is read off the
  video's own clock (`reelLeft`, through IntroCube's `reelRef`), so a new
  asset changes the hold by itself and a buffering stall stretches it rather
  than cutting the reel short; `TL.hold` is only the fallback when there is
  no reel to time against. The reel is therefore not looped (it rests on
  its last frame while the tint closes) and is rewound the moment it stops.
  Both cues are read off the film's own
  playhead every frame and are imported straight from the scene (`CUES`,
  worked out from its `TL`), so a hold changed there moves the film and the
  cues together and nothing on the site restates a time. (It was an MP4 in
  `public/landing` with the cues copied into `lib/logoFilm.json` by the
  render; both are gone, and `render.mjs` no longer writes into the site.)
  The player's `dispose()` frees its own GPU objects but **leaves the
  context alive**: a canvas hands back the same context to whoever asks
  again, and React mounts effects twice in development, so a forced context
  loss there handed the second mount a dead one and the mark never drew. The
  playhead advances by frame time, capped (`FILM_MAX_STEP`) so a background
  tab resumes rather than leaping. The film starts
  `FILM_DELAY_MS` after the arrival; the reel starts **paused**
  (`IntroCube`'s `playing`, which still plays it once to get a first frame
  out of iOS and stops it the moment it plays). Measuring the cues in a
  hidden Browser pane is pointless: rAF runs about once every two seconds
  there and every transition drags behind it.
  The gate was copy over a full-bleed film until 2026-12-01: a column
  stacked down one left edge, a `bg-black/45` scrim between it and the reel
  so the type could be read, and a measured shrink-to-fit (`capFit`)
  climbing to a size that fit the window. All three went with the film —
  there is no type over the reel to protect, and a mark centred between two
  edge-pinned rows has a size this arithmetic knows rather than one only the
  browser does. The film fills the **whole height between the rows** at its
  own 16:9, centred across the window (or the width, on a window too narrow
  for that, centred in the band). Before that it *typed* at the visitor, and asked "Where to
  begin?" of a gate with one way in.
  It also had a **black stroke contouring the window** with a "SCROLL FOR
  PORTFOLIO" tab breaking its bottom rule. Both went when the scroll did:
  the note was an instruction for a gesture that no longer does anything,
  and the stroke was the thing the note needed to sit on. `landingEdge` —
  exported, because the page measures the navbar's resting position from it
  — is what is left of them: how far the two rows are held inside the
  window. It used to be two numbers (the stroke's inset, and the air between
  the stroke and the rows) that were only ever used added together.
  **Three rows.** The weather at the top, the navbar at the bottom, and the
  film in exactly what they leave between them (`band`). The weather's own height is **measured**
  (`weatherH`), not stated as the navbar's: on a phone the panel stacks to
  three rows, and stating it clipped the weather off the top of every phone.
  The weather and the bar run the full width in the same gutters
  (`px-12 sm:px-20 md:px-24`), so the landing's two rows start and end on
  the same two lines.
  The journey does nothing to it: the mark, its reel and its tint ride up
  with the section at one size. It used to shrink as the work came up
  (`fxRef` / `MARK_SHRINK`). The three layers are still centred on one point,
  which is what keeps them in register. (That register is what `blend-test`
  checks, and the only way to prove it is to diff two clipped screenshots.)
  It sits over **`IntroCube.tsx`** — the sizzle reel (HLS via
  `lib/hlsVideo.ts`) flat, on a quad covering the clip volume with the fit
  done in texture coordinates, so there is no camera to pull back and no
  letterbox at any shape. It is given a **`box` the size of the film plus
  `VIDEO_BLEED` (15px) all round**, not the window: the reel is only ever
  seen through the film's shapes, so a full-bleed picture was cropped for a
  shape nobody saw it in and then mostly thrown away. Inside that box the
  reel's own frame is fitted to a **`frame`: the film's 16:9 rectangle**
  (`RECT_SHARE` from the scene, 82.7% of the film each way), covered
  exactly, so the pill that rectangle rounds into shows the whole picture.
  It used to be cropped for the film's whole frame instead, which lost a
  band off the top and bottom of every shot inside the pill. The box stays
  the film's size because the logo at full size is wider than the
  rectangle, and past the frame's edges the shader **mirrors** the picture
  (`toUv`), so the logo's tips have footage under them rather than black.
  Proving the fit: pause the reel and lay `drawImage` of the video over the
  rectangle with `mix-blend-mode: difference` — the pill goes black.
  Pausing it also makes the pill fall back to its 5.8s hold, so look
  quickly. Its tint is **one** DOM layer over that box, under the
  plate so the blend is untouched; the shader's own
  `REEL_DIM` is gone, because the two used to compound into a number nobody
  could name. What the pointer does there is the **gallery teasers' own
  effect** — the swirl and chromatic split from `lib/pointerFx.ts`, so the
  landing and the work answer the hand the same way. The teasers do it by
  displacing geometry and summing additive R/G/B planes; this is one quad
  with a fragment shader already, so it is done by sampling instead — the
  swirl inverted (rotate the *sample* back and the picture turns forward) and
  the channels taken from either side of the cursor's radial.
  **Hovering any link in the bar** turns that up into the psychedelic warp
  the portfolio plays behind its own panels: the swirl opens from a patch
  under the cursor to the whole screen, the split widens, and a travelling
  ripple rolls through it (`WARP_*`, eased by `WARP_EASE`). It used to hang
  on the gate's "Portfolio" pill, which was the way in; `PortfolioApp` now
  passes `warp={!isTouch && navHover && !atWork}`, the same hover that
  drives `PsychedelicFX` once you are at the work. Deliberately not
  `PsychedelicFX` here — that samples a finished canvas into a second WebGL
  context, which would mean reading the reel back every frame to redraw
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
  Replacing a Gumlet asset in place regenerated only its DASH output,
  leaving the HLS ladder on the old video — upload a new asset and swap the
  id instead. The way-in button used to lean toward the cursor on a rAF lerp
  (`MagneticPill.tsx`); the pill lives in the bar now, the lean is
  `lib/magnetic.ts`, and that file is gone.
- **`lib/entrance.ts`** — the landing arrives as **one sequence**: weather
  cells, then the mark and reel, then the navbar left to right, all rising
  the same 12px. Nothing starts until `entered` (set by `AgentIntro` once
  fonts, weather, the bar's height and the reel's first frame are in, with a
  cap on the reel). The mark fades by a **white veil lifting off it**, never
  by opacity on the plate or the reel, which would cut the blend. The
  navbar's items are each boxed in `Arrive`, and `NameWheel` holds its
  first word until then.
- **`components/SiteNav.tsx`** — the site's one navbar, and the only thing
  that moves the page. It rests in the landing's bottom band, rides up with
  it and docks at the top of the window over the work; `PortfolioApp`'s page
  loop writes its `translateY` imperatively, which is why it takes an
  `outerRef` rather than a number. Its own height is **measured** back out
  (`onHeight`), because the page's whole travel is defined by it.
  There used to be two navs — a row of links at the bottom of the landing
  gate and a brand block at the top of the portfolio rail, each with its own
  copy of Work Reel / Resume / Contact. Two sets of sizes, two hover
  behaviours, two chances to disagree. Nothing is handed over now, so
  nothing can drift.
  `stuck` is the only difference between the bar's two states, and it
  changes three things: a white backing and a hairline under it (over the
  landing it stands on the white plate and needs neither), what the **pill**
  says and does, and — because the row's gaps share its slack — where
  everything else sits.
  **The pill is the site's one journey.** On the landing it reads Portfolio
  and is the only way down; at the work the same pill becomes
  `Tags / 27 shown` and opens the filter panel. One control that
  changes its mind, not two that swap, so the stroke around it never blinks
  and the row never reflows from nothing. Its **width is measured**: both
  labels are laid out hidden at the real type size and read back, because an
  element with `width: auto` cannot transition between two labels — it jumps,
  and takes the links beside it with it. The labels cross-fade stacked
  on each other, and the inactive one is `visibility: hidden` as well as
  transparent, or the button reads as "PortfolioTags / 27 shown" to
  anything that asks for its text. (Which is also how to check it:
  `textContent` does not respect `visibility`, so only `innerText` answers
  what the pill is showing.)
  Beside it, and only while a tag is on, a circular **reset X** whose own
  width eases from nothing. There is **no gap** between the two: the glyph
  already sits well inside its own circle, and a margin on top of that read
  as the X drifting off. Clipping alone leaves a control clickable, so it
  also drops its `pointer-events`. It is the pill's clothes exactly — same
  type size, same `0.45em` of padding, same invert on hover — and **no
  stroke**. It had one, matched to the pill's at full strength (a lighter one
  read as *disabled* beside a black one), and the real answer was that a
  second ring beside the pill's read as a second control of the same kind,
  when it is the pill's own undo. The
  size is the pill's own height, **measured** (`pillH`) and given to both
  of its sides. Matching paddings around a matching line box came first and
  is a pixel out the moment the two differ in anything that adds to a box —
  which they do, since the pill has a 1px stroke and this has none.
  `aspect-square` against a stretched height came after it and is worse:
  see the gotchas.
  **Over an open project the pill and its reset fade out entirely**
  (`pillGone`). On a desktop their slot closes with them — the pill's grid
  track eased from `1fr` to `0fr`, and the row's left track with it — so the
  lockup, Resume and Contact spread evenly over the room it leaves. On a phone
  their line is kept, since the bar's height is what the page is measured
  from, and the lockup and hamburger drop by half the vacated line
  (`rowDrop`) to sit centred in the bar.
  **Everything in the bar fires the hover warp** (`onLinkHover`): the
  lockup, the pill, the reset X and the two links.
  **All three controls lean toward the cursor** (`useMagnetic`, one per
  control): the pill, Resume and Contact. It is a rAF
  lerp rather than a CSS transition, because a transition chases a value the
  pointer has already left behind and arrives late by exactly its own
  duration. It writes nothing but `transform`, subtracts its own
  displacement before measuring so the pull is to the element's resting
  place rather than to wherever it has crept, and is off for coarse pointers
  and under reduced motion.
  **The desktop row is a three-column grid, `1fr auto 1fr`**: the lockup in
  the left track, the pill in the middle, Resume and Contact in the right.
  The two equal outer tracks put the **pill on the window's centre line**
  exactly, whatever the lockup and the links measure, and inside the right
  track a growing spacer either side of Resume (`spacer()`, basis 24px)
  centres it between the pill and Contact. Asked for on 2026-12-09; it was
  four children with an equal gap between each, which put the pill wherever
  the lockup's width left it. While a tag is on, the reset X is inside the
  centred column, so the pill and its X are centred together. Over an open
  project the left track eases to `0fr` with the pill's, which shrinks it to
  the lockup's own width, so the right track's spacers spread the lockup,
  Resume and Contact evenly. That depends on the left cell **not** having
  `min-w-0`: without the grid item's automatic minimum, 0fr collapses the
  track to nothing and the lockup hangs out over the links. All of it is
  measured, not assumed: the pill's centre against the window's, and gap to
  gap either side of Resume, on the landing, at the work, with a tag on and
  over an open project. `quiet` is a fragment, so its two buttons land in
  the right track directly. **Work Reel is gone**: it led the links and opened the full
  4m35s reel flat over the page (`ReelOverlay`, `?panel=reel`), and was
  removed with that overlay on 2026-12-07 — the reel is what plays inside
  the landing's mark. The lockup is the first child and
  so flush against the left gutter, which is the one thing in the bar that
  must not move — the landing's weather row starts on that same line.
  A phone keeps the lockup and a two-bar hamburger on the first line and
  puts the **pill on a line of its own underneath** — not behind the
  hamburger, because on the landing it is the only way to the work and the
  way in does not belong under a menu. The lockup holds the width of
  "Creative Director" and a 390px line inside these gutters cannot carry
  both. Both are **centred on the window**, on one axis, so the two read as
  a stacked block; the hamburger is taken out of the flow to let them be,
  since `justify-between` put the mark wherever the burger's width happened
  to leave it.
  **What is centred is the mark and the *name*, not the box the wheel
  reserves.** `NameWheel` holds the wider word's room so the row doesn't
  breathe as the name rolls over to the role, with both words flush left
  inside it — which on a centred lockup put "Andy Weitzel", the word on
  screen most of the time, half that slack to the left of the pill beneath
  it. The wheel reports the slack (`onSlack`, measured with a Range over the
  words already on it — a hidden copy of them would be the same two strings
  kept in step by hand, and would hang past the gutter) and the phone's
  lockup takes it out of the layout with a **negative right margin**. The
  wheel keeps its width, so the role word is never clipped and the gap
  between mark and word never moves; it simply stops *claiming* that width,
  and `justify-center` centres what is left. Deliberately not
  `text-align: center`, which would centre each word in the reserved box and
  so make that gap breathe instead.
  That shift carries the *role* word right with it, and it is the wider of
  the two, so it is **capped at the room the row actually has** — measured
  against the menu's bars rather than computed from a restated gutter.
  Without the cap the tail of "Creative Director" touches the bars at 340px,
  and would do the same at any width if a reader's own type is scaled up.
  The hamburger sits **20px inside the window's edge**, out past the row's
  gutter (`-right-7`), so it doesn't crowd the lockup; its bars are
  `items-end` so the ink, not the 36px hit box, is what lands there.
  **The phone's menu is the bar opening to the full height of the window**,
  and it opens **upwards on the landing and downwards over the work**
  (`data-navmenu`). It grows into whatever the bar is standing in front of,
  and the bar is at the bottom of the landing and at the top of the work —
  a panel that always dropped would, on the landing, open off the bottom of
  the window. The direction is **held from the moment it opens**
  (`menuDown`): the pill and the logo both close the menu as they start the
  journey, and reading `stuck` live would flip the panel mid-close. One element either way: `bottom: 100%` and `top: 100%` are a
  line apart, which is why it is absolute against the nav rather than a
  sibling in flow. How far it can open is **measured from the bar's own
  rect** when it opens, not computed as window-less-bar: on the landing the
  bar rests inside the landing's bottom band with air under it, so the room
  above it is less than that. The links inside are set at the **wordmark's**
  size and centred — the menu is the whole screen while it is open, and the
  size a quiet link takes in a row leaves two small words adrift in a white
  field — and the list is held at its full height against the bar's
  own edge so the panel uncovers it rather than sliding it half the window. `data-navrow` marks the row that carries the gutters; the bar's
  actual first child is the hidden block the two labels are measured in.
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
  end of the row whenever one of them is missing. The forecast's wrapper is
  `display: contents` from `md`, so its three days become items of their
  own — which is why the rule in front of them lives on the first day, and
  the last day is the one cell with no rule, so nothing is stranded when it
  moves right. **A phone gets only the first four cells, on one line**
  (place and time, conditions, high/low, rain); wind and the forecast are
  hidden below `md`, and the place name is the one value allowed to
  truncate. Dark type: the gate is a white plate now,
  and this is used nowhere else.
  Measuring it: `flex-1` grows the *content* box, and these cells carry
  different padding (a rule one side, a gap the other), so their border
  boxes differ by the padding even when the share is identical — compare
  content widths or the row looks lopsided when it isn't.
- **`components/Cursor.tsx`** — custom cursor for fine pointers (ring + dot,
  `mix-blend-mode: difference`), states via classes: link / drag / slide (drawn small over a project slide,
  so its hint pill can sit close) / teaser
  (`body.cursor-teaser`, set by the gallery tooltip, whose "View … Project"
  pill rides beside the ring). Native cursor hidden except over text fields.
- **`components/LogoMark.tsx`** — the AW monogram: stripes sliding through a
  parallelogram clip (`.logo-slide` in globals.css). The slide is exactly five
  stripes (312.9721 units), so the last frame equals the first and the loop is
  seamless — keep that if the art changes. It is the navbar's lockup, which
  is also the way back to the landing; the landing's big mark is the logo
  film now, not this.
- **`components/FilterPanel.tsx`** — what takes the rail's place while the
  gallery is in grid form: the tags as pills, with a back arrow at the left of
  the header and Reset at the right. An arrow rather than a close X or an
  "Apply": nothing here is staged — the grid reflows under the panel as each
  pill is touched — so "Apply" would promise a step that has already
  happened, and an X reads as "discard" when the tags in fact stay on. The
  arrow only says where it goes, and it is the same arrow the open project
  uses to return to the gallery.
  **White**, like the rail it slides over. It was the one dark surface left —
  a tool laid over the work rather than part of it — and that reading cost
  more than it bought: a black slab arriving over a white column reads as a
  modal, when what has happened is that the rail changed what it is showing.
  An *on* tag is still the inversion of an off one, just the other way up.
  In portrait the tags take the quiet row's size exactly, not a notch above
  it — they are a list to scan, not controls to aim at, and since the padding
  is derived from the type every pill narrows with it, which is what fits a
  dozen of them on a phone.
  The menu lays it out (pill sizes and left padding are passed in) because
  the two panels occupy the same rectangle half a second apart and anything
  measured twice drifts. The header is outside the scroll, and the tag area
  shrinks and scrolls (`min-h-0`) rather than growing: with the two controls
  at the end of the tag row, which is where they started, a dozen-odd tags
  pushed them off the bottom of every phone — measured at 892px in an 844px
  window. `data-filter-scroll` marks that scroller — the window swallows
  wheels *and* pointer-downs to drive the gallery, so both handlers have to
  be told where one belongs to the page. Escape closes the panel too.
- **`components/Pill.tsx`** — the tag pill, used by the filter panel. The
  menu's own pills went with its brand block, which is why it is a component
  at all; this is its one caller. Black on white, and an active tag is the
  inversion of an inactive one.
- The rail's list rows are `02` then the title, and the index is stated in the
  title's own `em` so it tracks the row as the row grows, rather than being a
  second size to keep in step. Its width is wide enough for two digits and no
  wider — it was 1.4em, which left most of a figure of air after the number —
  and because the span is set at 0.62em, that width is quoted in *its* em
  (1.53em) rather than the title's. Measure the gap glyph to glyph; the boxes
  say nothing useful.
- **`lib/rail.ts`** — the left rail's width, and the breathing room it gets on
  a wide display. The rail is a flat quarter of the window
  (`RAIL_FRACTION`), which reads fine on a laptop and badly past about
  1500px, where the content ends up pinned into the corner beside a very wide
  gallery. From `WIDE_MIN` to `WIDE_FULL` the rail claims up to 88px more
  width and spends **all** of it on a left inset, so the content column keeps
  exactly the width it had at a flat quarter and simply sits further in; the
  chevrons pull further from the rail's right edge and the list's type grows
  on the same ramp. Ramped rather than switched at a breakpoint because the
  rail's width sets the canvas width, and a step change would reallocate the
  drawing buffer and jump the teaser mid-resize.
- **`components/Gallery.tsx`** — the R3F `<Canvas>` scene: infinite-scrolling
  image planes with bend distortion, additive-blended RGB shift, and a cursor
  swirl/chroma effect (desktop only; its numbers live in `lib/pointerFx.ts`,
  shared with the intro shape). Teasers show the project thumbnail; the
  active one swaps in a looping video at 1.5x (`lib/teaserVideo.ts`;
  it ran at 3x until 2026-12, then at 1x) or cycles the
  project's thumbnail then its gallery stills, a hard cut every `SLIDE_MS`
  (1.1s, shared with the grid's cells; `lib/teaserSlides.ts`), but only while the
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
  a teaser more upright rather than less. **There is one resting size,
  open or closed.** An open project used to blow the active teaser up to fill
  the canvas and push its neighbours off the ends; it doesn't any more —
  opening shrinks the *canvas* instead, to a column down the left of the
  project, and the teasers keep exactly the sizing they have at rest. So a
  200px column shows a 200px teaser with as many of its neighbours above and
  below as fit, which is the whole point of it: the strip along the bottom of
  the project is gone, and this is what replaces it.
  **Each teaser in that column is named.** The titles are DOM
  (`GridLabels`), the same layer the grid's are, and the column *replaces*
  the strip's gap rather than adding to it: once every teaser carries a
  title, the gap is `COLUMN_LABEL_BAND + COLUMN_AIR` — the type plus a little
  air — not the strip's own 36px of nothing plus all of that. The type is set
  at the grid's own floor (15px). It started at 11, reasoning that every
  pixel here is a pixel of the picture above it, which had the trade
  backwards: a name nobody can read is not worth the room it takes at any
  size, and while a project is open these are the only titles on screen. Added, the
  column lost a teaser and a half to its own labels; this way the titles take
  the air that was already there and five teasers still fit. They fade in
  over the last third of the open move (`anim.t > 0.62`), so the labels
  arrive once the column is a column rather than travelling with it.
  **The column answers the hand, and says which project is open.** Both only
  in the resting column (`inColumnForm` — landscape, open, and not on the way
  anywhere; mid-move the teasers are travelling and changing size already,
  and a second thing moving them reads as a wobble). A hovered teaser swells
  by `COLUMN_HOVER_GROW` on a per-item ease (`COLUMN_HOVER_EASE`); the hover
  test is its own (`colMouse`) rather than the gallery's `mouseOn`, which is
  deliberately false while a project is open. And each teaser's picture lifts
  inside its own frame as the column scrolls (`COLUMN_PARALLAX`, a *tiny*
  lift — the room comes out of the crop, see `applyCover`).
  **The open project's teaser is marked by a black triangle at the very left
  of the window** (`COLUMN_MARK_W` / `COLUMN_MARK_H`), pointing at it, drawn
  in the DOM by `GridLabels` from what the scene publishes
  (`GridLabelLayout.mark`) and brought up on the titles' own fade. Two marks
  came before it and both were wrong the same way — they touched the work.
  Holding every other teaser back to 0.55 reads as the rest being
  *unavailable* rather than as this one being where you are, and it dims a
  column of photographs that is the only picture on screen beside the
  project itself; a rule above and below put two lines on the picture's own
  edges. The triangle is off the pictures altogether, in the margin the
  column already leaves at the window's edge.
  It points at **the project that is open**, not at whatever the column is
  centred on (`openIndex`, which `PortfolioApp` works out from the open
  slug — not `engine.activeIndex`). The two are the same teaser the moment a
  project opens and part company the moment the column is scrolled, and the
  mark names the thing you are reading, which does not change because you
  looked up the list. So it travels with its teaser, and stands down when
  that teaser has scrolled out of the column — there is nothing left for it
  to point at, and an arrow parked at the edge names whatever happens to be
  there. `mark.on` is cleared every frame and set again by that item, since
  the placement loop skips anything well off screen and a mark left from
  the last frame would stick.
  It is centred on **the teaser and its title together**, not on the
  picture: the two are one row, and an arrow level with the picture alone
  points above the thing it names. A title is one line or two depending on
  the name, so its height is the DOM's to know — the scene publishes which
  item is marked and `GridLabels` reads the label's own height back. Drawn
  as borders on a zero-sized box rather than as an SVG or a rotated square:
  three numbers, no file, and nothing that has to be clipped at the very
  edge, which is the one place this must not be.
  **Corners.** Teasers are rounded by a `roundRect` alpha mask in UV space
  (`makeCornerMask` / `drawCornerMask`, radius `CORNER_RADIUS` in plane px, so
  it reads large on a 200px column teaser and quiet on a full-width one). Not
  geometry — the plane's vertices are already spoken for by the bend and the
  swirl — and not a fragment shader, which would cost the additive channel
  trick.
  Two things about it are load-bearing, and both were learned the hard way.
  **The canvas is one fixed 1024 square that is never resized** — see the
  gotchas; resizing it per frame is what painted chains of blobs across every
  teaser. **It is square, with the plane's aspect carried by the radii
  instead**: the mask is stretched over the plane, so a circular corner has
  to be drawn as an ellipse (`CORNER_RADIUS / width` across,
  `CORNER_RADIUS / height` down) that the stretch straightens out. Drawing a
  round corner and letting the stretch have it gives a 16:9 plane elliptical
  ones.
  It is still **redrawn for the size the plane is actually being drawn at**,
  every frame, which is why it is an object with a draw call rather than a
  texture built from a prop — `CORNER_MASK_DRIFT` keeps that from being an
  upload a frame. And it carries no mipmaps (`LinearFilter` both ways): a mip
  chain rebuilt on every redraw is wasted work and one more thing that can be
  stale, and the curve is drawn close to the resolution it is shown at by
  design. The texture object never changes, so nothing re-renders — only its
  pixels do. `corner-test` measures the curve's radius on both axes, in plane
  px, by reading the mask's alpha back; judging a corner by eye is how the
  stale-size bug survived.
  The canvas clears to **`#F8F8F8`**, and so does the box behind it: the field
  the teasers sit on is a shade off the white rail beside it, which is what
  separates the two columns without a rule between them. (The `#000000`
  backing plane is unrelated and must stay black — see the Theme section.)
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
- **`components/GridLabels.tsx`** — the project names under the teasers,
  both in the grid and in the open project's column. DOM, not geometry: the
  canvas has carried no text since the titles came out of it, and a wrapped,
  clamped line of type at a dozen pixels is something the browser does for
  nothing and three.js does with a font payload, a geometry per title and no
  wrapping at all. `Gallery` publishes where each label goes
  (`GridLabelLayout`, screen px inside the canvas box) and this reads it on
  its own rAF, so a title tracks its teaser through the morph, the reflow and
  the scroll without React re-rendering once. Clamped to two lines, which is
  exactly what the grid reserves for it, and the leading is the one
  `Gallery` derives that band from (`GRID_LABEL_LEADING`) so the two cannot
  disagree about how tall two lines are. Mounted only while there is a grid
  or an open project, and kept a beat past closing so the labels can go out
  with the teasers. It also draws the triangle that marks the open project's
  own teaser in the column, from `GridLabelLayout.mark` — same layer, same
  rAF, and the layer is named `data-gridlabels` because it no longer holds
  only titles, and a probe that found it by "every child is a title" stopped
  finding it the moment the mark moved in.
- **`components/Menu.tsx`** — the project list, and nothing else: every title
  in the portfolio, scrolling in lockstep with the teasers beside it, with
  the active one enlarged at the centre. It used to be a rail with a brand
  block floating over the top of it — the monogram, the wordmark, a Filters
  button and Reel / Resume / Contact — and the list running in what was left
  underneath. All of that is in `SiteNav` now, so the column holds only the
  work and the list runs the full height of it. The rail is **white**
  (`bg-white text-black`); the filter panel that slides in over it is the one
  dark surface left.
  **The active title is marked by being bigger, not by being inverted.** The
  highlight it replaces was a white pill behind black type, which on a white
  column would be invisible and on any column answers the wrong question: it
  says "this one is selected", when nothing here is selected — the list is a
  position, and what moves is which title you are at. Size says that, and it
  says it continuously, so a title grows into the centre and shrinks out of
  it as the teasers beside it do the same. There is one type size and one
  scale: `focusSize` is what the centred title is set at and everything else
  is that divided by `FOCUS_SCALE`. The active row also carries
  `aria-current="true"`, written imperatively from the frame loop — it is the
  only machine-readable thing that says which item you are on, now that the
  pill is gone.
  The list dissolves at top and bottom through a **mask on the list layer
  itself**, not gradients laid over it: overlays only hid rows while
  everything above them was opaque, and anything above the list that fades
  spends those frames letting the unmasked rows beneath it show. The ramp
  holds high for most of its length and collapses over the last fifth — a
  straight ramp left the fourth row out at alpha 0.16 and the fifth at 0.08,
  invisible on a light page as much as on a dark one.
  Prev/next chevrons dock at the list's right edge, centred on the active
  row, and the text column stops short of them by the title's **scaled**
  width rather than its resting one — the title that matters is the one that
  would overlap. On a wide display everything anchored to the rail's left
  edge moves in together and the list's type grows, on the one ramp in
  `lib/rail.ts`.
  Opening the filters slides this block out (left in landscape, down in
  portrait) and `FilterPanel` in from the opposite edge, inside one clipped
  box; both stay mounted, since the rail's own metrics are measured here and
  passed in.
  Landscape and portrait are materially different layouts, not just a CSS
  breakpoint: a phone held upright gives this half a narrow window, so the
  list's spacing is text-based there while landscape spaces rows so the
  fade-out radius lands at the region's edges.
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
- **`lib/reel.ts`** — the landing reel's Gumlet id (`REEL_BACKDROP_EMBED`),
  in a file of its own because a constant exported from `IntroCube` would
  drag R3F in behind it. There was a second, the full 4m35s reel the
  navbar's Work Reel link opened flat and full-screen (`ReelOverlay`,
  `REEL_WATCH_EMBED`); both went with that link on 2026-12-07, and the
  history has them.
- **`.title-type`** (`app/globals.css`) — the open project's own title and
  every heading down its story: -0.03em of tracking and 0.98 leading, so a
  line of large type reads as one shape. Near the navbar wordmark's
  `tracking-tighter` (-0.05em) and deliberately short of it — these are
  sentences to read rather than a mark to recognise, and at the wordmark's
  value a title's own words begin to touch. One class rather than a pair of
  utilities on four headings, because the four have to agree and the `h1`
  lives in `ProjectModal` while the rest are in `ProjectPortableText`.
- **`components/project/`** — the project itself, which is not an overlay:
  `ProjectModal` is the right-hand side of the work's own region, with the
  teaser column (`teaserColumn` in `PortfolioApp`, about 200px) down its
  left. Under the title, `ProjectHead` (in `ProjectModal`) shows the
  project's thumbnail with rounded corners and a row of labelled facts under
  it. Roles is always "Creative Direction", then the project's tags as
  comma-separated words, not pills. The order turns on Awards: with them it
  is Client, Industry, Roles, Awards; without them it is Client, Roles,
  Industry, so Industry closes the row flush right and the long Roles list
  is never at an edge (asked for on 2026-12-07).
  Client, Industry and Awards are plain text fields in the studio's
  `project` schema. An empty one is left out, and from `md` up the row
  divides into as many columns as are left, the last set flush right. Below that, `ProjectGallery` (the image/video slider),
  `ProjectPortableText`, `ProjectColumns` (the `columnsContent` groups from
  Sanity, each with an optional title (`intro`, an h2 centred over the
  group with a 2px rule as wide as its words), and each column switched
  between **Body** and **Video** (`column1Type`, `column1Video`, a pasted
  Gumlet embed; unset means Body, which is every column older than the
  switch). A column video pauses when the project closes, for the reason
  below: **1**, 2 or 3 columns, where **1 Column is not a column at all** —
  it is a second body field, with full-size type and image spacing, so an
  author can put running copy *after* a group without it inheriting the
  group's centring. Each body column also carries a **Padded** checkbox
  (`column1Padded`, ticked when a column is created; **unset counts as
  off**, because the studio draws an unset box as unticked and an author
  who sees it off expects it off — reading unset as on padded NoHo's first
  image while its box looked empty): padded, a 1
  Column group is held to a centred 75ch and a 2-column cell keeps its
  `p-6`; unpadded, both run to the group's own edges with no inset at all,
  so an unpadded single column lines up with an unpadded pair beneath it
  and an image is not shrunk to a line's width. Not offered on 3-column groups, which have no inset to remove. The option is in the shared studio schema
  (`src/sanity/schemaTypes/columnsContentField.js` in the box-creative
  repo, which also renders it on box-creative's own site from the same
  dataset — change the two together or a 1-column group shows there as a
  two-column grid with an empty cell) and `ScrollHint` — "SCROLL" turned a quarter turn, standing at the
  bottom right of the project's region (`HINT_BOTTOM`), at the nav row's
  width (`right-5 w-11`). It is given a box of its own (`HINT_HEIGHT`) to
  rotate inside, or half its length would spread past its end, and it stands down below `MIN_HEIGHT` (520px), where the
  window has no room for the column and the hint both.
  **There is no prev/next strip along the bottom any more.** The teaser
  column is what replaced it, and the chevrons beside the list are how you
  move along the portfolio; `ProjectStrip.tsx` is deleted, and its own
  engine, wrap and recentre-after-idle with it. The way out and the way on
  are a **row at the top left** of the project's region, against the
  column's edge — a column down the left of a region that starts 200px in
  would have run down the middle of the page. Each button expands
  circle-to-pill on hover through a grid column animating 0fr to 1fr, which
  (unlike a width transition) tracks the condensed face's real width, so
  there is no tail of empty pill.
  The sheet scrolls with eased wheel input (`lib/useSmoothScroll.ts`; touch
  and keyboard stay native) and blocks marked `data-reveal` animate in on
  entry (`lib/useReveal.ts`). Closing a project only fades the sheet —
  nothing unmounts, deliberately, so the players survive the gallery's
  return to full width — which means a video left running goes on being
  *heard* over the portfolio behind it. `ProjectGallery` takes `active` and
  pauses on the way out for that; it also positions its hover hint on
  `mouseenter` as well as on `mousemove`, because the column slides out from
  under a stationary cursor and no move event ever follows.
  That hint is **portalled to `document.body`**, and has to be: it is placed
  in window coordinates, and `fixed` inside the project resolves against the
  project, which is itself translated inside the translated work region. It
  used to subtract the region's offset to compensate, which was right until
  the sheet started sliding and became the nearer transformed ancestor — at
  which point the pill sat a teaser column away from the cursor it is meant
  to ride. `offsetParent` cannot be asked instead: it is specified to return
  null for a fixed element. Portalling out is the one fix that cannot drift,
  because nothing is left between the pill and the window.
- **`lib/magnetic.ts`** — `useMagnetic`: the lean toward the cursor, now on
  all three of the navbar's controls rather than on one way-in button. A rAF
  lerp, not a CSS transition — a transition chases a value the pointer has
  already left and so arrives late by its own duration, which on a pull this
  small is the whole effect. It writes only `transform`, and subtracts its
  own displacement before measuring, so the pull is toward the element's
  resting place rather than toward wherever it has already crept. Off for
  coarse pointers and under reduced motion.
- **`lib/useReveal.ts`** — the entrance for `data-reveal` blocks in the open
  project. **No inset**: anything with any part of it in the window is in.
  It used to hold back until a block was a tenth of the window clear of the
  bottom, which existed to keep an entrance from finishing under the fixed
  prev/next strip; that strip is gone, and the inset only meant something
  already on screen sat there blank. Rearming (so the next project animates
  in again) waits `REARM_MS`, which must stay at or above `OPEN_MS`: it used
  to happen the instant the sheet was hidden, back when the sheet faded, and
  once the sheet slid off instead every block inside it was visibly blanking
  out on the way — which read as the project fading even though it wasn't.
  The reset itself is transitionless (`.reveal-rearm` in globals.css): it is
  a reset, not an entrance, nothing is on screen to see it, and transitioning
  a whole sheet's worth of blocks at once measured as a ~180ms frame.
- **`lib/PageScroll.ts`** — the page's own move: the one journey the site has,
  from the landing down on to the work and back. Deliberately not the
  document's scroll (nothing here is a document; both layers are `fixed` and
  *placed* by this number) and, since 2026-12-02, deliberately **not a scroll
  at all**. It began as one, and the wheel could not be told apart from the
  gallery's own: a notch on the landing scrolled the teasers of a gallery
  nobody had arrived at, and the journey and the list fought over every
  gesture. So the page answers nothing but the two controls that name where
  they are going — `end()` (the navbar's Portfolio pill) and `home()` (its
  logo) — and the wheel belongs to the gallery, always. `input()` and
  `release()` are gone.
  That makes it a **tween, not a chase**: a duration (`GLIDE_MS`, 1500ms) and
  an ease, from wherever it is to wherever it was sent, with the duration
  taken proportional to the share of the travel left so an interrupted
  journey back doesn't take as long as the whole one. Cubic in-out, not the
  quintic the `ScrollEngine` lands on an item with — a quintic is almost flat
  for its first quarter, which over a journey this long is nearly half a
  second in which a button that was just pressed appears to have done
  nothing. `locked` flips the moment the journey is *committed*, not when it
  arrives: by then the visitor has asked for the work. `setMax` carries the
  position across a resize as a share of the travel rather than in px, and
  `jumpToEnd` is a direct link to the work with no journey to watch.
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
  field directly from outside. `Gallery` and `Menu` both ask
  `shouldLoop` the same question and drop their own wrap — the gallery's
  nearest-wrapped-copy placement and the menu's repeated node strip — so the
  two agree about where the ends are. (`project/ProjectStrip` was the third
  asker; it is deleted.) Scrolls land on an item in one motion:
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
  `Gallery`'s own `useTeaserVideo` owns one element and swaps its source, which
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
  `lib/tags.ts`). **Teasers are moving from the gallery slider to the columns.** While a
  project's slider has anything in it, the slider is its teaser exactly as
  before and the columns are ignored. Once it is empty, the teaser is
  whatever the author ticked **Include in teaser slideshow** on
  (`column1Teaser`, off by default): a Body column gives every image in it,
  a Video column its video, in reading order (`teaserMedia`). One kind plays
  as `video` or `slides` always have; both kinds become a `sequence` that
  `Gallery` steps through — a run of stills once round, a video once through
  (done when its looping playhead wraps), then the next — with the
  thumbnail opening it. The grid cells play a project's first video, or its
  stills, rather than the sequence. When the sliders are gone, so is the
  `hasGallery` branch. Gallery `imagesSlide` entries (multi-image uploads) are
  flattened into single slides here, so nothing downstream knows about them.
- **`lib/routes.ts`** — every URL on the site and the one place that maps
  between them and app state. There are two: `/`, and `/<slug>` for an open
  project, plus `?panel=resume|contact` for the two overlays (a query,
  so an overlay keeps whatever page it was opened over, and back closes it
  rather than leaving the page).
  **The work has no address of its own.** It was `/work`, and that was a
  page-level URL for something that is not a page: the landing and the
  gallery are two layers of one screen a viewport apart, and travelling
  between them loads nothing. So `/` is the site, and the only thing the
  address still carries is which project is open — which is the one thing
  anybody links to. `Route` lost its `portfolio` flag with it, because there
  was nothing left for it to mean.
  A single segment can only be told from a mistyped address by asking the
  dataset, which the route segment does (`lib/projectSlugs.ts`, cached for
  five minutes), so `/nonsense` is a real 404. It used to open the gallery
  with a 200, and every probe a scanner sends got a page back, which is
  what web filters distrust (see the preamble). If Sanity can't be reached
  the address is let through rather than 404ing every project. The slug
  list uses the portfolio's own filter, so an address is real exactly when
  the gallery can open it.
  One cost, accepted on purpose and worth knowing before changing this
  back: since the landing and the work share one
  history entry, Back from the work leaves the site rather than returning to
  the landing — the navbar's logo is the way up, as it is for every other way
  of being at the work. `applyRoute` is written to match: a pop to `/` closes
  whatever is open and leaves the page exactly where it stands, because `/`
  cannot say which of the two layers you are on.
  `LEGACY_PATHS` / `legacyRedirect` carry *every* segment the work has lived
  under — `/experiential`, `/branding`, `/portfolio` and now `/work` — over
  with a 307, with or without a slug after them: the projects never moved,
  and a link someone was given should not 404. Add to that list rather than
  replacing it whenever the path changes again. It doubles as the reservation
  on those four words, since a project slugged one of them would be shadowed
  by its own history. Call `legacyRedirect` *before* `routeFromSegments`, or
  an old one-segment address parses as a slug nothing carries.
  Also the document titles, and there is one for the whole page: `/` is the
  site's own title whether the visitor is on the landing or down at the work,
  because no address tells those apart any more. Only a project titles
  itself.
  No `"use client"`: the route segment reads it on the server.
- **`app/[[...path]]/page.tsx`** — *every* address resolves to this one page
  component, which validates the segments (`notFound()` otherwise, see
  `app/not-found.tsx`) and sets the title and canonical. The app then moves
  its own URL with `history.pushState` and plays `popstate` back into state
  (`go` / `applyRoute` in `PortfolioApp`). See the hard rules for why.
- **`lib/analytics.ts`** — the GA4 measurement id, loaded in `app/layout.tsx`,
  plus the `page_view` event every in-app move sends (the page never reloads,
  so gtag's own page view only ever fires for the address the visitor arrived
  on, and `page_location` has to be passed explicitly or every move is
  reported as that first address), and `reachedWork`. That last one is an
  *event*, not a page view, because the work has no address of its own any
  more: inventing one for the sake of the count would put a URL in the
  report that nothing can be linked to. It is the one move on the site worth
  knowing about that leaves no trace in the address bar. Measured directly rather than through a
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

**The whole site is light.** There is no dark chrome left to flip and no
dark surface anywhere — the rail went white with the restructure and the tag
panel followed it, so black is type and strokes, and white is ground.

- **the page itself** is white (`html, body` in globals.css, and the
  `themeColor` that matches it). That is the first paint: the app is
  client-only, so until its bundle mounts that rule is the whole page, and
  it used to be near-black — the site opened on a dark field and then turned
  over. `body`'s `color` follows it to black, which is the default for
  anything that sets none, and now every panel agrees with it;
- **the landing** — a white plate with black type and a black mark knocked
  out of it. `WeatherPanel`'s tints came straight across when it flipped
  (`black/55` there is the `white/55` it was) and it is used nowhere else,
  so it has no second caller to keep in step;
- **the rail** (`Menu`) — white, black type, the active title marked by size
  rather than by a filled pill. The `#070707` `main` it used to sit on is
  gone;
- **the teaser field** — `#F8F8F8`, on the canvas's clear colour and on the
  box behind it alike. A shade off the rail, which is what separates the two
  columns without a rule between them;
- **the open project** — `components/project/` plus the back / prev / next
  row in `PortfolioApp`, which lives there but is gated on `opened`. A white
  sheet with black type;
- **`InfoModal`** — both panels are black type on an **85% white** backdrop.
  The résumé is a white sheet ringed in black; Contact has no background of
  its own and sits on the backdrop with the psychedelic effect showing
  faintly through it. They used to be inverted relative to *each other* —
  white sheet against white type over the effect — which is why the tokens
  are stated rather than inherited;
- **`FilterPanel`** and its tag pills — white, black type, an active tag
  inverted to black-on-white. It was the last dark surface;
- **the 404** (`app/not-found.tsx`) — white, with one way out. It had two
  buttons, "Start over" and one to the portfolio, which are the same address
  now.

**Five colours in all of this are *mechanisms*, not theme, and must never be
swapped:**

- the custom cursor's `#fff` ring and dot (`globals.css`) — under
  `mix-blend-mode: difference` white is a full inversion and black a no-op,
  so swapping it makes the cursor disappear;
- the gallery's `#000000` backing plane — what the additive R/G/B channels
  sum against, whatever the canvas clears to. Painting it white clips every
  teaser to flat white (measured: centre pixel 255,255,255);
- the corner-mask canvas fill — white as an alpha operand, not as a colour;
- `Menu`'s list-layer mask gradient — again alpha, not colour;
- the **black page behind the landing's plate**, and its opaque tint — what the mark's holes show
  before the reel arrives and if it never does (see the gotchas). A white
  page there leaves the mark invisible rather than filmless.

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
- **Page metadata inherits, so leave `robots` alone.** The root layout is
  the only place it is set — route metadata sets only a title and a
  canonical — so whatever the layout says is what every URL on the site
  says, including routes added later. It said `noindex, nofollow, nocache`
  until the launch and `index, follow` since (bar a few hours on
  2026-12-08). Change it there and in `public/robots.txt` together, and
  verify it in the served HTML rather than assuming. Never add a Disallow:
  see the preamble for why the crawl has to stay open.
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
- **Never resize a canvas that is backing a live texture.** The teasers'
  corner mask is a `CanvasTexture`, and its canvas used to be sized to the
  plane and so *reallocated* every time the planes drifted — which, through
  an open or a morph into the grid, is most frames. Re-uploading a resized
  canvas at that rate corrupts it: what it painted was a diagonal chain of
  pale rounded blobs marching across the face of every teaser and a
  scalloped fringe around its border, animating in as the grid assembled.
  It looks exactly like a corner-radius fault and is not — the canvas holds
  a clean white roundRect at every size, which is measurable: sample its
  alpha and the interior is 255 everywhere. Nor is it mipmaps; turning those
  off helps and does not fix it. The fix is one fixed 1024 square canvas
  that is never resized, with the plane's aspect carried by elliptical
  corner radii instead, so only the path inside it ever changes. Diagnose
  this class of thing by setting `material.alphaMap = null` on every mesh
  from the console: if the marks go, they are the mask, whatever they look
  like.
- **A UV corner mask has to be redrawn for the size the plane is actually
  drawn at.** The teasers' rounded corners are a `roundRect` alpha mask built
  per aspect — and it used to be built from the resting size React writes, so
  for the whole length of the open/close move the curve belonged to the size
  the planes had just *left*. Opening a project stretched a full-width mask
  down into a 200px column (the radius shrank with it, then jumped when React
  caught up); closing stretched a 200px mask back up over a full-width plane,
  a 4x magnification of a curve drawn at 200px, which is what read as a huge,
  jagged, pixelated corner that then popped back to the right one. The fix is
  `drawCornerMask` in the frame loop, for the live lerped size, with
  `CORNER_MASK_DRIFT` keeping it from being an upload every frame. The texture
  object never changes, so nothing re-renders — only its pixels do.
- **A transformed ancestor is the containing block for `position: fixed`
  descendants.** The work's region (`[data-work]`) is placed by a
  `translateY`, so anything `fixed` inside it — the project's nav row, the
  scroll hint — resolves its `top`/`left` against *that box*, not the window,
  and travels with the page. That is wanted here (the controls belong to the
  project, not to the viewport), but it means a `fixed` element that is
  meant to stay put must live outside the region: the navbar does, and is
  written to its own transform instead.
- **`aspect-square` resolves to zero against a stretched height, and a
  control clipped to nothing still computes as correct.** The navbar's reset
  X is a circle of the pill's height. Stretching it to the flex line and
  letting `aspect-square` take the width from that looks exactly right and
  is not: a flex item's widths are resolved before `stretch` gives it a
  height, so the ratio has nothing to work from. The button measured a
  perfect 53.8 square — and its own wrapper, whose width came from the same
  dead end, clipped it away to nothing, so the control was invisible while
  every computed style said it was there. A probe that measures the control
  and not the box around it will agree with the bug. The size is measured
  off the pill instead (`pillH`), which is also how its width is done.
- **Tailwind's `width: auto` cannot transition, so a label that changes has
  to be measured.** The navbar's one pill reads Portfolio on the landing and
  `Tags / 27 shown` at the work; with an auto width it jumped between
  them and took the links beside it along. Both labels are laid out
  hidden at the real type size and read back (`pillW` in `SiteNav`), and the
  button's width is set from whichever is current. Two things that bit while
  doing it: an `opacity: 0` label still contributes to `innerText`, so the
  inactive one needs a transitioned `visibility: hidden` as well or the
  button announces "PortfolioTags / 27 shown"; and a control clipped to
  zero width is still clickable, so the reset X's wrapper drops its
  `pointer-events` too. Re-measure on `document.fonts.ready` — the first pass
  measures the fallback face.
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
- **The open/close hand-over has to be asked of the numbers, not of the
  clock.** Plane size and pitch are React's at rest and the frame loop's
  while anything moves them, and the switch used to be `anim.animating`.
  That is one frame too early in both directions: `opened` commits on the
  move's *first* frame, so React's sizes belong to the destination for the
  whole of it — and the move ends on a timer, so for the two frames between
  the last eased frame and React's commit neither side was in charge. The
  loop had stopped writing scale, so the planes kept the full size it last
  wrote, while the pitch fell back to React's stale column spacing of about
  a fifth of that: five teasers landed in one rectangle, and five additive
  teasers sum to pure white. That was the flash on every close — measured,
  not guessed (`flash-test` reads the canvas's centre pixel and counts the
  lit planes covering it, every frame, through an open and a close). The fix
  is `stale` / `liveLayout` in `Gallery`: the loop stays in charge until what
  React has committed agrees with the live resting size, which it does at
  rest in either form and in both directions.
- **A transparent source renders as a black teaser.** The gallery sums
  additively-blended R/G/B planes over the opaque black backing, so wherever
  an image is transparent the channels add nothing and the backing is what
  shows — NoHo B.I.D.'s first still is black artwork on a transparent ground
  and came out solid black. Painting the backing white is not the fix: the
  channels sum *on top of* it and every teaser clips to flat white (measured:
  centre pixel 255,255,255). `overWhite` in `lib/textures.ts` puts the ground
  under the artwork before the texture reaches the GPU instead, for both
  thumbnails and cycled stills. That file's `applyCover` also takes the
  column's parallax `lift`: the room for it is taken out of the cover crop
  (`PARALLAX_ROOM`) rather than by moving the plane, so a picture that lifts
  inside its frame still fills it at both extremes.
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
