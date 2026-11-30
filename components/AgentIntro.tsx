"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import LogoMark from "./LogoMark";
import NameWheel from "./NameWheel";
import IntroCube from "./IntroCube";
import WeatherPanel from "./WeatherPanel";
import MagneticPill from "./MagneticPill";
import type { Greeting } from "@/app/api/greeting/route";

/**
 * A sentence, as pieces rather than a string, so a phrase inside it can be
 * underlined and clickable — a way into the work from the question itself.
 * Nothing in the script uses it at the moment; the machinery stays for one
 * that wants to.
 */
interface Beat {
  parts: { text: string; link?: boolean }[];
  /** Rest after this beat before the next starts. Everything else runs on. */
  pause?: boolean;
}

/**
 * The script. The weather and place used to be a sentence here; they're drawn
 * as a row of data graphics above it now (WeatherPanel), so the copy itself
 * is the same for everyone.
 */
function buildBeats(): Beat[] {
  return [
    // The only beat. The greeting that used to open the script is gone: the
    // lockup above does the introducing, so the agent only asks — and asks
    // it in four words, since the row under it now says what is being
    // chosen between. The rest between the two breaths went with the
    // greeting, which is why nothing sets `pause` any more — the machinery
    // stays for a script that wants one.
    { parts: [{ text: "Where to begin?" }] },
  ];
}

// Typing. Driven from elapsed time in a rAF loop rather than a per-character
// interval, which can't be trusted below ~16ms.
const CHARS_PER_SEC = 60;
const BEAT_PAUSE = 1150; // ms of silence after the greeting (see Beat.pause)
// When there's weather to show, the panel starts arriving first and the
// typing follows partway through its entrance.
const PANEL_LEAD_MS = 700;
// Whether characters were still appearing — and how far before a sentence
// ended the scene began settling — used to be tracked here and handed to the
// backdrop, which swayed while the agent typed. The reel is flat and steered
// by the cursor now, so nothing listens, and the per-character state that
// drove it is gone with it.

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
  const [typed, setTyped] = useState(0);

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

  const beats = greeting ? buildBeats() : null;
  // Anything to draw above the copy. Without it the copy is alone and keeps
  // its centre-until-it-wraps behaviour; with it, it sits left under the
  // panel from the first character.
  const hasPanel = !!(greeting && (greeting.place || greeting.weather));

  // Flatten the beats to one run of segments carrying their absolute offset in
  // the script, so typing stays a single counter while the markup stays rich.
  const segments: {
    text: string;
    link?: boolean;
    start: number;
    beat: number;
  }[] = [];
  let script = "";
  const stops = useRef<number[]>([]);
  // The subset of `stops` that rest before typing on.
  const pauses = useRef<number[]>([]);
  if (beats) {
    const ends: number[] = [];
    const rests: number[] = [];
    beats.forEach((b, bi) => {
      if (bi > 0) {
        // The join has to be a segment of its own, not just appended to the
        // script — anything not in a segment never gets rendered, and the
        // sentences ran together.
        segments.push({ text: " ", start: script.length, beat: bi });
        script += " ";
      }
      for (const part of b.parts) {
        segments.push({ ...part, start: script.length, beat: bi });
        script += part.text;
      }
      ends.push(script.length);
      if (b.pause) rests.push(script.length);
    });
    stops.current = ends;
    pauses.current = rests;
  }

  useEffect(() => {
    if (!script) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setTyped(script.length);
      return;
    }
    let raf = 0;
    let t0 = 0;
    let held = 0; // accumulated pause time, so pauses don't shorten the script
    let lastStop = -1;
    const startAfter = hasPanel ? PANEL_LEAD_MS : 0;
    const tick = (now: number) => {
      if (!t0) t0 = now + startAfter;
      const ms = now - t0 - held;
      let n = ms <= 0 ? 0 : Math.floor((ms / 1000) * CHARS_PER_SEC);
      // Rest at the end of the greeting before starting the next sentence.
      for (const s of pauses.current) {
        if (n >= s && s > lastStop) {
          const over = ((ms / 1000) * CHARS_PER_SEC - s) / CHARS_PER_SEC;
          if (over * 1000 < BEAT_PAUSE) {
            n = s;
          } else {
            lastStop = s;
            held += BEAT_PAUSE;
            // `n` above was computed before this rest was discounted, so it
            // counts the entire pause as typing time — a whole sentence
            // appeared for one frame and then vanished again. Recompute.
            const after = now - t0 - held;
            n = after <= 0 ? 0 : Math.floor((after / 1000) * CHARS_PER_SEC);
          }
          break;
        }
      }
      n = Math.min(n, script.length);
      setTyped(n);
      if (n < script.length) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [script, hasPanel]);

  // The block that has to fit: the monogram, the panel, the copy and the two
  // answer rows. The copy used to centre itself while it was still one line
  // and slide left once it wrapped, measured character by character against a
  // zero-width marker; with the monogram and the wordmark above it there is a
  // left edge for the whole block to square up to, and nothing to animate
  // between — so the measurement, the marker and the shift are all gone.
  const mainRef = useRef<HTMLElement>(null);
  const colRef = useRef<HTMLDivElement>(null);

  // Both rows wait for the question to finish typing, then ease in under it.
  // They answer it, so arriving with the first character had them offering an
  // answer to something half-asked; the run is short enough that waiting
  // costs little. Their space is reserved from the first frame either way —
  // they fade rather than appear, so nothing below them moves.
  const showLinks = !!script && typed >= script.length;

  const rowIn = (shown: boolean): React.CSSProperties => ({
    opacity: shown ? 1 : 0,
    transform: shown ? "none" : "translateY(10px)",
    transition: "opacity 0.45s ease, transform 0.45s ease",
    pointerEvents: shown ? "auto" : "none",
  });

  const isPhone = width < 640;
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
  useLayoutEffect(() => setCapFit(1), [script, width, height]);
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
  }, [script, width, height, capFit, hasPanel, typed]);

  const capSize = `calc(${capBase} * ${capFit.toFixed(3)})`;
  const panelSize = `calc(${isPhone ? "clamp(20px, 5.6vw, 24px)" : "clamp(22px, 2.3vw, 36px)"} * ${capFit.toFixed(3)})`;
  // The answer rows are part of the measured block now, so they take the same
  // factor as the copy: the whole gate shrinks as one thing and there is never
  // a size where the type fits but the buttons don't.
  const pillSize = `calc(${isPhone ? "clamp(15px, 4.4vw, 18px)" : "clamp(17px, 1.6vw, 22px)"} * ${capFit.toFixed(3)})`;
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
  const gapQuiet = `calc(${capSize} * 0.3)`;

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
      <IntroCube visible={!hiding} />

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
          className="relative flex min-h-0 flex-1 items-center justify-center px-6 py-6 sm:px-10 sm:py-8"
        >
          <div ref={colRef} className="mx-auto w-full max-w-3xl">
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
              style={{ fontSize: capSize, marginBottom: gapRows, ...arrive(140) }}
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
            <p
              className="relative text-left font-medium leading-[1.12]"
              style={{ fontSize: capSize }}
            >
              {/* The finished sentence for assistive tech, so a half-typed
                  paragraph never reaches a screen reader. */}
              <span className="sr-only">{script}</span>
              <span aria-hidden>
                {segments.map((seg, i) => {
                  const shown = Math.max(0, Math.min(typed - seg.start, seg.text.length));
                  const vis = seg.text.slice(0, shown);
                  const rest = seg.text.slice(shown);
                  return (
                    <span key={i}>
                      {seg.link ? (
                        <span
                          role="button"
                          tabIndex={vis ? 0 : -1}
                          onClick={() => vis && onChoose()}
                          onKeyDown={(e) => {
                            if (vis && (e.key === "Enter" || e.key === " ")) onChoose();
                          }}
                          className="cursor-pointer underline decoration-2 underline-offset-4 transition-opacity hover:opacity-60"
                        >
                          {vis}
                        </span>
                      ) : (
                        vis
                      )}
                      {/* Transparent tail: holds the paragraph at its finished
                          size and final wrapping from the first frame, so the
                          composition never reflows as sentences accumulate. */}
                      <span className="opacity-0">{rest}</span>
                    </span>
                  );
                })}
              </span>
            </p>

            {/* The answer sits with the question. These two rows used to be a
                footer pinned to the bottom edge, which left the gate reading
                as two separate things on a tall window and made the fit a
                negotiation between them; in the measured block they ride the
                same shrink and the group centres as one. */}
            {/* One way in. There were two pills here under a "Portfolios:"
                label, which asked a visitor to sort the work into categories
                before they had seen any of it; the tag filter asks the same
                question better, and only once there is something to look
                at. */}
            <div
              className="flex flex-wrap items-center justify-start gap-3"
              style={{ ...rowIn(showLinks), marginTop: gapRows }}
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
            </div>
            {/* Left-aligned like the row above it. A hairline used to run out
                to the right of these, bracketing the block; with one solid
                button over them the row has enough to hold it down. */}
            <div
              className="flex items-center"
              style={{ ...rowIn(showLinks), marginTop: gapQuiet }}
            >
              <span className="flex flex-wrap items-center gap-2">
                {/* The reel leads — the same row, in the same order, as the
                    one in the menu on a portfolio page. The divider that used
                    to separate it from the two panels is gone from both. */}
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
              </span>
            </div>

          </div>
        </main>
      </div>

    </div>
  );
}
