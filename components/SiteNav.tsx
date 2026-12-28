"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { NAV_AT, STEP_MS, rise } from "@/lib/entrance";
import { useMagnetic } from "@/lib/magnetic";
import { VIEWS, type View } from "@/lib/portfolioMeta";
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
 * drag, so this is it. At the work the same stroke opens out into a three-way
 * toggle, All Work / Brands / Experiential, because the thing in that position
 * is always "what you are looking at": somewhere to go while you are above the
 * work, and which part of it is showing once you are in it. One control rather
 * than two that swap, so the stroke around it never blinks.
 *
 * Its width is **measured**, not left to the box. An element with
 * `width: auto` cannot transition between two contents — it jumps, and takes
 * the links beside it with it. So both are laid out at their natural size,
 * read back, and the pill is given the one it needs as a number it can ease
 * to. The row re-solves every frame of that, which is what makes the links
 * glide rather than hop.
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
/** The toggle's black thumb: how far inside the stroke it sits, in px, and how
 *  long it takes to slide from one option to the next. */
const THUMB_INSET = 4;
const THUMB_MS = 650;
/** Each option's own room either side of its word. */
const OPTION_PAD = "0.95em";
/** The least room the toggle's long labels may leave either side of
 *  Resume, and between the lockup and the pill, before the bar falls back to
 *  the short ones. Twice the row's own minimum gap, so the long toggle never
 *  appears squeezed against its neighbours. */
const LONG_MIN_GAP = 48;
/** The toggle's opacity while a project is open and it has nothing to do:
 *  plainly off, but still legible, so it reads as the same control. */
const PILL_OFF_OPACITY = 0.3;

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
  /**
   * The desktop row's side gutters in px, overriding `gutter` there: where
   * the work list's title words begin (lib/rail's `navGutter`), so the
   * lockup stands on the line the titles start on and Contact ends as far
   * from the right edge. Null keeps `gutter`.
   */
  gutterPx: number | null;
  width: number;
  /** A narrow window: the quiet links collapse behind a hamburger, and
   *  the pill takes a line of its own under the row. */
  isPhone: boolean;
  /** The window's height — never `100vh`, which mobile chrome makes wrong.
   *  The phone's menu fills what is left of the window above or below the
   *  bar, so it has to be a real number. */
  height: number;
  /** Measured back out, because the page's travel is defined by it. */
  onHeight: (h: number) => void;

  /** Which part of the work the toggle has on. */
  view: View;
  onSelectView: (view: View) => void;
  /** A project is open: the pill leaves the bar altogether. */
  projectOpen: boolean;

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
  gutterPx,
  width,
  isPhone,
  height,
  onHeight,
  view,
  onSelectView,
  projectOpen,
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
  const pillRef = useRef<HTMLDivElement>(null);
  // Over an open project there is nothing for the toggle to change, so it is
  // shown disabled: dimmed, unpressable, and still where it always is. Only
  // at the work: on the landing the same pill is the way in. It used to fade
  // out altogether and close its slot, which moved everything else in the
  // bar on every open and close; Andy asked for it to stay, disabled, on
  // 2026-12-21. It stops leaning toward the cursor too — a control that
  // reaches for the hand reads as one that can be pressed.
  const pillOff = stuck && projectOpen;
  useMagnetic(pillRef, !pillOff);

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

  // ---- the pill's two widths, and where the thumb goes --------------------
  //
  // All read off the real thing rather than off hidden copies: both contents
  // are always laid out at their natural size inside the pill, whichever is
  // showing, and the toggle is out of flow so the pill's current width never
  // squeezes it. Layout offsets rather than rects, because the pill leans
  // toward the cursor and a rect would carry that.
  const homeRef = useRef<HTMLSpanElement>(null);
  const toggleRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [sizes, setSizes] = useState<{
    home: number;
    work: number;
    /** Each option's left edge and width inside the toggle. */
    options: { x: number; w: number }[];
  }>({ home: 0, work: 0, options: [] });
  useEffect(() => {
    const home = homeRef.current;
    const toggle = toggleRef.current;
    const box = pillRef.current;
    if (!home || !toggle || !box) return;
    const measure = () => {
      const next = {
        home: Math.ceil(home.offsetWidth),
        work: Math.ceil(toggle.offsetWidth),
        options: optionRefs.current.map((el) => ({
          x: el?.offsetLeft ?? 0,
          w: el?.offsetWidth ?? 0,
        })),
      };
      setSizes((was) =>
        JSON.stringify(was) === JSON.stringify(next) ? was : next,
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(home);
    ro.observe(toggle);
    // The first pass measures the fallback face; the display face differs.
    void document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [linkSize, width]);

  // ---- the long labels, and whether the bar has room for them -------------
  //
  // The toggle's fuller names ("Branding & Integrated Marketing") are shown
  // only where the desktop row can carry them with LONG_MIN_GAP to spare
  // either side; everywhere else it keeps the short ones. Their width is read
  // off a hidden copy (`longRef`), since it has to be known while the short
  // set is the one on screen. Nothing the test reads depends on which set is
  // showing — the copy, the lockup, the two links and the row's own width —
  // so the choice cannot feed back into itself and flicker at the threshold.
  // A phone's bar never fits them, and keeps the short set.
  const longRef = useRef<HTMLDivElement>(null);
  const deskRowRef = useRef<HTMLDivElement>(null);
  const linksRef = useRef<HTMLDivElement>(null);
  const [longFits, setLongFits] = useState(false);
  useEffect(() => {
    const long = longRef.current;
    const row = deskRowRef.current;
    const links = linksRef.current;
    const lock = lockRef.current;
    if (isPhone || !long || !row || !links || !lock) {
      setLongFits(false);
      return;
    }
    const test = () => {
      const cs = getComputedStyle(row);
      const inner =
        row.clientWidth -
        parseFloat(cs.paddingLeft) -
        parseFloat(cs.paddingRight);
      const linksW = [...links.querySelectorAll("button")].reduce(
        (sum, b) => sum + b.offsetWidth,
        0,
      );
      // The two outer tracks are equal, so the wider side's need is both's.
      const side = Math.max(
        lock.offsetWidth + LONG_MIN_GAP,
        linksW + 2 * LONG_MIN_GAP,
      );
      setLongFits(long.offsetWidth + 2 + 2 * side <= inner);
    };
    test();
    const ro = new ResizeObserver(test);
    ro.observe(row);
    ro.observe(long);
    void document.fonts?.ready.then(test);
    return () => ro.disconnect();
  }, [isPhone, width, linkSize, gutterPx]);
  const optionLabel = (v: (typeof VIEWS)[number]) =>
    longFits && v.long ? v.long : v.label;

  const measuredPill = stuck ? sizes.work : sizes.home;
  const thumb = sizes.options[VIEWS.findIndex((v) => v.value === view)];

  // The two contents cross-fade. `visibility` as well as opacity, and
  // transitioned with it: an element at opacity 0 is still *there*, so without
  // this the toggle could be focused and clicked on the landing, and the pill
  // would read as both at once to anything that asks for its text. It animates
  // discretely, so it flips at the far end of the fade either way.
  const face = (on: boolean): React.CSSProperties => ({
    opacity: on ? 1 : 0,
    // Inherited, not "visible", so a `hidden` anywhere above it still wins.
    // (It once showed through the pill's own, when the pill hid over an open
    // project, and left an unseen toggle clickable there.)
    visibility: on ? "inherit" : "hidden",
    transitionProperty: "opacity, visibility",
    transitionDuration: `${PILL_MS * 0.5}ms`,
    transitionDelay: on ? `${PILL_MS * 0.4}ms` : "0ms",
  });

  const pill = (
    <span
      className="flex shrink-0 items-center"
      aria-disabled={pillOff || undefined}
      style={{
        // Dimmed rather than gone, and out of reach of the pointer, so it
        // takes no hover (no warp, no cursor state) and no click. Its
        // options are `disabled` as well, which is what keeps them out of
        // the tab order and says so to assistive tech.
        opacity: pillOff ? PILL_OFF_OPACITY : 1,
        pointerEvents: pillOff ? "none" : undefined,
        transition: `opacity ${PILL_MS}ms ${PILL_EASE}`,
      }}
    >
      {/* One stroke, opening from the landing's button into the toggle. That
          it stays put through the change is the point: it is the same control
          either side of the journey. */}
      <div
        ref={pillRef}
        data-navpill
        className="relative shrink-0 overflow-hidden rounded-full border border-black font-medium text-black"
        style={{
          fontSize: linkSize,
          // The box's own 2px of stroke on top of what was measured.
          width: measuredPill ? measuredPill + 2 : "auto",
          transition: `width ${PILL_MS}ms ${PILL_EASE}`,
        }}
      >
        {/* The landing's face: the way down. In flow, so it is what gives the
            pill its height in both states. */}
        <div style={face(!stuck)}>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onEnterWork();
            }}
            {...hover}
            aria-label="Portfolio — go to the work"
            className="flex w-full justify-center whitespace-nowrap transition-colors duration-500 hover:bg-black hover:text-white"
          >
            <span
              ref={homeRef}
              className="block shrink-0"
              style={{ padding: "0.45em 1.1em" }}
            >
              Portfolio
            </span>
          </button>
        </div>

        {/* The work's face: the toggle. Out of flow and centred, so the pill
            opens over it from the middle. */}
        <div
          className="absolute inset-y-0 left-1/2 -translate-x-1/2"
          style={face(stuck)}
        >
          <div
            ref={toggleRef}
            role="group"
            aria-label="Show"
            className="relative flex h-full w-max"
            style={{ padding: `0 ${THUMB_INSET}px` }}
          >
            {VIEWS.map((v, i) => (
              <button
                key={v.value}
                ref={(el) => void (optionRefs.current[i] = el)}
                type="button"
                aria-pressed={v.value === view}
                disabled={pillOff}
                onClick={() => onSelectView(v.value)}
                // The warp is for an option there is something to press for;
                // over the one already on, it would only hide the work.
                onMouseEnter={() => onLinkHover(v.value !== view)}
                onMouseLeave={hover.onMouseLeave}
                className="flex h-full items-center whitespace-nowrap transition-opacity duration-500 hover:opacity-50 aria-pressed:hover:opacity-100"
                style={{ padding: `0 ${OPTION_PAD}` }}
              >
                {optionLabel(v)}
              </button>
            ))}
            {/* The thumb: the same three words again in white on black, cut
                down to a pill over the one that is on. Sliding the cut rather
                than a black box under the type is what turns each letter over
                exactly at the thumb's edge, instead of cross-fading a word
                through grey while the box passes it. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 flex bg-black text-white"
              style={{
                padding: `0 ${THUMB_INSET}px`,
                clipPath: thumb
                  ? `inset(${THUMB_INSET}px ${sizes.work - thumb.x - thumb.w}px ${THUMB_INSET}px ${thumb.x}px round 999px)`
                  : "inset(50%)",
                transition: `clip-path ${THUMB_MS}ms ${PILL_EASE}`,
              }}
            >
              {VIEWS.map((v) => (
                <span
                  key={v.value}
                  className="flex h-full items-center whitespace-nowrap"
                  style={{ padding: `0 ${OPTION_PAD}` }}
                >
                  {optionLabel(v)}
                </span>
              ))}
            </div>
          </div>
          {/* The long labels, laid out and never seen, so their width is
              known while the short set is the one showing (`longFits`). */}
          <div
            ref={longRef}
            aria-hidden
            className="pointer-events-none invisible absolute left-0 top-0 flex h-full w-max"
            style={{ padding: `0 ${THUMB_INSET}px` }}
          >
            {VIEWS.map((v) => (
              <span
                key={v.value}
                className="flex h-full items-center whitespace-nowrap"
                style={{ padding: `0 ${OPTION_PAD}` }}
              >
                {v.long ?? v.label}
              </span>
            ))}
          </div>
        </div>
      </div>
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
             asked for it centred on 2026-12-09, and again on 2026-12-21,
             after equal gaps had briefly put it 56px left of centre at 1920.

             The gutters either side are where the work list's title words
             begin (`gutterPx`, lib/rail's navGutter), so the lockup stands
             on the line the titles start on and Contact ends as far from the
             right edge.

             Over an open project the pill stays where it is, disabled (see
             `pillOff`), so nothing in the row moves on an open or a close. It
             used to fade out and close its slot (a grid track eased to 0fr),
             which spread the lockup, Resume and Contact over the room. */
          <div
            ref={deskRowRef}
            data-navrow
            className={`grid w-full items-center ${gutter}`}
            style={{
              paddingTop: 20,
              paddingBottom: 20,
              ...(gutterPx != null
                ? { paddingLeft: gutterPx, paddingRight: gutterPx }
                : null),
              gridTemplateColumns: "1fr auto 1fr",
            }}
          >
            {/* The left track's own gap to the pill, matching the 24px
                spacer the right track opens with, so the two halves stay
                equal even when the window is too narrow for the lockup to
                leave any slack. No `min-w-0`: the track must not shrink
                below the lockup's own width, which is what a grid item's
                automatic min-width holds it to. */}
            <div className="flex justify-start" style={{ paddingRight: 24 }}>
              <Arrive on={entered} i={0}>
                {lockup}
              </Arrive>
            </div>
            <Arrive on={entered} i={1}>
              {pill}
            </Arrive>
            <div ref={linksRef} className="flex min-w-0 items-center">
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
