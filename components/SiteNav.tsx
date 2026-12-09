"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { NAV_AT, STEP_MS, rise } from "@/lib/entrance";
import { useMagnetic } from "@/lib/magnetic";
import LogoMark from "./LogoMark";
import NameWheel from "./NameWheel";

/**
 * The one nav on the site.
 *
 * There used to be two: a row of links at the bottom of the landing gate and
 * a brand block at the top of the portfolio rail, each with its own copy of
 * Work Reel / Resume / Contact. They were the same four things in two places,
 * which meant two sets of sizes, two hover behaviours and two chances to
 * disagree. This is one element that *travels*: it rests in the landing's
 * bottom band, rides up with the page, and stops at the top of the window as
 * the bar over the portfolio. Nothing is handed over, so nothing can drift.
 *
 * `stuck` is the only difference between the two states, and it changes three
 * things: a white backing and a hairline under it (over the landing it sits
 * on the white plate and needs neither), what the pill in the middle says and
 * does, and — because the row is `justify-between` — where everything else
 * sits.
 *
 * **The pill is the site's one journey.** On the landing it reads Portfolio
 * and is the only way down on to the work: the page answers no wheel and no
 * drag, so this is it. At the work the same pill becomes the tag filter and
 * carries the count, because the thing in that position is always "what you
 * are looking at" — somewhere to go while you are above the work, and what is
 * showing once you are in it. One control rather than two that swap, so the
 * stroke around it never blinks and the row never re-flows from nothing.
 *
 * Its width is **measured**, not left to the box. The two labels are
 * different lengths, and an element with `width: auto` cannot transition
 * between them — it jumps, and takes the three links beside it with it. So
 * both labels are laid out hidden, their widths read back, and the pill is
 * given the one it needs as a number it can ease to. The flex row re-solves
 * every frame of that, which is what makes the links glide rather than hop.
 */

/** The air the role word keeps from the phone menu's bars when the lockup
 *  slides over to centre the name. */
const MENU_CLEAR = 8;

/** The mark beside the name, as a share of the wordmark's type. It stands
 *  taller than the wordmark's capitals on purpose — it is a monogram next to
 *  the name, not a letter in it. Its ceiling is the wheel's own line
 *  (`LINE`, 1.28em): past that the mark, not the type, would be setting the
 *  bar's height, and the bar's height is what the whole page's travel is
 *  measured from. */
const MARK_H = "0.95em";
const MARK_GAP = "0.4em";
const LOGO_ASPECT = 250 / 128.4459;

/** The pill's own change of mind: slow, because it is also the row's reflow. */
const PILL_MS = 900;
const PILL_EASE = "cubic-bezier(0.65, 0, 0.2, 1)";
/** The phone's gap between the lockup's line and the pill's, in px. */
const PILL_GAP = 12;

/** The phone menu opening to the full height of the window. Slower than the
 *  pill: it is the largest move the bar makes, and the one that changes what
 *  the whole screen is. */
const MENU_MS = 800;

/**
 * One of the quiet links, leaning toward the cursor.
 *
 * A component rather than a ref per link in the bar, because `useMagnetic` is a
 * hook and hooks cannot be called in a loop over a list of labels. It holds
 * nothing but the ref.
 */
function MagneticLink({
  onClick,
  className,
  size,
  hover,
  children,
}: {
  onClick: () => void;
  className: string;
  size: string;
  hover: { onMouseEnter: () => void; onMouseLeave: () => void };
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useMagnetic(ref);
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className={className}
      style={{ fontSize: size }}
      {...hover}
    >
      {children}
    </button>
  );
}

/**
 * One item's place in the page's arrival, left to right. A box around the
 * control rather than styles on it, which already uses its own opacity and
 * transition for hover.
 */
function Arrive({
  on,
  i,
  className = "flex shrink-0",
  children,
}: {
  on: boolean;
  i: number;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={className}
      style={{
        ...rise(on, NAV_AT + i * STEP_MS),
        pointerEvents: on ? undefined : "none",
      }}
    >
      {children}
    </span>
  );
}

export interface SiteNavProps {
  /** The page's arrival has begun; the bar's items come in on it. */
  entered: boolean;
  /** Docked at the top of the window, over the work, rather than resting on
   *  the landing. */
  stuck: boolean;
  /**
   * The box the page moves. It is written imperatively, every frame of the
   * journey — `max(0, restingTop - pageY)`, so the bar rides up with the
   * landing and then stops — which is why the page holds the ref rather than
   * passing a number through React.
   */
  outerRef: React.Ref<HTMLDivElement>;
  /** The gutters the landing's rows use, so all three line up. */
  gutter: string;
  width: number;
  /** A phone held upright: the quiet links collapse behind a hamburger, and
   *  the pill takes a line of its own under the row. */
  isPhone: boolean;
  /** The window's height — never `100vh`, which mobile chrome makes wrong.
   *  The phone's menu fills what is left of the window above or below the
   *  bar, so it has to be a real number. */
  height: number;
  /** Measured back out, because the page's travel is defined by it. */
  onHeight: (h: number) => void;

  /** The whole portfolio, and how much of it the tags let through. */
  totalCount: number;
  shownCount: number;
  /** True while any tag is on. */
  filtered: boolean;
  /** False inside an open project: there is no list for the panel to take. */
  filtersEnabled: boolean;
  /** A project is open: the pill and its reset leave the bar altogether. */
  projectOpen: boolean;
  onOpenFilters: () => void;
  /** Clear every tag — the X beside the pill, which is only there to be
   *  pressed when there is something to clear. */
  onResetTags: () => void;

  /** The pill, on the landing: down on to the work. */
  onEnterWork: () => void;

  onOpenInfo: (kind: "resume" | "contact") => void;
  /** The logo: back to the top of the landing. */
  onHome: () => void;
  /** Cursor on any of the links — the reel warps behind the landing's mark,
   *  and the gallery warps behind the portfolio's panels. */
  onLinkHover: (active: boolean) => void;
}

export default function SiteNav({
  entered,
  stuck,
  outerRef,
  gutter,
  width,
  isPhone,
  height,
  onHeight,
  totalCount,
  shownCount,
  filtered,
  filtersEnabled,
  projectOpen,
  onOpenFilters,
  onResetTags,
  onEnterWork,
  onOpenInfo,
  onHome,
  onLinkHover,
}: SiteNavProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  // All three controls lean toward the cursor. The pill takes the hook
  // directly rather than through a wrapper, because it already owns its own
  // markup and its measured width; the two quiet links go through
  // `MagneticLink` below, which is the same hook with a button around it.
  const pillRef = useRef<HTMLButtonElement>(null);
  useMagnetic(pillRef);

  // How much wider "Creative Director" is than "Andy Weitzel", measured by
  // the wheel itself. On the phone the lockup is centred, and the wheel
  // reserves the wider word's room with both words flush left inside it —
  // so the name, which is the word on screen most of the time, sits half
  // that slack to the left of the centre it is supposed to be on.
  const [nameSlack, setNameSlack] = useState(0);

  // ...but only as far as there is room for it. Sliding the lockup right to
  // centre the name carries the *role* word right with it, and that word is
  // the wider of the two: on a narrow window, or with the reader's own type
  // scaled up, its tail reaches the menu's bars. So the shift is capped at
  // what the row can actually give. Every number here is read off the DOM
  // rather than restated — the gutter and the bars' width are in the markup
  // once, and a copy of them here is a copy that drifts.
  //
  // Nothing measured is affected by the shift itself: the wheel's own box
  // keeps the wider word's width whatever its margin is, and the menu button
  // is positioned against the row, not laid out after the lockup. So this
  // reads the resting geometry once and does not chase its own tail.
  const rowRef = useRef<HTMLDivElement>(null);
  const lockRef = useRef<HTMLButtonElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const [shiftCap, setShiftCap] = useState(Number.POSITIVE_INFINITY);

  useEffect(() => {
    if (!isPhone) return;
    const row = rowRef.current;
    const lock = lockRef.current;
    const bar = barRef.current;
    if (!row || !lock || !bar) return;
    const read = () => {
      const mark = lock.firstElementChild as HTMLElement | null;
      const wheel = lock.lastElementChild as HTMLElement | null;
      if (!mark || !wheel) return;
      const gap = parseFloat(getComputedStyle(lock).columnGap) || 0;
      const full =
        mark.getBoundingClientRect().width +
        gap +
        wheel.getBoundingClientRect().width;
      const r = row.getBoundingClientRect();
      const centre = (r.x + r.right) / 2;
      const limit = bar.getBoundingClientRect().x - MENU_CLEAR;
      // The role word's right edge sits at `centre + full / 2 + shift / 2`.
      setShiftCap(Math.max(0, 2 * (limit - centre - full / 2)));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(row);
    void document.fonts?.ready.then(read);
    return () => ro.disconnect();
  }, [isPhone, width]);

  const nameShift = isPhone ? Math.min(nameSlack, shiftCap) : 0;

  // Sized here rather than passed in, because the bar's height — which the
  // whole page's geometry is derived from — is a consequence of these two
  // numbers and nothing else should be able to move them. Capped well short
  // of what the landing's old footer row ran to: that row had a band of its
  // own to fill, while this one has to sit over the work without becoming a
  // third of it on a large display.
  const wordSize = isPhone
    ? "clamp(22px, 6.6vw, 34px)"
    : "clamp(23px, 2.4vw, 40px)";
  const linkSize = isPhone
    ? "clamp(15px, 4.1vw, 19px)"
    : "clamp(15px, 1.25vw, 21px)";

  // The bar's own height decides where the page stops travelling, so it is
  // measured rather than stated: the wordmark is set in the display face and
  // its line box is not a number this file can know before the font loads.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => onHeight(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [onHeight, width, wordSize]);

  // The hamburger closes itself when the row comes back.
  useEffect(() => {
    if (!isPhone) setMenuOpen(false);
  }, [isPhone]);

  // How far the menu can open, measured from where the bar actually is.
  //
  // Not `windowHeight - barHeight`: on the landing the bar rests inside the
  // landing's bottom band with air under it, so the room above it is less
  // than that and a panel sized the other way would run off the top of the
  // window. The bar's own rect answers both directions exactly, and it is
  // read when the menu opens rather than held in state, since the bar moves
  // whenever the page does.
  const [menuRoom, setMenuRoom] = useState(0);
  // Which way it opened, held until it is open again. Reading `stuck` live
  // would flip the panel to the other side of the bar halfway through closing,
  // since the controls that close it are the ones that start the journey.
  const [menuDown, setMenuDown] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const el = boxRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setMenuDown(stuck);
    setMenuRoom(Math.max(0, Math.round(stuck ? height - r.bottom : r.top)));
  }, [menuOpen, stuck, height, width]);

  const hover = {
    onMouseEnter: () => onLinkHover(true),
    onMouseLeave: () => onLinkHover(false),
  };

  const link =
    "shrink-0 whitespace-nowrap font-medium text-black transition-opacity duration-500 hover:opacity-50 disabled:pointer-events-none disabled:opacity-30";

  // The count says what is on screen, not how many tags are on: two tags and
  // six can leave the same grid, so the number of tags counts the wrong
  // thing. Unfiltered it is the whole portfolio and says so.
  const workLabel = filtered
    ? `Tags / ${shownCount} shown`
    : `Tags / ${totalCount} shown`;

  // ---- the pill's two widths ---------------------------------------------
  //
  // Both labels are rendered hidden, at the real type size, and read back.
  // Measured rather than estimated from the character count: the display face
  // is proportional, the count changes as tags are touched, and the whole
  // point of having a number is that the pill can ease to it.
  const homeMeasureRef = useRef<HTMLSpanElement>(null);
  const workMeasureRef = useRef<HTMLSpanElement>(null);
  const [pillW, setPillW] = useState({ home: 0, work: 0 });
  const measurePill = useCallback(() => {
    const a = homeMeasureRef.current;
    const b = workMeasureRef.current;
    if (!a || !b) return;
    const home = Math.ceil(a.getBoundingClientRect().width);
    const work = Math.ceil(b.getBoundingClientRect().width);
    setPillW((was) =>
      was.home === home && was.work === work ? was : { home, work },
    );
  }, []);
  useEffect(() => {
    measurePill();
    const ro = new ResizeObserver(measurePill);
    if (homeMeasureRef.current) ro.observe(homeMeasureRef.current);
    if (workMeasureRef.current) ro.observe(workMeasureRef.current);
    // The first pass measures Helvetica; the display face is wider.
    void document.fonts?.ready.then(measurePill);
    return () => ro.disconnect();
  }, [measurePill, workLabel, linkSize, width]);

  const measuredPill = stuck ? pillW.work : pillW.home;

  // The pill's height, measured, because the reset X beside it is a circle
  // of exactly that size and there is no way to say so in CSS.
  //
  // `aspect-square` against a stretched height is circular in a flex row:
  // widths are resolved before `stretch` gives the item its height, so the
  // ratio has nothing to work from and the box comes out zero wide. It
  // measured square on the button itself and was clipped away to nothing by
  // its own wrapper, which is a shape of bug worth remembering — the
  // computed style was "correct" and the control was invisible.
  //
  // So it is read off the pill, the way the pill's own width is. Stated
  // arithmetic would mean repeating the line box, both paddings and the
  // stroke this one does not have, and being a pixel out the moment any of
  // them moves.
  const [pillH, setPillH] = useState(0);
  useEffect(() => {
    const el = pillRef.current;
    if (!el) return;
    const measure = () => {
      const h = Math.round(el.getBoundingClientRect().height);
      setPillH((was) => (was === h ? was : h));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [linkSize, width]);

  // Over an open project there is nothing for the tags to filter, so the pill
  // goes rather than standing there dimmed. Only at the work: on the landing
  // the same pill is the way in.
  const pillGone = stuck && projectOpen;

  // On a phone the pill has a line to itself, and the bar keeps its height
  // without it — the page's travel and the gallery's size are measured from
  // that. So the lockup and the menu's bars drop by half the vacated line,
  // which centres them in it. `PILL_GAP` is the column's own `gap-3`.
  const rowDrop = pillGone ? (PILL_GAP + pillH) / 2 : 0;

  const pill = (
    <span
      className="flex shrink-0 items-center"
      style={{
        // The space is kept, so the row never reflows around its absence.
        // `visibility` as well, so an unseen control takes no cursor or focus.
        opacity: pillGone ? 0 : 1,
        visibility: pillGone ? "hidden" : "visible",
        transition: `opacity ${PILL_MS}ms ${PILL_EASE}, visibility ${PILL_MS}ms`,
      }}
    >
      {/* The pill itself: one button whose label changes, not two that swap.
          A stroke that stayed put through the change is the point — it is the
          same control either side of the journey. */}
      <button
        ref={pillRef}
        type="button"
        onClick={() => {
          setMenuOpen(false);
          if (stuck) onOpenFilters();
          else onEnterWork();
        }}
        {...hover}
        disabled={stuck && !filtersEnabled}
        className="relative shrink-0 overflow-hidden rounded-full border border-black font-medium text-black transition-[width,opacity,background-color,color] hover:bg-black hover:text-white disabled:pointer-events-none disabled:opacity-30"
        style={{
          fontSize: linkSize,
          // Two paddings and the measured label. The width is the thing being
          // animated, so it has to include its own padding rather than let
          // the box add it after the fact.
          padding: "0.45em 1.1em",
          width: measuredPill ? `calc(${measuredPill}px + 2.2em + 2px)` : "auto",
          transitionDuration: `${PILL_MS}ms, ${PILL_MS}ms, 500ms, 500ms`,
          transitionTimingFunction: PILL_EASE,
        }}
        aria-label={
          stuck
            ? filtered
              ? `Tags — showing ${shownCount} of ${totalCount} works`
              : `Tags — showing all ${totalCount} works`
            : "Portfolio — go to the work"
        }
      >
        {/* Both labels, stacked and cross-fading, so neither reflows the
            other and the width above is the only thing that moves.
            `visibility` as well as opacity, and transitioned with it: an
            element at opacity 0 is still *there*, so without this the button
            read as "Portfolio Tags / 27 shown" to anything that asks
            for its text — a copy, a test, a screen reader that ignores
            aria-label. visibility animates discretely, so it flips at the
            far end of the fade either way. */}
        <span className="relative block whitespace-nowrap">
          <span
            className="block transition-[opacity,visibility]"
            style={{
              opacity: stuck ? 0 : 1,
              visibility: stuck ? "hidden" : "visible",
              transitionDuration: `${PILL_MS * 0.5}ms`,
              transitionDelay: stuck ? "0ms" : `${PILL_MS * 0.4}ms`,
            }}
            aria-hidden={stuck}
          >
            Portfolio
          </span>
          <span
            className="absolute left-0 top-0 block whitespace-nowrap transition-[opacity,visibility]"
            style={{
              opacity: stuck ? 1 : 0,
              visibility: stuck ? "visible" : "hidden",
              transitionDuration: `${PILL_MS * 0.5}ms`,
              transitionDelay: stuck ? `${PILL_MS * 0.4}ms` : "0ms",
            }}
            aria-hidden={!stuck}
          >
            {workLabel}
          </span>
        </span>
      </button>

      {/* Reset, inline beside the pill and only while there is something to
          clear: a control whose only state is "does nothing" is noise. Its
          own width eases from nothing so the row is never jolted by it. */}
      <span
        className="flex shrink-0 items-center overflow-hidden"
        style={{
          maxWidth: stuck && filtered ? pillH || "3em" : 0,
          // No gap to the pill: the glyph already sits well inside its own
          // circle, and a margin on top of that read as the X drifting off.
          opacity: stuck && filtered ? 1 : 0,
          // Clipping hides it but leaves it clickable, which is how an
          // invisible control takes a cursor.
          pointerEvents: stuck && filtered ? "auto" : "none",
          transition: `max-width ${PILL_MS}ms ${PILL_EASE}, opacity 500ms ease`,
        }}
        aria-hidden={!(stuck && filtered)}
      >
        {/* The pill's type size and the pill's 0.45em of padding, so the two
            are the same height — but **no stroke**. Two outlines side by
            side read as two controls of equal weight, and this one is a
            footnote to the pill: it exists only while a tag is on and only
            to undo it. Without the ring it is a mark beside the pill rather
            than a second button competing with it, and the hover fill is
            what says it is pressable. Round rather than pill-shaped because
            it holds one glyph, and `aspect-square` takes its width from the
            height the shared padding gives it.

            The size is the pill's own height, measured (see `pillH`) and
            given to both sides here. Matching paddings around a matching
            line box was tried first and is a pixel out the moment the two
            differ in anything that adds to a box — which they do, since the
            pill has a 1px stroke and this has none. `aspect-square` against
            a stretched height was tried after it and is worse: it resolves
            to zero in a flex row, so the control measured square and was
            clipped away to nothing. */}
        <button
          type="button"
          onClick={() => {
            // The X collapses from under the cursor, so no leave follows.
            onLinkHover(false);
            onResetTags();
          }}
          {...hover}
          tabIndex={stuck && filtered ? 0 : -1}
          aria-label="Clear every tag"
          className="relative flex shrink-0 items-center justify-center rounded-full font-medium text-black transition-colors duration-500 hover:bg-black hover:text-white"
          style={{ fontSize: linkSize, width: pillH || "2.4em", height: pillH || "2.4em" }}
        >
          <svg
            viewBox="0 0 24 24"
            width="0.78em"
            height="0.78em"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.6}
            strokeLinecap="round"
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          >
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>
      </span>
    </span>
  );

  const lockup = (
    <button
      ref={lockRef}
      type="button"
      onClick={() => {
        setMenuOpen(false);
        onHome();
      }}
      {...hover}
      aria-label="Andy Weitzel — back to the top"
      className="flex shrink-0 items-baseline justify-start text-left transition-opacity duration-500 hover:opacity-60"
      style={{ fontSize: wordSize, gap: MARK_GAP }}
    >
      {/* Hidden from assistive tech: the wheel beside it already reads the
          name, and the mark's own label would say it a second time. */}
      <span
        aria-hidden
        className="block shrink-0"
        style={{ height: MARK_H, width: `calc(${MARK_H} * ${LOGO_ASPECT})` }}
      >
        <LogoMark className="block h-full w-full text-black" />
      </span>
      {/* A negative right margin, not a narrower box: the wheel keeps the
          wider word's width, so "Creative Director" is never clipped, but it
          stops *claiming* that width in the row's layout. The button is then
          as wide as the mark and the name, which is what `justify-center`
          centres — and the words stay flush left against the mark, so the
          gap between the two does not breathe as the wheel rolls. */}
      <NameWheel
        className="font-medium tracking-tighter"
        style={{ fontSize: "1em", marginRight: -nameShift }}
        onSlack={setNameSlack}
        running={entered}
      />
    </button>
  );

  // The same two links at whatever size is asked for: the row's own in the
  // bar, the wordmark's inside the phone's open menu. A function rather than
  // two copies, because the same labels in two places is exactly the
  // duplication this component exists to have removed. There were three:
  // Work Reel led them, opening the full reel over the page, and was removed
  // with that overlay — the reel is what plays inside the landing's mark.
  const quietAt = (size: string, sep?: ReactNode) => (
    <>
      <Arrive on={entered} i={2}>
        <MagneticLink
          onClick={() => onOpenInfo("resume")}
          className={link}
          size={size}
          hover={hover}
        >
          Resume
        </MagneticLink>
      </Arrive>
      {sep}
      <Arrive on={entered} i={3}>
        <MagneticLink
          onClick={() => onOpenInfo("contact")}
          className={link}
          size={size}
          hover={hover}
        >
          Contact
        </MagneticLink>
      </Arrive>
    </>
  );
  // The right track's gaps, either side of Resume: two spacers that grow
  // equally, so Resume sits centred between the pill and Contact (and
  // between the lockup and Contact once the pill has gone over an open
  // project). The basis is the old `gap-x-6`, the least any gap may be.
  const spacer = () => (
    <span aria-hidden className="shrink-0" style={{ flexGrow: 1, flexBasis: 24 }} />
  );
  const quiet = quietAt(linkSize, spacer());

  return (
    <div
      ref={outerRef}
      data-sitenav
      className="fixed inset-x-0 top-0 z-[60]"
      style={{ willChange: "transform" }}
    >
      {/* The two labels, laid out but never seen. `absolute` so they cost no
          space, and `visibility: hidden` rather than `display: none` so they
          are still laid out and therefore still measurable. */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-0 top-0 h-0 overflow-hidden"
        style={{ visibility: "hidden" }}
      >
        <span
          ref={homeMeasureRef}
          className="inline-block whitespace-nowrap font-medium"
          style={{ fontSize: linkSize }}
        >
          Portfolio
        </span>
        <span
          ref={workMeasureRef}
          className="inline-block whitespace-nowrap font-medium"
          style={{ fontSize: linkSize }}
        >
          {workLabel}
        </span>
      </div>

      <div
        ref={boxRef}
        className="w-full"
        style={{
          // The bar only earns a background once it is over the work. On the
          // landing it is standing on the white plate, and a second white
          // box with a rule under it would draw a line across the gate.
          background: stuck ? "#ffffff" : "transparent",
          borderBottom: `1px solid ${stuck ? "rgba(0,0,0,0.12)" : "transparent"}`,
          transition: "background 0.6s ease, border-color 0.6s ease",
        }}
      >
        {isPhone ? (
          <div
            data-navrow
            className={`flex w-full flex-col items-center gap-3 ${gutter}`}
            style={{ paddingTop: 14, paddingBottom: 14 }}
          >
            {/* The lockup is centred on the window, and the hamburger is
                taken out of the flow to let it be: `justify-between` put the
                mark wherever the burger's width happened to leave it, which
                on a phone is visibly off-centre.

                It hangs out past the row's gutter to sit 20px inside the
                window's edge (`-right-7` against the phone's 48px). Held on
                the gutter it crowded the lockup, and read as part of the
                branding rather than as the window's own control. Its two bars
                are `items-end`, so the ink and not the 36px hit box is what
                lands there. */}
            <div
              ref={rowRef}
              className="relative flex w-full items-center justify-center"
              style={{
                transform: `translateY(${rowDrop}px)`,
                transition: `transform ${PILL_MS}ms ${PILL_EASE}`,
              }}
            >
              <Arrive on={entered} i={0}>
                {lockup}
              </Arrive>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-label={menuOpen ? "Close menu" : "Open menu"}
                aria-expanded={menuOpen}
                className="absolute -right-7 top-1/2 flex h-9 w-9 shrink-0 -translate-y-1/2 flex-col items-end justify-center"
              >
                <Arrive on={entered} i={2} className="flex flex-col items-end gap-[6px]">
                  {/* Two rules that cross into an X rather than three that fold
                      into one: the middle bar of a three-bar burger has nowhere
                      to go that isn't a fade, and a fade mid-rotation reads as a
                      dropped frame. */}
                  <span
                    ref={barRef}
                    className="block h-[2px] w-5 bg-black transition-transform duration-500"
                    style={{
                      transform: menuOpen
                        ? "translateY(4px) rotate(45deg)"
                        : "none",
                    }}
                  />
                  <span
                    className="block h-[2px] w-5 bg-black transition-transform duration-500"
                    style={{
                      transform: menuOpen
                        ? "translateY(-4px) rotate(-45deg)"
                        : "none",
                    }}
                  />
                </Arrive>
              </button>
            </div>
            {/* A line of its own, because the lockup holds the width of
                "Creative Director" and a 390px line inside these gutters
                cannot carry both. Centred under the lockup, on the same
                axis, so the two read as one stacked block. Not behind the
                hamburger, though: on the landing this is the only way to the
                work, and the way in does not belong under a menu. */}
            <Arrive on={entered} i={1} className="flex w-full justify-center">
              {pill}
            </Arrive>
          </div>
        ) : (
          /* Three columns, `1fr auto 1fr`: the lockup in the left one, the
             pill in the middle, Resume and Contact in the right. Two equal
             outer tracks are what put the pill on the window's centre line
             exactly, whatever the lockup and the links measure, and inside
             the right track a growing spacer either side of Resume centres it
             between the pill and Contact. The lockup is flush against the
             left gutter, which is the one thing here that must not move,
             since the landing's weather row starts on that same line.
             `quiet` is a fragment, so its two buttons land in the right
             track directly.

             It used to be four children with an equal gap between each,
             which put the pill wherever the lockup's width left it. Andy
             asked for it centred on 2026-12-09.

             Over an open project the pill's slot closes as it fades: a grid
             track eased from 1fr to 0fr, which (unlike a width) follows the
             pill's real width, reset X and all, without measuring it. Clipped
             only while closed, so the pill's lean is never cut at rest. The
             left track eases to 0fr with it, which shrinks it to the
             lockup's own width, so the right track's spacers then spread the
             lockup, Resume and Contact evenly over the room the pill gave
             up. The reset X sits inside the centred column, so while a tag
             is on the pill and its X are centred together. */
          <div
            data-navrow
            className={`grid w-full items-center ${gutter}`}
            style={{
              paddingTop: 20,
              paddingBottom: 20,
              gridTemplateColumns: pillGone ? "0fr auto 1fr" : "1fr auto 1fr",
              transition: `grid-template-columns ${PILL_MS}ms ${PILL_EASE}`,
            }}
          >
            {/* The left track's own gap to the pill, matching the 24px
                spacer the right track opens with, so the two halves stay
                equal even when the window is too narrow for the lockup to
                leave any slack. It closes with the pill. */}
            {/* No `min-w-0` here: the track's 0fr has to stop at the
                lockup's own width, and that minimum is what a grid item's
                automatic min-width gives it. With it, 0fr collapsed the
                track to nothing and the lockup hung out over the links. */}
            <div
              className="flex justify-start"
              style={{
                paddingRight: pillGone ? 0 : 24,
                transition: `padding-right ${PILL_MS}ms ${PILL_EASE}`,
              }}
            >
              <Arrive on={entered} i={0}>
                {lockup}
              </Arrive>
            </div>
            <Arrive on={entered} i={1}>
              <div
                className="grid"
                style={{
                  gridTemplateColumns: pillGone ? "0fr" : "1fr",
                  transition: `grid-template-columns ${PILL_MS}ms ${PILL_EASE}`,
                }}
              >
                <div
                  className="min-w-0"
                  style={{ overflow: pillGone ? "hidden" : "visible" }}
                >
                  {pill}
                </div>
              </div>
            </Arrive>
            <div className="flex min-w-0 items-center">
              {spacer()}
              {quiet}
            </div>
          </div>
        )}
      </div>

      {/* The phone's menu: the bar opening to the full height of the window.
          **Up on the landing, down over the work** — it grows into whatever
          the bar is standing in front of, and the bar is at the bottom of
          the landing and at the top of the work. A panel that always dropped
          downwards would, on the landing, open off the bottom of the window.
          Which is also why it is absolute against the nav rather than a
          sibling in flow: `bottom: 100%` and `top: 100%` are the same
          element, one line apart.

          The links are set at the wordmark's size and centred in it. The
          menu is the whole screen while it is open, so the size the bar uses
          for a quiet link in a row would leave two small words adrift in a
          white field. */}
      {isPhone && (
        <div
          data-navmenu
          className="absolute inset-x-0 overflow-hidden bg-white"
          style={{
            [menuDown ? "top" : "bottom"]: "100%",
            height: menuOpen ? menuRoom : 0,
            transition: `height ${MENU_MS}ms ${PILL_EASE}`,
          }}
          aria-hidden={!menuOpen}
        >
          {/* Held at its full height and pinned to the bar's own edge, so
              the links stay where they will come to rest and the panel
              uncovers them. Centring inside a box whose height is animating
              would slide them half the window as it opened. */}
          <div
            className={`absolute inset-x-0 flex flex-col items-center justify-center gap-8 ${gutter}`}
            style={{ height: menuRoom, [menuDown ? "top" : "bottom"]: 0 }}
            onClick={() => setMenuOpen(false)}
          >
            {quietAt(wordSize)}
          </div>
        </div>
      )}
    </div>
  );
}
