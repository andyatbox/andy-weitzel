"use client";

import { useEffect, useRef, useState } from "react";

import LogoMark from "./LogoMark";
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
// itself: the still AW mark and the visitor's own weather
// above it.
//
// It had a black stroke contouring the window with a "scroll for portfolio"
// tab breaking its bottom rule. Both went when the scroll did: the note was
// an instruction for a gesture that no longer does anything, and the stroke
// was the thing the note needed to sit on.

// The mark's own proportions (LogoMark's viewBox).
const LOGO_ASPECT = 250 / 128.4459;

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
 * The landing: the AW monogram, still, black on the white page, with the
 * visitor's own weather above. (It used to carry the sizzle reel inside the
 * mark, screened through a white plate; the reel and the plate are gone, and
 * the way back is the git history.)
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
  entered,
  onEnter,
}: {
  width: number;
  height: number;
  /** The band the navbar occupies, top and bottom. Measured, not stated. */
  navH: number;
  /** How far the two rows are held inside the window. */
  edge: number;
  /** The arrival has begun. Owned by the page, since the navbar is part of
   *  the same sequence. */
  entered: boolean;
  /** Everything the arrival waits on is in. */
  onEnter: () => void;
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
  // weather and the navbar's measured height. Then it all comes in as one
  // sequence (see lib/entrance).
  const ready =
    fontsReady &&
    greeting !== null &&
    navH > 0;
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
  // A phone sets four readings on one line, so its figures are the smaller.
  const panelSize = isPhone
    ? "clamp(13px, 4vw, 20px)"
    : "clamp(17px, 1.6vw, 30px)";

  return (
    <div
      data-splash
      className="relative isolate w-full overflow-hidden bg-white"
      style={{ height }}
    >
      {/* The mark, still: the plain AW monogram, black on the white page. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2"
        style={{
          width: markW,
          height: markH,
          top: centerY,
          transform: "translate(-50%, -50%)",
          ...markIn,
        }}
      >
        <LogoMark still className="h-full w-full text-black" />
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
