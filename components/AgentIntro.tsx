"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import IntroCube from "./IntroCube";
import WeatherPanel from "./WeatherPanel";
import type { Greeting } from "@/app/api/greeting/route";
import { MARK_AT, MARK_MS, rise } from "@/lib/entrance";
import {
  CUES as FILM,
  DURATION as FILM_DURATION,
  RECT_SHARE as FILM_RECT,
} from "@/motion/aw-logo/scene.mjs";
import { createPlayer } from "@/motion/aw-logo/web/player.mjs";

// The landing used to be a *gate*: a full-page plate at z-80 over the work,
// with its own copy of the nav along the bottom and a Portfolio pill in the
// middle of it, which faded off the portfolio when the pill was clicked.
//
// It is the top of one page now. The work is not behind it, it is *under* it,
// and the way down is the Portfolio button in the bar (see PageScroll): the
// page itself never answers a wheel or a drag, because on the landing a wheel
// would scroll the teasers of a gallery nobody has arrived at yet. The row of
// links along the bottom is gone too, because that row is the site's one
// navbar now and it travels (see SiteNav). What is left here is the landing
// itself: the mark with the reel inside it and the visitor's own weather
// above it.
//
// It had a black stroke contouring the window with a "scroll for portfolio"
// tab breaking its bottom rule. Both went when the scroll did: the note was
// an instruction for a gesture that no longer does anything, and the stroke
// was the thing the note needed to sit on.

// The longest the arrival waits for the reel's first frame. Past it the page
// comes in anyway: the tint is opaque until the mark has scaled up, so a reel
// that lands late is never seen arriving.
const REEL_WAIT_MS = 2500;

// The logo film: the AW mark building itself, black on white, scaling up,
// pouring into a parallelogram, a rectangle and a pill, and then running all
// of it backwards to an empty frame. It is drawn live, a frame at a time, by
// motion/aw-logo's own player from the same scene its MP4 is rendered from —
// so there is no clip to re-render and host, it is sharp at any size, and its
// cue times are read straight off the scene: a hold changed in
// motion/aw-logo/scene.mjs moves the film and the reel's cues together.
// It used to be that MP4, served from public/, with the cues copied into a
// JSON file by the render.
const FILM_ASPECT = 16 / 9;
// A frame that took longer than this (a background tab, a debugger) is
// counted as this, so the film resumes rather than leaping ahead.
const FILM_MAX_STEP = 0.1;
// How long after the arrival begins the film starts. Its first frame is
// blank white, so until then the landing is the page and its two rows.
const FILM_DELAY_MS = 800;

// The tint over the reel. Opaque while the mark is small, so the build and
// the unbuild read as black ink; let down to this while it is large, so the
// reel shows through it. Nothing: the reel is shown at its own brightness,
// with no black left over it (it was 35%, from when the reel was a dimmed
// backdrop behind type). It eases over the film's own scale (`FILM.fade`),
// opening as the mark grows and closing as it shrinks back, and the reel
// runs only while the tint is anything but opaque: it starts as the tint
// begins to open and is paused once it has closed, so it is never seen to
// start or stop.
const TINT_LIT = 0;
const TINT_MS = Math.round(FILM.fade * 1000);

// The pill is held for the whole reel. The reel starts from the top as the
// mark begins to scale up (`FILM.reelOn`), and the film waits on the pill
// until the reel has only `REVERSE_LEAD` left to run — the time the film
// takes, running backwards, to get from the pill to the moment the mark
// starts to shrink (`FILM.reelOff`). So the reel's last frame arrives just as
// the mark closes over it, whatever the reel's length: it is read off the
// video element, not stated, and a new asset changes the hold by itself.
// The wait is timed by the video's own clock rather than the film's, so a
// reel that stalls to buffer stretches the hold instead of being cut short.
const REVERSE_LEAD = FILM.reelOff - FILM.holdEnd;

/**
 * How much of the reel is left to run, or null when there is no reel to time
 * the hold against — none yet, its length not known, or paused for a reason
 * of its own (a browser that refused to autoplay it). Then the pill is held
 * for the scene's own `TL.hold`, as if there were no reel at all.
 */
function reelLeft(video: HTMLVideoElement | null): number | null {
  if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return null;
  if (video.ended) return 0;
  if (video.paused) return null;
  return video.duration - video.currentTime;
}

// How far the reel's box is drawn outside the film's, each side, so a box
// that lands a pixel off still has picture under every hole instead of a
// hairline of page showing through an edge. It no longer decides the
// framing: the reel's own frame is fitted to the film's 16:9 rectangle
// (`FILM_RECT`), and the box only has to reach past the logo's tips, where
// IntroCube mirrors the picture to fill it.
const VIDEO_BLEED = 15;

/**
 * How far the two rows are held inside the window. The page uses it too — it
 * is what the navbar's resting position is measured from, so the weather and
 * the navbar are the same distance inside their own edges.
 *
 * It used to be two numbers: the stroke's inset, and the air between the
 * stroke and the rows. They were only ever used added together, and with the
 * stroke gone there is nothing for the first of them to be the inset of.
 */
export const landingEdge = (width: number) => (width < 640 ? 26 : 34);

// When the chevron at the foot of the landing arrives, after the navbar's
// own items have risen in.
const CHEVRON_AT = 1600;

/**
 * The landing: the AW logo film with the sizzle reel playing inside it and the
 * visitor's own weather above.
 *
 * The reel is not composited into the mark — it is simply behind it, and the
 * mark is a hole. A white plate covers the whole section with
 * `mix-blend-mode: screen` over the reel's box, and the logo film plays inside
 * the plate: under screen, white stays white whatever is beneath it and black
 * resolves to exactly what is beneath it, so the plate and the film's white
 * read as one page and its black shapes read as windows cut through it.
 *
 * What the windows show is the tint's business. It is opaque black while the
 * mark is small, so the build and the unbuild are plain black ink; as the
 * mark scales up the reel starts from the top and the tint lets down to
 * TINT_LIT, the film holds on its pill for the whole of the reel, and as the
 * mark scales back down the tint closes over the reel's last frame and the
 * reel stops. The film loops, and so does all of that, read off its own
 * playhead — except the length of the hold, which is read off the reel's.
 *
 * That only holds while nothing between the plate and the canvas isolates
 * the blend — see the stacking gotcha in CLAUDE.md. The plate and the tint
 * carry no z-index for that reason, and the copy layer under them is
 * positioned after them in source order instead.
 *
 * Three rows: the weather sits at the top, the navbar rests at the bottom
 * (rendered by the page, not here, because it leaves), and the film fills
 * the height the two leave between them, centred across the window. On a wide window the weather is one row the navbar's own height and
 * that centre is the centre of the window; on a phone it stacks to three
 * rows and the centre moves down to suit, which is why the band is measured
 * rather than stated. Stating it as the navbar's height — on the grounds
 * that two equal bands centre the mark for free — simply clipped the
 * weather off the top of every phone.
 */
export default function AgentIntro({
  width,
  height,
  navH,
  edge,
  gutterPx,
  reelOn,
  warp,
  entered,
  onEnter,
  onDown,
}: {
  width: number;
  height: number;
  /** The band the navbar occupies, top and bottom. Measured, not stated. */
  navH: number;
  /** How far the two rows are held inside the window. */
  edge: number;
  /** The navbar's side gutters in px, when it has its own (see SiteNav's
   *  `gutterPx`): the weather row takes the same, so the landing's two rows
   *  still start and end on the same two lines. */
  gutterPx: number | null;
  /** False once the page has settled on the work: the stream is torn down,
   *  since nothing is looking at it and the gallery has its own to run. */
  reelOn: boolean;
  /** The arrival has begun. Owned by the page, since the navbar is part of
   *  the same sequence. */
  entered: boolean;
  /** Everything the arrival waits on is in. */
  onEnter: () => void;
  /** The chevron at the foot of the landing: the same journey as the
   *  navbar's Portfolio pill. */
  onDown: () => void;
  /** A nav link is under the cursor: the reel inside the mark warps. */
  warp: boolean;
}) {
  // Held until the webfonts settle, so the wordmark doesn't reflow from the
  // fallback face mid-fade; capped so a stalled font can't strand the page.
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const show = () => alive && setFontsReady(true);
    void Promise.race([
      document.fonts?.ready ?? Promise.resolve(),
      new Promise((r) => setTimeout(r, 1500)),
    ]).then(show);
    return () => {
      alive = false;
    };
  }, []);

  const [greeting, setGreeting] = useState<Greeting | null>(null);

  // Hold the rows until the lookup answers (or fails), so they arrive
  // together rather than the weather landing a beat after the buttons.
  // Capped, because a stalled request must not strand the landing.
  useEffect(() => {
    let alive = true;
    const none: Greeting = { place: null, weather: null };
    const settle = (g: Greeting) => {
      if (alive) setGreeting((prev) => prev ?? g);
    };
    const cap = setTimeout(() => settle(none), 2500);
    fetch("/api/greeting")
      .then((r) => (r.ok ? (r.json() as Promise<Greeting>) : none))
      .then(settle)
      .catch(() => settle(none));
    return () => {
      alive = false;
      clearTimeout(cap);
    };
  }, []);

  // Nothing arrives until everything it is made of is here: the fonts, the
  // weather, the navbar's measured height and a frame of the reel. Then it
  // all comes in as one sequence (see lib/entrance).
  const [reelReady, setReelReady] = useState(false);
  const onReelReady = useCallback(() => setReelReady(true), []);
  const [reelWaited, setReelWaited] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReelWaited(true), REEL_WAIT_MS);
    return () => clearTimeout(t);
  }, []);
  const ready =
    fontsReady &&
    greeting !== null &&
    navH > 0 &&
    // Off the landing (a link straight to a project) there is no reel to wait
    // for.
    (reelReady || reelWaited || !reelOn);
  useEffect(() => {
    if (!ready || entered) return;
    // Two frames, so the hidden state has been painted and there is something
    // to transition from.
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(onEnter);
    });
    return () => cancelAnimationFrame(id);
  }, [ready, entered, onEnter]);

  // The film: started a beat after the arrival, held while the page is down
  // at the work (nothing can see it), and picked up where it left off on the
  // way back. `lit` is which half of its loop it is in, read off the
  // playhead every frame — a flag that changes twice a loop, so the render
  // it costs is twice a loop.
  const filmRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<ReturnType<typeof createPlayer> | null>(null);
  const playheadRef = useRef(0);
  // The reel's video element, while IntroCube has one: what the pill's hold
  // is timed by.
  const reelRef = useRef<HTMLVideoElement | null>(null);
  // The player lives as long as the canvas. Without WebGL2 there is no film,
  // and the plate is simply white: the landing without its mark.
  useEffect(() => {
    const canvas = filmRef.current;
    if (!canvas) return;
    try {
      playerRef.current = createPlayer(canvas);
      playerRef.current.draw(playheadRef.current);
    } catch (e) {
      console.warn("logo film unavailable:", e);
      playerRef.current = null;
    }
    return () => {
      playerRef.current?.dispose();
      playerRef.current = null;
    };
  }, []);
  const [filmGo, setFilmGo] = useState(false);
  useEffect(() => {
    if (!entered || filmGo) return;
    const t = setTimeout(() => setFilmGo(true), FILM_DELAY_MS);
    return () => clearTimeout(t);
  }, [entered, filmGo]);
  const [lit, setLit] = useState(false);
  useEffect(() => {
    if (!filmGo || !reelOn) return;
    let id = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, FILM_MAX_STEP);
      last = now;
      const prev = playheadRef.current;
      let t = prev + dt;
      // On the pill: stay there while the reel has more than the reverse's
      // lead left, and go on from the end of the hold once it hasn't. With
      // no reel to time against, the hold simply runs its scene length.
      if (t >= FILM.holdStart && prev < FILM.holdEnd) {
        const left = reelLeft(reelRef.current);
        if (left !== null) {
          t = left > REVERSE_LEAD ? Math.max(prev, FILM.holdStart) : Math.max(t, FILM.holdEnd);
        }
      }
      t %= FILM_DURATION;
      // The mark starts to open: the reel starts from the top. It was
      // rewound when it last stopped, so this is a no-op unless something
      // has moved it since (the first play that gets a frame out of iOS).
      if (prev < FILM.reelOn && t >= FILM.reelOn) {
        const v = reelRef.current;
        if (v && v.currentTime > 0.25) v.currentTime = 0;
      }
      playheadRef.current = t;
      playerRef.current?.draw(t);
      setLit(t >= FILM.reelOn && t < FILM.reelOff);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [filmGo, reelOn]);

  // A resize while the film is held redraws the frame it is held on, at the
  // new size; while it runs, the next frame does that anyway.
  useEffect(() => {
    playerRef.current?.draw(playheadRef.current);
  }, [width, height, navH]);

  // The reel runs while the mark is lit, and stops only once the tint has
  // closed back over it: nothing plays that cannot be seen. Stopped, it is
  // rewound at once rather than as the mark next opens, so the stream has
  // the whole of the build to fetch its first seconds again.
  const [reelPlaying, setReelPlaying] = useState(false);
  useEffect(() => {
    if (lit) {
      setReelPlaying(true);
      return;
    }
    const t = setTimeout(() => {
      setReelPlaying(false);
      const v = reelRef.current;
      if (v && v.currentTime > 0) v.currentTime = 0;
    }, TINT_MS);
    return () => clearTimeout(t);
  }, [lit]);

  const rowIn = (shown: boolean): React.CSSProperties => ({
    opacity: shown ? 1 : 0,
    transform: shown ? "none" : "translateY(8px)",
    transition:
      "opacity 1s cubic-bezier(0.65, 0, 0.2, 1), transform 1s cubic-bezier(0.65, 0, 0.2, 1)",
    pointerEvents: shown ? "auto" : "none",
  });
  // The rise of the film's three layers. Their fade is the veil's, below:
  // opacity on any of them would isolate the plate's blend.
  const markIn: React.CSSProperties = {
    translate: rise(entered, MARK_AT, MARK_MS).translate,
    transition: `translate ${MARK_MS}ms ease ${MARK_AT}ms`,
  };

  // Anything to draw at the top at all.
  const hasPanel = !!(greeting && (greeting.place || greeting.weather));

  const isPhone = width < 640;

  // The weather's own height, read off the row rather than worked out here:
  // it depends on the type size and on which readings came back.
  const weatherRef = useRef<HTMLDivElement>(null);
  const [weatherH, setWeatherH] = useState(0);
  useEffect(() => {
    const el = weatherRef.current;
    if (!el) return;
    const measure = () => setWeatherH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [width, hasPanel]);

  // What the two rows leave between them, and where its middle is. The
  // navbar rests at the bottom; the weather takes whatever it needs, with the
  // navbar's height as a floor so a single-row weather reads as its opposite
  // number rather than as a caption.
  const topBand = Math.max(navH, weatherH);
  const markTop = edge + topBand;
  const markBottom = Math.max(markTop, height - edge - navH);
  const centerY = (markTop + markBottom) / 2;
  const band = markBottom - markTop;
  // The film fills the height between the rows, at its own 16:9, and is
  // centred across the window; on a window too narrow for that (a phone held
  // upright) it takes the width instead and is centred in the band.
  const filmW = Math.round(Math.min(width, band * FILM_ASPECT));
  const filmH = Math.round(filmW / FILM_ASPECT);
  const reelBox = {
    width: filmW + VIDEO_BLEED * 2,
    height: filmH + VIDEO_BLEED * 2,
  };
  // The film's 16:9 rectangle, which the pill rounds off: the reel's whole
  // frame, exactly, so nothing of the picture is cropped inside the pill.
  const reelFrame = {
    width: filmW * FILM_RECT.x,
    height: filmH * FILM_RECT.y,
  };

  // A phone sets four readings on one line, so its figures are the smaller.
  const panelSize = isPhone
    ? "clamp(13px, 4vw, 20px)"
    : "clamp(17px, 1.6vw, 30px)";

  return (
    <div
      data-splash
      // Black, which is what the mark's holes show until the reel arrives and
      // what they fall back to if it never does: the plate is white, so black
      // under it is the only thing the holes can read as. A white page here
      // would leave the mark invisible rather than merely filmless.
      className="relative isolate w-full overflow-hidden bg-black"
      style={{ height }}
    >
      {/* The reel, in a box the size of the film. The wrapper is a line of
          no height across the window at the mark's own centre: IntroCube
          centres its box on its container, so a container with nothing to
          centre in puts it exactly there. */}
      <div
        className="absolute left-0 right-0"
        style={{ top: centerY, height: 0, ...markIn }}
      >
        <IntroCube
          visible={reelOn}
          playing={reelPlaying}
          warp={warp && reelOn}
          box={reelBox}
          frame={reelFrame}
          onReady={onReelReady}
          reelRef={reelRef}
        />
      </div>

      {/* The reel's tint, and the only one: opaque while the mark is small,
          TINT_LIT while it is large, easing between the two over the scale.
          Below the plate, so the plate's own blend is untouched — this is
          just black under it, the same black the page is. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 bg-black"
        style={{
          ...reelBox,
          top: centerY,
          transform: "translate(-50%, -50%)",
          ...markIn,
          opacity: lit ? TINT_LIT : 1,
          transition: `${markIn.transition}, opacity ${TINT_MS}ms ease`,
        }}
      />

      {/* The plate: white, the full section, screened over everything above,
          with the logo film inside it. The film's black is the hole the reel
          shows through. No z-index, deliberately; see the component note. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-white"
        style={{ mixBlendMode: "screen" }}
      >
        <div
          className="absolute left-1/2"
          style={{
            width: filmW,
            height: filmH,
            top: centerY,
            transform: "translate(-50%, -50%)",
            ...markIn,
          }}
        >
          <canvas ref={filmRef} className="block h-full w-full" />
        </div>
      </div>

      {/* The mark's fade in: a sheet of page lifting off it. Over the plate
          rather than an opacity on it or on the reel, either of which would
          cut the blend and turn the mark solid while it arrived. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-white"
        style={{
          opacity: entered ? 0 : 1,
          transition: `opacity ${MARK_MS}ms ease ${MARK_AT}ms`,
        }}
      />

      {/* The copy, over the plate — positioned after it in source order
          rather than lifted above it with a z-index, which would isolate the
          blend. */}
      <div className="absolute inset-0 text-black">
        {/* The weather, at the top, in the same gutters as the navbar below
            so the landing's two rows start and end on the same two lines. Its box is as tall as its contents —
            it is what the band above is measured from, so giving it a height
            would be asking the answer to size the question. */}
        <div
          ref={weatherRef}
          data-weather
          className="absolute flex items-center justify-center px-12 sm:px-20 md:px-24"
          style={{
            left: 0,
            right: 0,
            top: edge,
            minHeight: navH,
            ...(gutterPx != null
              ? { paddingLeft: gutterPx, paddingRight: gutterPx }
              : null),
            ...rowIn(entered && hasPanel),
          }}
        >
          {greeting && hasPanel && (
            <WeatherPanel
              place={greeting.place}
              weather={greeting.weather}
              shown={entered}
              size={panelSize}
            />
          )}
        </div>

        {/* A down chevron, bottom centre, in the strip of air under the
            resting navbar: the only hint on the landing that the work is
            below. It bounces gently, arrives after the bar, and is the same
            journey as the Portfolio pill — as is a wheel or a swipe on the
            landing (see PortfolioApp). */}
        <button
          type="button"
          aria-label="Go to the portfolio"
          onClick={onDown}
          className="absolute left-1/2 flex -translate-x-1/2 items-center justify-center"
          style={{
            bottom: 0,
            height: edge,
            width: 48,
            opacity: entered ? 1 : 0,
            pointerEvents: entered ? "auto" : "none",
            transition: `opacity 1s ease ${CHEVRON_AT}ms`,
          }}
        >
          <svg
            aria-hidden
            className="landing-chevron"
            width={isPhone ? 16 : 20}
            height={isPhone ? 9 : 11}
            viewBox="0 0 20 11"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M1 1.5 10 9.5 19 1.5" />
          </svg>
        </button>
      </div>
    </div>
  );
}
