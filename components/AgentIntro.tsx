"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import LogoMark from "./LogoMark";
import NameWheel from "./NameWheel";
import IntroCube from "./IntroCube";
import WeatherPanel from "./WeatherPanel";
import MagneticPill from "./MagneticPill";
import type { Greeting } from "@/app/api/greeting/route";

// The gate used to type a question at the visitor — "Where to begin?", and
// before that a greeting and a sentence about each portfolio — one character
// at a time, with the answer rows waiting for it to finish. There is one way
// in now and the row says what it is, so the question was asking something
// its own answer had already settled. The typing, the per-beat rests and the
// settling the backdrop did against them all went with it.

// Floor on the shrink-to-fit below. The gate does not scroll, so this is the
// point past which it would rather clip than go on shrinking — low enough
// that no realistic window reaches it, since everything in the block scales
// together and there is far less to fit than when only the copy did.
const MIN_CAP_FIT = 0.45;
// Monogram height, against the copy's own size. It opens the centred block
// now instead of sitting opposite a wordmark in the far corner, so it is
// sized against the type it leads rather than against a line of its own —
// and sized well up: as a corner mark it came out at a phone's 25px, which
// is smaller than the question under it.
const LOGO_RATIO = 1.45;

// Shape only. Both pills take their size from the shrink-to-fit below, in
// `em` padding so a pill keeps its proportions at any of them.
//
// The way in is the only solid thing on the gate: a white slab at rest that
// empties into the outlined pill the portfolio buttons used to be when the
// cursor reaches it, so the two states are one button rather than two
// designs.
//
// `mix-blend-mode: screen` is what makes the label a hole rather than ink:
// under screen, white stays white and black resolves to whatever is behind
// it, so the slab reads as white and the words show the reel running under
// the gate. It only works while nothing between here and the canvas isolates
// the blend — see the stacking notes where the scrim and the copy column are
// laid out, which is why neither carries a z-index any more.
// `font-semibold` against a family that ships one weight (500) asks the
// browser to synthesise the bolder face. It is the only way to get weight
// here, and it earns its keep twice over: the thicker strokes are a bigger
// hole for the reel to show through.
const PILL_SOLID =
  "inline-flex shrink-0 items-center rounded-full border-2 border-white bg-white font-semibold text-black transition-colors hover:bg-transparent hover:text-white";
// The quiet row (Resumé / Contact) is secondary by size and by its single
// hairline border, not by being faded — at 30% border and 70% type it read
// as disabled next to the portfolio pills. Both are full strength now.
const PILL_QUIET =
  "inline-flex shrink-0 items-center rounded-full border border-white font-medium text-white transition-colors hover:bg-white hover:text-black";

/**
 * Landing gate: a scripted agent — no model behind it — greets the visitor,
 * loosely places them, introduces the two portfolios, then hands over the
 * links. Same contract as the splash it replaced, so the parent is unaware of
 * the swap.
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
  // The way in under the cursor: the reel behind the gate warps, the way the
  // gallery does behind the rail's own panels. Hover only — a phone has none,
  // and there is nothing to hold here the way the menu logo can be held.
  const [warp, setWarp] = useState(false);

  // Hold the whole sequence until the lookup answers (or fails), so the
  // panel and the copy arrive together rather than the panel landing late
  // above copy that's already typing. Capped, because a stalled request must
  // not strand the landing.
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

  // Nothing shows until the block is whole. The lockup used to arrive as
  // soon as the fonts were in and the weather row to mount under it whenever
  // the lookup answered, which pushed the monogram and the wordmark up the
  // screen mid-fade — the column is centred, so anything added below it moves
  // everything above it. Waiting on the greeting as well costs a beat of
  // black over the reel and buys one arrival instead of two; the lookup caps
  // itself, so a dead request still lands here.
  const revealed = fontsReady && greeting !== null;
  const arrive = (delay: number): React.CSSProperties => ({
    opacity: revealed ? 1 : 0,
    transform: revealed ? "none" : "translateY(-10px)",
    transition: `opacity 0.6s ease ${delay}ms, transform 0.6s ease ${delay}ms`,
  });

  // Anything to draw above the way in. Only the weather panel now, which is
  // why this is the one thing still held for the lookup.
  const hasPanel = !!(greeting && (greeting.place || greeting.weather));

  // The block that has to fit: the monogram, the panel, the copy and the two
  // answer rows. The copy used to centre itself while it was still one line
  // and slide left once it wrapped, measured character by character against a
  // zero-width marker; with the monogram and the wordmark above it there is a
  // left edge for the whole block to square up to, and nothing to animate
  // between — so the measurement, the marker and the shift are all gone.
  const mainRef = useRef<HTMLElement>(null);
  const colRef = useRef<HTMLDivElement>(null);

  // The row rode in behind the question it answered; with no question it
  // arrives with everything else, once the fonts and the weather lookup have
  // both settled. Its space is reserved from the first frame either way — it
  // fades rather than appears, so nothing around it moves.
  const showLinks = revealed;

  const rowIn = (shown: boolean): React.CSSProperties => ({
    opacity: shown ? 1 : 0,
    transform: shown ? "none" : "translateY(10px)",
    transition: "opacity 0.45s ease, transform 0.45s ease",
    pointerEvents: shown ? "auto" : "none",
  });

  const isPhone = width < 640;
  // The block sits left on anything with room for it, rather than floating in
  // the middle of the window: everything in it is left-aligned down one edge
  // already, and centring the column put that edge somewhere arbitrary while
  // the reel ran past it on both sides. The gutter grows with the window so
  // the margin reads as a margin rather than as a fixed indent — and below
  // `md` there is no room to give away, so the block keeps the page's own
  // padding and its full width.
  const leftAligned = width >= 768;
  const leftGutter = leftAligned
    ? Math.round(Math.min(168, Math.max(56, width * 0.075)))
    : undefined;
  // Width-driven ideal size. Height is handled separately, by measurement.
  // Sized up once the script lost its two portfolio sentences: there's room
  // now, and the shrink-to-fit below still guards short windows.
  const capBase = isPhone
    ? "clamp(25px, 6.8vw, 36px)"
    : "clamp(32px, 3.8vw, 62px)";

  // Shrink-to-fit against the region the copy actually has. A width-only size
  // is fine until the window is short, where the panel and paragraph run into
  // the wordmark above or the buttons below. The paragraph is always laid out
  // at its finished size (the transparent tail sees to that), so this measures
  // the same height from the first frame rather than growing as it types. The
  // panel scales by the same factor, so the two shrink as one.
  const [capFit, setCapFit] = useState(1);
  // A new box or new copy starts from the ideal size again, so a resize that
  // opens up room jumps straight back to it instead of climbing in steps.
  useLayoutEffect(() => setCapFit(1), [width, height, hasPanel, leftGutter]);
  // Before paint, not after: each pass of the loop below re-renders and
  // re-measures synchronously, so the whole climb happens inside one frame
  // and the block is already at its final size the first time it is drawn.
  // As a plain effect the steps were painted one by one, and on a short
  // window the gate visibly shrank into place as it faded in.
  useLayoutEffect(() => {
    const box = mainRef.current;
    const col = colRef.current;
    if (!box || !col) return;
    const pad = getComputedStyle(box);
    const avail =
      box.clientHeight -
      parseFloat(pad.paddingTop) -
      parseFloat(pad.paddingBottom);
    const used = col.scrollHeight;
    if (avail <= 0 || used <= 0) return;

    // Solving this in one pass assumes height falls off linearly with font
    // size, which it doesn't — the copy re-wraps into fewer lines as it
    // shrinks — so it's a loop: step, re-measure, step again.
    //
    // It steps both ways. The reset above only fires on a resize, while the
    // block now arrives in pieces inside one layout — the panel lands, the
    // fonts settle, the buttons fade in — and a shrink-only loop would read
    // the tallest moment of that arrival as the final one and never give the
    // room back. Growing needs a band, or "doesn't fit" and "has room" would
    // hand the size to each other forever: it only reaches for a larger size
    // with real slack to spend, and stops anywhere inside the band.
    const next =
      used > avail
        ? Math.max(MIN_CAP_FIT, capFit * (avail / used) * 0.985)
        : capFit < 1 && used < avail * 0.93
          ? Math.min(1, capFit * 1.08)
          : capFit;
    if (Math.abs(next - capFit) > 0.004) setCapFit(next);
  }, [width, height, capFit, hasPanel, revealed, leftGutter]);

  const capSize = `calc(${capBase} * ${capFit.toFixed(3)})`;
  const panelSize = `calc(${isPhone ? "clamp(20px, 5.6vw, 24px)" : "clamp(22px, 2.3vw, 36px)"} * ${capFit.toFixed(3)})`;
  // The answer rows are part of the measured block now, so they take the same
  // factor as the copy: the whole gate shrinks as one thing and there is never
  // a size where the type fits but the buttons don't.
  // The way in is the loudest thing on the gate after the wordmark, so it is
  // sized well past the quiet row rather than a notch above it — and the
  // padding is pulled in, since at this size the type can carry the button
  // without a wide collar around it. A phone gets less of the rise: there is
  // only so much room, and this has to sit on one line.
  const heroPillSize = `calc(${isPhone ? "clamp(19px, 5.4vw, 23px)" : "clamp(23px, 2.4vw, 34px)"} * ${capFit.toFixed(3)})`;
  const quietSize = `calc(${isPhone ? "clamp(13px, 3.6vw, 15px)" : "clamp(14px, 1.15vw, 16px)"} * ${capFit.toFixed(3)})`;
  // Spacing inside the block is set against the headline rather than in fixed
  // px, so the parts keep their relationship to each other as it scales.
  const gapRows = `calc(${capSize} * 0.62)`;

  return (
    <div
      data-splash
      className="fixed inset-x-0 top-0 isolate z-[80] w-full overflow-hidden bg-black text-white"
      style={{
        height,
        opacity: hiding ? 0 : 1,
        pointerEvents: hiding ? "none" : "auto",
        transition: "opacity 0.4s ease",
      }}
    >
      {/* The reel owns the whole viewport behind the copy, wrapped round a
          curved half-dome the pointer turns. */}
      <IntroCube visible={!hiding} warp={warp && !hiding} />

      {/* A quiet bed for the copy. The reel is bright and busy — white type
          straight over it loses whole phrases whenever a pale frame comes up.
          A scrim between the two keeps the reel's own colour intact rather
          than dimming the scene itself. */}
      {/* No z-index, here or on the column below: both are positioned and
          come after the canvas in source order, which already puts them in
          front of it. A z-index would make each one an isolated blend group,
          and the way-in button two levels down blends with the reel through
          both of them. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-black/45"
      />

      {/* The gate never scrolls. It is one block that measures itself and
          shrinks to the room it has (see `capFit`), so there is nothing to
          scroll to. The monogram and the wordmark used to sit in the top
          corners above it; they are part of the block now, which is why
          there is no header here any more. */}
      <div className="relative flex h-full w-full flex-col overflow-hidden">
        {/* Captions ride over the cube. */}
        <main
          ref={mainRef}
          className={`relative flex min-h-0 flex-1 items-center px-6 py-6 sm:px-10 sm:py-8 ${
            leftAligned ? "justify-start" : "justify-center"
          }`}
          style={leftGutter ? { paddingLeft: leftGutter } : undefined}
        >
          <div
            ref={colRef}
            className={`w-full max-w-3xl ${leftAligned ? "" : "mx-auto"}`}
          >
            {/* The monogram opens the block, squared up to the same left edge
                as everything under it, with the wordmark stacked under it:
                the two are one lockup, and the weather and the copy follow
                below. */}
            <LogoMark
              className="block text-white"
              style={{
                height: `calc(${capSize} * ${LOGO_RATIO})`,
                width: "auto",
                marginBottom: `calc(${capSize} * 0.14)`,
                ...arrive(0),
              }}
            />
            {/* Rolling between the name and the role. Still the copy's size,
                not a size of its own — it reads as the agent's own line even
                with the weather row between it and the question. */}
            <NameWheel
              className="font-medium tracking-tighter"
              style={{
                fontSize: capSize,
                marginBottom: gapRows,
                ...arrive(140),
              }}
            />
            {greeting && hasPanel && (
              <div style={{ marginBottom: gapRows }}>
                <WeatherPanel
                  place={greeting.place}
                  weather={greeting.weather}
                  shown={revealed}
                  size={panelSize}
                />
              </div>
            )}
            {/* One row: the way in, then the three quiet links beside it,
                centred on it. They were a second row under the first, which
                was right while a typed question sat above them and the two
                answered it in turn; with the question gone the gate is a
                lockup and a line of buttons, and splitting that line in two
                left the block bottom-heavy.

                There were two pills here under a "Portfolios:" label, which
                asked a visitor to sort the work into categories before they
                had seen any of it; the tag filter asks the same question
                better, and only once there is something to look at. */}
            <div
              className="flex flex-wrap items-center justify-start gap-3"
              style={{ ...rowIn(showLinks), marginTop: gapRows }}
            >
              {/* The hover lives on a wrapper rather than on the pill: the
                  pill leans toward the cursor, so it is moving while the
                  cursor is near it, and a listener on the thing that moves
                  can lose its own pointer. */}
              <span
                className="inline-flex"
                onMouseEnter={() => setWarp(true)}
                onMouseLeave={() => setWarp(false)}
              >
                <MagneticPill
                  active={showLinks}
                  onClick={onChoose}
                  className={PILL_SOLID}
                  style={{
                    fontSize: heroPillSize,
                    padding: "0.36em 0.92em",
                    mixBlendMode: "screen",
                  }}
                >
                  My Portfolio
                </MagneticPill>
              </span>
              {/* The reel leads — the same row, in the same order, as the one
                  in the menu on a portfolio page. */}
              <button
                type="button"
                onClick={onOpenReel}
                className={PILL_QUIET}
                style={{ fontSize: quietSize, padding: "0.5em 1.25em" }}
              >
                Reel
              </button>
              <button
                type="button"
                onClick={() => onOpenInfo("resume")}
                className={PILL_QUIET}
                style={{ fontSize: quietSize, padding: "0.5em 1.25em" }}
              >
                Resumé
              </button>
              <button
                type="button"
                onClick={() => onOpenInfo("contact")}
                className={PILL_QUIET}
                style={{ fontSize: quietSize, padding: "0.5em 1.25em" }}
              >
                Contact
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
