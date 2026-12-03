"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import LogoMark from "./LogoMark";
import IntroCube from "./IntroCube";
import WeatherPanel from "./WeatherPanel";
import type { Greeting } from "@/app/api/greeting/route";
import { MARK_AT, MARK_MS, rise } from "@/lib/entrance";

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
// comes in with the mark black and the film fades into it when it lands.
const REEL_WAIT_MS = 2500;

// The mark's own proportions (LogoMark's viewBox), which the reel's box and
// the plate's hole both have to agree with.
const LOGO_ASPECT = 250 / 128.4459;

// How far the reel's box is drawn outside the mark, each side. The box is
// what `cover` crops for, so it decides the framing: tight to the mark means
// the picture is composed for the letterforms rather than for the window and
// then mostly thrown away. A little larger than the mark rather than exactly
// it, so the crop has a margin to be wrong by — a video that lands a pixel
// off, or a mark whose rounding differs by one, still has picture under every
// hole instead of a hairline of page showing through an edge.
const VIDEO_BLEED = 15;

// How much of the window the mark takes, by width and by height, with the
// smaller of the two winning so it always fits both. The height share is the
// one that binds on a wide window; it is kept well under half so the rows at
// top and bottom have their own air rather than crowding the mark.
const MARK_W = 0.58;
const MARK_H = 0.52;
const MARK_W_PHONE = 0.78;
const MARK_H_PHONE = 0.38;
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

// And never more than this much of the band actually left between the two
// rows. The window shares almost always bind first; this is the floor under a
// short window, where they would not.
const MARK_BAND_FILL = 0.92;

/**
 * The landing: the AW monogram with the sizzle reel playing inside it and the
 * visitor's own weather above.
 *
 * The reel is not composited into the mark — it is simply behind it, and the
 * mark is a hole. A white plate covers the whole section with
 * `mix-blend-mode: screen` over the reel's box: under screen, white stays
 * white whatever is beneath it and black resolves to exactly what is beneath
 * it, so the plate reads as a white page and the mark's black letterforms
 * read as windows cut through it. Nothing is masked, clipped or drawn twice;
 * there is one copy of the art, the animated one the rail uses, and it
 * carries film because of what it is painted over.
 *
 * That only holds while nothing between the plate and the canvas isolates
 * the blend — see the stacking gotcha in CLAUDE.md. The plate and the tint
 * carry no z-index for that reason, and the copy layer under them is
 * positioned after them in source order instead.
 *
 * Three rows: the weather sits at the top, the navbar rests at the bottom
 * (rendered by the page, not here, because it leaves), and the mark is
 * centred in what the two leave between them. On a wide window the weather is one row the navbar's own height and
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
  reelOn,
  warp,
  fxRef,
  entered,
  onEnter,
}: {
  width: number;
  height: number;
  /** The band the navbar occupies, top and bottom. Measured, not stated. */
  navH: number;
  /** How far the two rows are held inside the window. */
  edge: number;
  /** False once the page has settled on the work: the stream is torn down,
   *  since nothing is looking at it and the gallery has its own to run. */
  reelOn: boolean;
  /** The arrival has begun. Owned by the page, since the navbar is part of
   *  the same sequence. */
  entered: boolean;
  /** Everything the arrival waits on is in. */
  onEnter: () => void;
  /** A nav link is under the cursor: the reel inside the mark warps. */
  warp: boolean;
  /**
   * Where the page hands in the scroll. Called every frame of the move down
   * on to the work with its progress, 0 to 1, and the landing answers by
   * shrinking the mark (and the reel inside it) and letting the note go.
   *
   * Imperative, and for the usual reason: a scale in React state is a render
   * of this whole tree — and of the R3F scene inside it — on every frame of
   * a gesture. Three transforms and an opacity is what it actually costs.
   */
  fxRef: React.MutableRefObject<((progress: number) => void) | null>;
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

  const rowIn = (shown: boolean): React.CSSProperties => ({
    opacity: shown ? 1 : 0,
    transform: shown ? "none" : "translateY(8px)",
    transition:
      "opacity 1s cubic-bezier(0.65, 0, 0.2, 1), transform 1s cubic-bezier(0.65, 0, 0.2, 1)",
    pointerEvents: shown ? "auto" : "none",
  });
  // The rise of the mark's three layers. Their fade is the veil's, below:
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
  // Sized from the window rather than measured out of the layout. The gate
  // used to climb to a fit in a layout effect because a column of stacked
  // copy has a height only the browser knows; a centred mark between two
  // edge-pinned rows has one this arithmetic knows, so the loop is gone.
  const markW = Math.round(
    Math.min(
      width * (isPhone ? MARK_W_PHONE : MARK_W),
      height * (isPhone ? MARK_H_PHONE : MARK_H) * LOGO_ASPECT,
      band * MARK_BAND_FILL * LOGO_ASPECT,
    ),
  );
  const markH = Math.round(markW / LOGO_ASPECT);
  const reelBox = {
    width: markW + VIDEO_BLEED * 2,
    height: markH + VIDEO_BLEED * 2,
  };

  // --- what the scroll does to all this ----------------------------------
  //
  // The mark shrinks as the work comes up: moderately, so it reads as the
  // landing receding rather than as a thing being animated. Three elements
  // are scaled rather than one, because they are in three layers that cannot
  // be nested — the reel's canvas is behind the plate, the tint is over the
  // reel, and the mark is the hole in the plate — but all three are centred
  // on the same point, so one `scale` about each centre keeps them in
  // register.
  const reelWrapRef = useRef<HTMLDivElement>(null);
  const tintRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLDivElement>(null);
  const MARK_SHRINK = 0.3;
  useEffect(() => {
    const apply = (p: number) => {
      const s = 1 - MARK_SHRINK * Math.min(1, Math.max(0, p));
      const t = `scale(${s.toFixed(4)})`;
      if (reelWrapRef.current) reelWrapRef.current.style.transform = t;
      if (tintRef.current)
        tintRef.current.style.transform = `translate(-50%, -50%) ${t}`;
      if (markRef.current)
        markRef.current.style.transform = `translate(-50%, -50%) ${t}`;
    };
    fxRef.current = apply;
    return () => {
      if (fxRef.current === apply) fxRef.current = null;
    };
  }, [fxRef]);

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
      {/* The reel, in a box the size of the mark. The wrapper is a line of
          no height across the window at the mark's own centre: IntroCube
          centres its box on its container, so a container with nothing to
          centre in puts it exactly there — and a scale on the wrapper then
          has that same point as its origin, which is what keeps the three
          layers in register as the page scrolls. */}
      <div
        ref={reelWrapRef}
        className="absolute left-0 right-0"
        style={{ top: centerY, height: 0, ...markIn }}
      >
        <IntroCube
          visible={reelOn}
          warp={warp && reelOn}
          box={reelBox}
          onReady={onReelReady}
        />
      </div>

      {/* The reel's darkening tint, and the only one: the shader used to dim
          the picture as well, and the two multiplied into a number nobody
          could name. Over the box rather than the window, since the box is
          the only part of the reel anyone ever sees. */}
      <div
        aria-hidden
        ref={tintRef}
        className="pointer-events-none absolute left-1/2 bg-black/20"
        style={{
          ...reelBox,
          top: centerY,
          transform: "translate(-50%, -50%)",
          ...markIn,
        }}
      />

      {/* The plate: white, the full section, screened over everything above.
          The mark's black is the hole the reel shows through — and it is the
          animated mark, so the stripes slide and the film behind them is
          uncovered a slice at a time. No z-index, deliberately; see the
          component note. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-white"
        style={{ mixBlendMode: "screen" }}
      >
        <div
          ref={markRef}
          className="absolute left-1/2"
          style={{
            width: markW,
            height: markH,
            top: centerY,
            transform: "translate(-50%, -50%)",
            ...markIn,
          }}
        >
          <LogoMark className="h-full w-full text-black" />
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
      </div>
    </div>
  );
}
