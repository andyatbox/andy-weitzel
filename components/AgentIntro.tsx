"use client";

import { useEffect, useState } from "react";

import LogoMark from "./LogoMark";
import NameWheel from "./NameWheel";
import IntroCube from "./IntroCube";
import WeatherPanel from "./WeatherPanel";
import MagneticPill from "./MagneticPill";
import type { Greeting } from "@/app/api/greeting/route";

// The gate used to be copy over a full-bleed film: a monogram, a wordmark, a
// weather row and a line of buttons stacked down one left edge, over the reel
// running past them on both sides, with a black scrim between the two so the
// type could be read. Before that it typed a question at the visitor.
//
// It is one image now. The reel is shown only through the letterforms of the
// mark, which is the whole picture — so the scrim that existed to protect
// type over film is gone with the film it protected, and the shrink-to-fit
// that measured a stacked column has nothing left to measure: the mark is
// sized from the window directly, and the two rows sit at the edges where
// nothing can collide with it.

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

// The small mark that signs the bottom row, beside the name. Stated against
// the wordmark's own type rather than in pixels, so it tracks the name at
// every width: the height is about a cap, which is what makes it read as
// part of the word rather than as a picture next to it.
const MARK_LOCKUP_H = "0.74em";
const MARK_LOCKUP_GAP = "0.4em";

// The way in. An outlined pill rather than the white slab it was: the slab
// knocked its own label out of the reel with `mix-blend-mode: screen`, which
// was the only way to show film through type while the film was behind
// everything. The mark does that job now, and far better, so the button goes
// back to being a button.
const PILL_HERO =
  "inline-flex shrink-0 items-center rounded-full border-[1.5px] border-black font-medium text-black transition-colors hover:bg-black hover:text-white";
// The rest of the row is type alone. They sat in hairline pills to read as
// secondary against a busy film; over a white plate there is nothing to hold
// them off, and three outlines beside the one that matters flattened the row
// into four equal buttons.
const LINK_QUIET =
  "shrink-0 font-medium text-black transition-opacity hover:opacity-50";

/**
 * Landing gate: the AW monogram with the sizzle reel playing inside it, the
 * visitor's own weather above, and the way in below.
 *
 * The reel is not composited into the mark — it is simply behind it, and the
 * mark is a hole. A white plate covers the whole window with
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
 */
export default function AgentIntro({
  onChoose,
  onOpenInfo,
  onOpenReel,
  hiding,
  width,
  height,
}: {
  onChoose: () => void;
  onOpenInfo: (kind: "resume" | "contact") => void;
  onOpenReel: () => void;
  hiding: boolean;
  width: number;
  height: number;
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
  // The way in under the cursor: the reel inside the mark warps, the way the
  // gallery does behind the rail's own panels. Hover only — a phone has none,
  // and there is nothing to hold here the way the menu logo can be held.
  const [warp, setWarp] = useState(false);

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

  // The mark is there from the first frame, black, and fills with film when
  // the stream arrives — so only the two rows wait on anything. They are at
  // the window's edges and the mark is centred between them, so nothing
  // moves when they land and there is no arrival order to get right.
  const revealed = fontsReady && greeting !== null;
  const rowIn = (shown: boolean): React.CSSProperties => ({
    opacity: shown ? 1 : 0,
    transform: shown ? "none" : "translateY(8px)",
    transition: "opacity 0.6s ease, transform 0.6s ease",
    pointerEvents: shown ? "auto" : "none",
  });

  // Anything to draw at the top at all.
  const hasPanel = !!(greeting && (greeting.place || greeting.weather));

  const isPhone = width < 640;
  // Sized from the window rather than measured out of the layout. The gate
  // used to climb to a fit in a layout effect because a column of stacked
  // copy has a height only the browser knows; a centred mark between two
  // edge-pinned rows has one this arithmetic knows, so the loop is gone.
  const markW = Math.round(
    Math.min(
      width * (isPhone ? MARK_W_PHONE : MARK_W),
      height * (isPhone ? MARK_H_PHONE : MARK_H) * LOGO_ASPECT,
    ),
  );
  const markH = Math.round(markW / LOGO_ASPECT);
  const reelBox = {
    width: markW + VIDEO_BLEED * 2,
    height: markH + VIDEO_BLEED * 2,
  };
  // What the mark leaves above it, which is also what it leaves below: the
  // band each row is centred in.
  const band = Math.max(0, Math.round((height - markH) / 2));

  const wordSize = isPhone
    ? "clamp(22px, 7vw, 34px)"
    : "clamp(26px, 2.9vw, 58px)";
  const heroSize = isPhone
    ? "clamp(15px, 4.3vw, 19px)"
    : "clamp(16px, 1.45vw, 29px)";
  const quietSize = isPhone
    ? "clamp(14px, 3.9vw, 17px)"
    : "clamp(15px, 1.35vw, 27px)";
  const panelSize = isPhone
    ? "clamp(16px, 4.6vw, 22px)"
    : "clamp(17px, 1.6vw, 30px)";

  // The three pieces of the bottom row, named because a phone and a desktop
  // group them differently and the alternative is the same markup twice.
  //
  // The wordmark is a lockup: the monogram, then the name. It is the same
  // animated mark as the one inside the plate and the one in the rail — a
  // small one signing the row, with the large one above it holding the film.
  // Sized in `em` off the wordmark's own type, so the two move together at
  // every width instead of being two numbers to keep in step, and aligned on
  // the row's baseline: a flex item with no text of its own has its baseline
  // synthesised from the bottom of its box, which puts the monogram's feet
  // exactly on the baseline of the letters beside it.
  const wordmark = (
    <div
      className={`flex shrink-0 items-baseline ${isPhone ? "justify-center" : ""}`}
      style={{ fontSize: wordSize, gap: MARK_LOCKUP_GAP }}
    >
      {/* Hidden from assistive tech: the wheel beside it already reads the
          name, and the mark's own label would say it a second time. */}
      <span
        aria-hidden
        className="block shrink-0"
        style={{
          height: MARK_LOCKUP_H,
          width: `calc(${MARK_LOCKUP_H} * ${LOGO_ASPECT})`,
        }}
      >
        <LogoMark className="block h-full w-full text-black" />
      </span>
      <NameWheel
        // Centred on a phone, where the wordmark is a line of its own over
        // the controls and the whole column is centred; flush left on a
        // desktop, where it opens the row and squares up to the gutter.
        className={`font-medium tracking-tighter ${isPhone ? "text-center" : ""}`}
        style={{ fontSize: "1em" }}
      />
    </div>
  );
  // The hover lives on a wrapper rather than on the pill: the pill leans
  // toward the cursor, so it is moving while the cursor is near it, and a
  // listener on the thing that moves can lose its own pointer.
  const wayIn = (
    <span
      className="inline-flex"
      onMouseEnter={() => setWarp(true)}
      onMouseLeave={() => setWarp(false)}
    >
      <MagneticPill
        active={revealed}
        onClick={onChoose}
        className={PILL_HERO}
        style={{ fontSize: heroSize, padding: "0.55em 1.5em" }}
      >
        Portfolio
      </MagneticPill>
    </span>
  );
  // The reel leads the quiet three — the same row, in the same order, as the
  // one in the menu on a portfolio page. All three warp the reel under the
  // cursor, as the way in does: in the rail these same links play the
  // psychedelic effect behind the panels (`onInfoHover`), and the landing
  // answers the hand the same way. They carry the hover directly rather
  // than through a wrapper — nothing here leans toward the cursor, so there
  // is no moving target to lose the pointer to.
  const warpOn = {
    onMouseEnter: () => setWarp(true),
    onMouseLeave: () => setWarp(false),
  };
  const quietLinks = (
    <>
      <button
        type="button"
        onClick={onOpenReel}
        className={LINK_QUIET}
        style={{ fontSize: quietSize }}
        {...warpOn}
      >
        Reel
      </button>
      <button
        type="button"
        onClick={() => onOpenInfo("resume")}
        className={LINK_QUIET}
        style={{ fontSize: quietSize }}
        {...warpOn}
      >
        Resume
      </button>
      <button
        type="button"
        onClick={() => onOpenInfo("contact")}
        className={LINK_QUIET}
        style={{ fontSize: quietSize }}
        {...warpOn}
      >
        Contact
      </button>
    </>
  );

  return (
    <div
      data-splash
      // Black, which is what the mark's holes show until the reel arrives and
      // what they fall back to if it never does: the plate is white, so black
      // under it is the only thing the holes can read as. A white page here
      // would leave the mark invisible rather than merely filmless.
      className="fixed inset-x-0 top-0 isolate z-[80] w-full overflow-hidden bg-black"
      style={{
        height,
        opacity: hiding ? 0 : 1,
        pointerEvents: hiding ? "none" : "auto",
        transition: "opacity 0.4s ease",
      }}
    >
      {/* The reel, in a box the size of the mark. */}
      <IntroCube visible={!hiding} warp={warp && !hiding} box={reelBox} />

      {/* The reel's darkening tint, and the only one: the shader used to dim
          the picture as well, and the two multiplied into a number nobody
          could name. Over the box rather than the window, since the box is
          the only part of the reel anyone ever sees. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/20"
        style={reelBox}
      />

      {/* The plate: white, the full window, screened over everything above.
          The mark's black is the hole the reel shows through — and it is the
          animated mark, so the stripes slide and the film behind them is
          uncovered a slice at a time. No z-index, deliberately; see the
          component note. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white"
        style={{ mixBlendMode: "screen" }}
      >
        <LogoMark
          className="text-black"
          style={{ width: markW, height: markH }}
        />
      </div>

      {/* The copy, over the plate — positioned after it in source order
          rather than lifted above it with a z-index, which would isolate the
          blend. The gate never scrolls: two rows pinned to the edges with the
          mark centred between them, all three sized from the window. */}
      <div className="relative h-full w-full text-black">
        {/* The two bands the mark leaves, each centring what it holds. They
            are given their height rather than sharing what is left over: a
            row centred inside a padded column is centred on the padding, not
            on the window, and the band is defined against the mark — which
            is centred in the window and knows nothing about the padding. So
            `(height - mark) / 2` is the band, top and bottom, and each row
            sits in the middle of its own. Pinning them to the window's edges
            instead left both further from the mark than from the edge on a
            tall window and squashed against it on a short one. */}
        <div
          className="absolute inset-x-0 top-0 flex items-center justify-center px-12 sm:px-20 md:px-24"
          style={{ height: band, ...rowIn(revealed && hasPanel) }}
        >
          {greeting && hasPanel && (
            <WeatherPanel
              place={greeting.place}
              weather={greeting.weather}
              shown={revealed}
              size={panelSize}
            />
          )}
        </div>

        {/* The wordmark leads the row and the way in follows it, with the
            three quiet links after: one line, centred under the mark.

            Two boxes again, for the same reason the bands above are: the
            band centres the row in the space under the mark, and the row
            lines its own contents up on one baseline. One box cannot do
            both — `items-baseline` packs the baseline group at the top of
            whatever it is given, so a band that aligned baselines would
            push the row to the top of the band instead of centring it. */}
        <div
          className="absolute inset-x-0 bottom-0 flex items-center justify-center px-12 sm:px-20 md:px-24"
          style={{ height: band, ...rowIn(revealed) }}
        >
          {/* The row takes the whole width and spreads itself: the
              wordmark flush to the left gutter, Contact flush to the right,
              even air between. It sits in the same gutters as the weather
              row above, so the gate's two rows start and end on the same two
              lines. Centred in the middle of the window instead, it read as
              a caption under the mark rather than as the gate's own footer.

              Two shapes rather than one with breakpoints on it. A phone puts
              the wordmark on a line of its own over the four controls — it
              holds the width of "Creative Director", and a 390px line inside
              these gutters cannot carry both. A desktop keeps the wordmark
              and the way in together as a lockup and spreads that against
              the three quiet links, so the pair stays close while the row
              still reaches both gutters: spread evenly, all five of them,
              the wordmark sat as far from the button it belongs with as
              from anything else on the row. */}
          {isPhone ? (
            <div className="flex flex-col items-center gap-3">
              {wordmark}
              <div className="flex items-baseline gap-x-6">
                {wayIn}
                {quietLinks}
              </div>
            </div>
          ) : (
            <div className="flex w-full items-baseline justify-between gap-x-7">
              <div className="flex items-baseline gap-x-14 md:gap-x-24">
                {wordmark}
                {wayIn}
              </div>
              {quietLinks}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
