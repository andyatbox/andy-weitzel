"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { PortfolioItem } from "@/lib/portfolios";
import { shouldLoop, type ScrollEngine } from "@/lib/ScrollEngine";
import type { ViewportState } from "@/lib/useViewport";
import LogoMark from "./LogoMark";
import NameWheel from "./NameWheel";
import Pill from "./Pill";
import FilterPanel from "./FilterPanel";
import { railMetrics, railWidth } from "@/lib/rail";

interface MenuProps {
  /** What the tags let through — the list, and what the count counts. */
  items: PortfolioItem[];
  /** The whole portfolio, so the count can say when it is showing all of it. */
  totalCount: number;
  isLandscape: boolean;
  viewport: ViewportState;
  engine: ScrollEngine;
  intro: boolean;
  onSelectItem: (index: number) => void;
  // Prev/next chevrons: ±1 teaser, no wheel or drag involved.
  onStepItem: (delta: number) => void;
  onOpenInfo: (kind: "resume" | "contact") => void;
  // The sizzle reel, full-screen and flat — the same stream the landing gate
  // bends through WebGL.
  onOpenReel: () => void;
  // Hovering the logo or the four pills toggles the post-process effect.
  onInfoHover: (active: boolean) => void;
  // A quick, clean tap/click on the logo: back to the landing.
  onHome: () => void;
  // Press-and-hold on the logo: the post-process effect for as long as it's
  // held (the only way to reach it on touch, which has no hover).
  onLogoHold: (held: boolean) => void;
  // --- the filter panel, which slides in over this one -------------------
  /** True while the rail shows the tags instead of the brand block + list. */
  filtersOpen: boolean;
  /** Every tag the portfolio in front of the visitor carries, in order. */
  filterTags: string[];
  selectedTags: string[];
  onOpenFilters: () => void;
  onCloseFilters: () => void;
  onToggleTag: (tag: string) => void;
  onResetTags: () => void;
}

// How long the rail takes to trade the brand block for the tag row. Matched
// to the gallery's own morph into the grid (see GRID_EASE in Gallery) rather
// than to the intro slide, so the two read as one movement.
const FILTER_SLIDE_MS = 520;
const FILTER_SLIDE_EASE = "cubic-bezier(0.7, 0, 0.2, 1)";

// Logo gestures: held this long it's a hold, not a tap; moved this far it's
// a drag (which scrolls the gallery, as anywhere else on the page).
const LOGO_HOLD_MS = 350;
const LOGO_MOVE_PX = 8;

/**
 * The logo, as a button that tells a tap from a hold or a drag. Only a quick,
 * clean tap/click goes home; holding plays the effect until release (and the
 * release then does nothing); a drag cancels both.
 */
function LogoButton({
  width,
  hoverFx,
  onHome,
  onHold,
}: {
  width: number | string;
  hoverFx: { onMouseEnter: () => void; onMouseLeave: () => void };
  onHome: () => void;
  onHold: (held: boolean) => void;
}) {
  const g = useRef<{
    id: number;
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout> | undefined;
    held: boolean;
    void: boolean;
  } | null>(null);

  const end = (go: boolean) => {
    const s = g.current;
    if (!s) return;
    g.current = null;
    clearTimeout(s.timer);
    if (s.held) onHold(false);
    else if (go && !s.void) onHome();
  };
  // Unmounting mid-hold (the menu going away) mustn't leave the effect on.
  const onHoldRef = useRef(onHold);
  onHoldRef.current = onHold;
  useEffect(
    () => () => {
      const s = g.current;
      if (!s) return;
      clearTimeout(s.timer);
      if (s.held) onHoldRef.current(false);
    },
    [],
  );

  return (
    <button
      type="button"
      aria-label="Andy Weitzel — back to the start"
      // `block`, not `inline-block`: an inline box carries a baseline gap of
      // a few px under the mark, which is invisible on its own but throws
      // off anything laid out against the logo's centre — Project Filter
      // beside it sat three px low.
      className="block touch-manipulation select-none"
      style={{ WebkitTouchCallout: "none" }}
      {...hoverFx}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        end(false);
        const s = {
          id: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          timer: undefined as ReturnType<typeof setTimeout> | undefined,
          held: false,
          void: false,
        };
        s.timer = setTimeout(() => {
          s.held = true;
          onHold(true);
        }, LOGO_HOLD_MS);
        g.current = s;
      }}
      onPointerMove={(e) => {
        const s = g.current;
        if (!s || e.pointerId !== s.id || s.void) return;
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > LOGO_MOVE_PX) {
          s.void = true;
          clearTimeout(s.timer);
          if (s.held) {
            s.held = false;
            onHold(false);
          }
        }
      }}
      onPointerUp={(e) => {
        if (g.current?.id === e.pointerId) end(true);
      }}
      onPointerCancel={() => end(false)}
      onPointerLeave={(e) => {
        // A mouse pressed on the logo and dragged off it isn't a click.
        if (e.pointerType === "mouse") end(false);
      }}
      // Keyboard activation only (detail 0) — pointer clicks are decided above.
      onClick={(e) => {
        if (e.detail === 0) onHome();
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <LogoMark className="block h-auto shrink-0 text-white" style={{ width }} />
    </button>
  );
}

// Half-window (in item steps) used to size the row pitch and how many copies
// of the list to render. Landscape's top/bottom dissolve is a mask on the list
// layer, not per-item opacity; portrait has no dissolve at all.
const FADE_ZERO = 6;

/**
 * Placement of node `k` against continuous scroll `progress`, in item steps:
 * the nearest wrapped copy while the list loops, or simply where it is once
 * it has two ends.
 */
function place(k: number, progress: number, total: number, wrap: boolean) {
  const p = k - progress;
  if (!wrap) return p;
  const m = ((p % total) + total) % total;
  return m > total / 2 ? m - total : m;
}

/**
 * One chevron of the list stepper. `dir` is the item delta, so -1 points up
 * (previous) and +1 down (next) — the list rides up as the index grows, which
 * matches the direction a wheel would push it.
 */
function StepButton({
  dir,
  size,
  onClick,
}: {
  dir: -1 | 1;
  size: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      // Distinct from the open-project nav's "Previous/Next project", which is
      // the same words for a different action.
      aria-label={dir < 0 ? "Previous teaser" : "Next teaser"}
      className="flex items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:border-white hover:bg-white hover:text-black"
      style={{ width: size, height: size }}
    >
      <svg
        width={Math.round(size * 0.5)}
        height={Math.round(size * 0.5)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={dir < 0 ? { transform: "rotate(180deg)" } : undefined}
      >
        <polyline points="6 9 12 15 18 9" />
      </svg>
    </button>
  );
}

export default function Menu({
  items,
  totalCount,
  isLandscape,
  viewport,
  engine,
  intro,
  onSelectItem,
  onStepItem,
  onOpenInfo,
  onOpenReel,
  onInfoHover,
  onHome,
  onLogoHold,
  filtersOpen,
  filterTags,
  selectedTags,
  onOpenFilters,
  onCloseFilters,
  onToggleTag,
  onResetTags,
}: MenuProps) {
  const hoverFx = {
    onMouseEnter: () => onInfoHover(true),
    onMouseLeave: () => onInfoHover(false),
  };
  const isXL = viewport.width >= 1200;
  const isLarge = viewport.width >= 992;
  const isMedium = viewport.width >= 768;
  // Wide displays: the rail is wider than a flat quarter and spends the extra
  // on a left inset, so everything anchored to its left edge moves in by the
  // same amount and the content column keeps its width. See lib/rail.
  const rail = railMetrics(viewport.width, isLandscape);
  const railPad = (isLarge ? 28 : 20) + rail.inset;
  const fontSize =
    (isXL ? 21 : isLarge ? 18 : isMedium ? 16 : 14) + rail.fontBump;
  const baseRow = Math.round(fontSize * 1.95);
  // Vertical breathing space added to each row's measured (possibly wrapped)
  // height in portrait, so multi-line items still separate cleanly.
  const ROW_GAP = Math.round(fontSize * 0.6);

  // Landscape: the brand block floats over the top of the full-height list, so
  // the items' true region is the space *below* it. Measure that overlay and
  // center the list within the remaining area, so the active item sits dead-
  // center of the visible region rather than the whole panel. Portrait stacks
  // the brand beside the list, so its full-height center is already correct.
  const brandBoxRef = useRef<HTMLDivElement>(null);
  const [brandH, setBrandH] = useState(0);
  useEffect(() => {
    if (!isLandscape) {
      setBrandH(0);
      return;
    }
    const el = brandBoxRef.current;
    if (!el) return;
    const measure = () => setBrandH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isLandscape, viewport.width, viewport.height]);

  // The region is the space below the brand box, down to the bottom of the
  // rail (Resumé/Contact sit in the brand block now, not in a bar at the
  // bottom); the list centers in it and dissolves symmetrically.
  const regionTop = isLandscape ? brandH : 0;
  const regionBottom = 0;
  const regionHeight = Math.max(
    baseRow * 2,
    viewport.height - regionTop - regionBottom,
  );
  const centerY = regionTop + regionHeight / 2;
  // Space rows so the fade-out radius (FADE_ZERO steps) lands at the region
  // edges. Portrait keeps the tight text-based spacing.
  const rowHeight = isLandscape
    ? Math.max(baseRow, Math.round(regionHeight / 2 / FADE_ZERO))
    : baseRow;
  // Active item (p=0) sits at the region center in landscape, panel center in
  // portrait.
  const listTop = isLandscape ? `${centerY}px` : "50%";
  const listPadLeft = isLandscape ? railPad : 8;
  // Prev/next chevrons dock at the list's right edge, centred on the active
  // row. Rows reserve `chevGutter` on that side so a wrapped title can never
  // run underneath them — in portrait the list column is only half the panel,
  // so there isn't room to let the two overlap.
  const chevSize = isLarge ? 34 : 30;
  const chevInset = isLandscape ? (isLarge ? 14 : 10) + rail.chevInset : 6;
  const chevGutter = chevSize + chevInset + 8;

  const n = items.length;
  // Repeat the list enough that the wrap seam sits past the fade-out radius,
  // so items dissolve before they'd ever jump from one end to the other.
  // A filter can in principle leave nothing to list; the strip is then
  // empty rather than a division by zero.
  // A short list is not looped: with three projects a visitor can see the
  // same title twice at once, which reads as a fault rather than as an
  // endless list. It then runs from the first item centred to the last
  // item centred, with nothing beyond either. The engine is told the same
  // thing (see Gallery), so the two stay locked.
  const looping = shouldLoop(n);
  const reps = n === 0 ? 0 : looping ? Math.max(1, Math.ceil((2 * FADE_ZERO + 1) / n)) : 1;
  const total = reps * n;
  const nodes = useMemo(
    () => Array.from({ length: total }, (_, k) => ({ key: k, item: k % n })),
    [total, n],
  );

  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Every render rewrites each row's inline transform with the constant-pitch
  // placement below, which clobbers the measured positions the frame loop
  // wrote. Opening a project re-renders this component, so without forcing a
  // reposition the list was left on that fallback spacing — visibly wrong
  // around any title that wraps. Set after every commit; cleared by the loop.
  const needsPlacement = useRef(true);
  const titleRefs = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    needsPlacement.current = true;
  });

  // Drive placement/opacity from the shared scroll engine every frame — the
  // same source the WebGL gallery reads, so menu and gallery stay locked,
  // snap together, and the active item settles dead-center. Always vertical,
  // regardless of orientation.
  //
  // Titles may wrap to multiple lines in either orientation, so rows have
  // *different* heights: we measure each unique item's rendered height and
  // stack the strip by those cumulative heights (with infinite wrap), instead
  // of a constant pitch. Landscape keeps its airy spread by enforcing the
  // orientation row pitch as a minimum advance; portrait stays text-tight.
  useEffect(() => {
    let raf = 0;
    const N = n;
    if (N === 0) return;
    const heights = new Array(N).fill(baseRow); // measured row heights (px)
    const advance = new Array(N).fill(baseRow); // height + the shared gap
    const prefix = new Array(N + 1).fill(0); // prefix sums of `advance`
    const mod = (a: number, b: number) => ((a % b) + b) % b;

    // Heights are pushed in by the observer rather than read every frame. Two
    // reasons: N layout reads a frame is the most expensive thing this loop
    // did, and a re-read that's gated on "has anything moved" can go stale
    // exactly when it matters — a row rewrapping while the list sits still.
    let lastCurrent = NaN;
    let dirty = true;
    const indexOf = new Map<Element, number>();
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        const i = indexOf.get(e.target);
        if (i === undefined) continue;
        const h = e.contentRect.height || baseRow;
        if (h !== heights[i]) {
          heights[i] = h;
          dirty = true;
        }
      }
    });
    for (let i = 0; i < N; i++) {
      const el = rowRefs.current[i];
      if (!el) continue;
      indexOf.set(el, i);
      heights[i] = el.offsetHeight || baseRow; // seed before the first frame
      ro.observe(el);
    }

    /**
     * One gap between every pair of rows, whatever their line count. The old
     * rule took `max(pitch, height + gap)`, so a single-line row was spaced by
     * the pitch and a wrapped one by its own height — visibly different gaps
     * either side of any title that wrapped. Deriving the gap from the
     * shortest row keeps landscape's airy rhythm for single-line rows while a
     * wrapped row simply takes the extra height it needs.
     */
    const relayout = () => {
      const shortest = Math.min(...heights);
      const gap = isLandscape
        ? Math.max(ROW_GAP, rowHeight - shortest)
        : ROW_GAP;
      let H = 0;
      for (let i = 0; i < N; i++) advance[i] = heights[i] + gap;
      for (let i = 0; i < N; i++) {
        prefix[i] = H;
        H += advance[i];
      }
      prefix[N] = H;
      return H;
    };
    let total_H = relayout();

    const tick = () => {
      const spacing = engine.spacing || 1;
      const progress = engine.current / spacing;
      if (engine.current === lastCurrent && !dirty && !needsPlacement.current) {
        raf = requestAnimationFrame(tick);
        return;
      }
      needsPlacement.current = false;
      lastCurrent = engine.current;
      if (dirty) {
        total_H = relayout();
        dirty = false;
      }
      const H = total_H;
      const ET = reps * H; // wrap period in px (matches the node strip length)
      const wrap = looping;

      // Pixel scroll position that should sit at the viewport center. At an
      // integer progress the active item is centered; between two items it
      // interpolates by their half-heights so the motion stays smooth.
      const iI = Math.floor(progress);
      const frac = progress - iI;
      const hI = advance[mod(iI, N)];
      const hI1 = advance[mod(iI + 1, N)];
      const cumCenterI = Math.floor(iI / N) * H + prefix[mod(iI, N)] + hI / 2;
      const raw = cumCenterI + frac * (hI / 2 + hI1 / 2);
      const S = wrap ? mod(raw, ET) : raw;

      for (let k = 0; k < total; k++) {
        const el = rowRefs.current[k];
        if (!el) continue;
        // Linear center of this node, then nearest wrapped copy around S.
        const Lk = Math.floor(k / N) * H + prefix[k % N] + advance[k % N] / 2;
        const pPx = wrap ? mod(Lk - S + ET / 2, ET) - ET / 2 : Lk - S;
        // Fade/underline stay keyed to item-step distance (consistent count
        // of visible items), independent of the variable pixel spacing.
        const stepP = place(k, progress, total, wrap);
        el.style.transform = `translateY(calc(-50% + ${pPx}px))`;
        // Landscape dissolves rows toward the panel edges, so the ones the
        // mask has taken to nothing must stop answering clicks — and only
        // those. The mask runs out at the edges of the region, so the line
        // is there, measured in the same pixels the row was just placed in.
        //
        // This used to be a cut at 0.7 of the fade radius in *item steps*,
        // which disagrees with a mask in pixels the moment a title wraps and
        // a row takes more than its step: rows still showing at a third of
        // full strength were dead to the pointer, and asymmetrically, since
        // the wrapped titles were all on one side of the centre.
        //
        // Portrait masks nothing and lets the column's own overflow crop the
        // rest, which already takes those rows out of hit testing; gating
        // there would leave live-looking rows dead.
        el.style.pointerEvents =
          isLandscape && Math.abs(pPx) >= regionHeight / 2 ? "none" : "auto";
        const title = titleRefs.current[k];
        if (title) title.dataset.on = String(Math.abs(stepP) < 0.5);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // `regionHeight` is in here for the hit-testing line above: it can change
    // (the brand box growing or shrinking) while `rowHeight` sits still on
    // its `baseRow` floor, and a stale line would cut in the wrong place.
  }, [
    engine,
    total,
    rowHeight,
    regionHeight,
    isLandscape,
    n,
    reps,
    looping,
    baseRow,
    ROW_GAP,
  ]);

  // Initial inline placement so the first paint is already positioned.
  const progress0 = engine.current / (engine.spacing || 1);

  // Fluid sizes (clamp) scale continuously with the viewport so the brand
  // block stays proportioned instead of jumping at one breakpoint.
  const logoWidth = isLandscape
    ? isMedium
      ? "clamp(78px, 6.9vw, 122px)"
      : "clamp(60px, 5.5vw, 94px)"
    : isMedium
      ? "clamp(86px, 12.4vw, 124px)"
      : "clamp(66px, 13.3vw, 103px)";
  const nameSize = isLandscape
    ? isXL
      ? "clamp(30px, 2.6vw, 44px)"
      : isLarge
        ? "clamp(24px, 2.4vw, 34px)"
        : isMedium
          ? "clamp(20px, 2.1vw, 26px)"
          : "clamp(17px, 1.8vw, 22px)"
    : isMedium
      ? "clamp(21px, 3.9vw, 29px)"
      : "clamp(19px, 4.2vw, 25px)";
  // How much room a phone held upright has to spend on the brand block, 0 to
  // 1. The column is half a narrow window, which is why these pills were held
  // at the list's own type size — but the longest label needs less of that
  // half than it was given, and 12px pills under a logo three times their
  // height read as fine print. Nothing changes on the narrowest phone; a large
  // one gets pills half again as big. Zero in landscape and on anything
  // wider, which keep the ramps they had.
  const phoneRoom =
    !isLandscape && !isMedium
      ? Math.max(0, Math.min(1, (viewport.width - 340) / 90))
      : 0;
  // The two portfolio pills carry the portfolio choice, so they take the same
  // wide-display bump as the list type and the brand block keeps its
  // proportions as the rail grows.
  const workPillSize =
    !isLandscape && !isMedium
      ? Math.round(15 + 5 * phoneRoom)
      : (isXL ? 18 : isLarge ? 15 : isMedium ? 13 : 12) + rail.fontBump;
  // Resumé and Contact are secondary and stay at the size they always were —
  // the old text-xs → text-sm → text-base ramp with py-1 / px-3 padding, which
  // the derived padding would have grown along with the type. They ride the
  // phone ramp too, or the row below the portfolios would read as the smaller
  // of two sizes rather than as the quiet one.
  const linkPillSize = isXL
    ? 16
    : isLarge
      ? 14
      : 12 + Math.round(4 * phoneRoom);
  const linkPillPad: [number, number] = [
    4 + Math.round(2 * phoneRoom),
    (isXL ? 14 : 12) + Math.round(3 * phoneRoom),
  ];

  const filterCount = selectedTags.length;
  // One control where there were three. The button that turns the strip into
  // the grid stands exactly where the Experiential and Branding pills used
  // to, at their size, and it carries the count rather than having a label
  // beside it: how much work is on screen is what anyone who has just
  // touched a tag wants to know, and a number sitting next to a button is
  // read as part of it anyway. A badge of how many *tags* were on went with
  // the split — it counted the wrong thing, since two tags and six can leave
  // the same grid.
  //
  // It lights up on what is *applied*, not on whether the panel is open:
  // once the panel is open this whole block has slid away, and the count is
  // the only thing that still has to be readable from the gallery.
  //
  // No hover effect, unlike every other control in the rail: the psychedelic
  // warp and the morph into the grid are both started by the same gesture,
  // and the warp paints straight over the animation it triggered.
  // On a phone held upright it takes the quiet links' size instead of the
  // portfolio pills' old one. That size was set when this stood where two
  // pills carrying the portfolio choice stood; it is the only control in
  // the brand block now, and a third larger than the row beneath it, it
  // read as a heading rather than as one of the rail's buttons. There is
  // room for it: the label shortens to "15/27" at that width anyway, and
  // smaller type is also what lets the grid icon stay.
  const filterBtnSize =
    !isLandscape && !isMedium ? linkPillSize : workPillSize;
  // What the eye is counting: the whole portfolio, or the part of it on
  // screen against the whole. "works" rather than "projects" because the
  // word has to earn its place on a phone, and the eye already says that
  // this is what you are looking at.
  //
  // A phone held upright gets "15/27" where there is room for "15 of 27".
  // The long form plus a circular reset will not share a line at that width
  // however much else is dropped, so the reset falls under the button and
  // the rail grows a row; the slash buys back exactly the width that costs.
  // Only the filtered form shortens — "27 works" already fits, and the word
  // is what tells you the bare number is a count of work rather than of
  // tags. Spoken aloud it stays long either way: a slash is a saving in
  // pixels, and a screen reader is not short of those.
  const compactCount = !isLandscape && !isMedium;
  const filterStatus =
    filterCount > 0
      ? compactCount
        ? `${items.length}/${totalCount}`
        : `${items.length} of ${totalCount}`
      : `${totalCount} works`;
  const filterSpoken =
    filterCount > 0 ? `${items.length} of ${totalCount}` : `${totalCount} works`;

  // The room the brand block has, computed from the window rather than
  // measured off the block itself: in portrait the block is shrink-to-fit, so
  // its own width is settled by this button, and asking it how much room
  // there is would be asking the answer to size the question.
  const brandRoom = isLandscape
    ? railWidth(viewport.width, true) - railPad - (isLarge ? 28 : 20)
    : viewport.width / 2 - (viewport.width < 450 ? 18 : 8) - 8;

  // The grid icon is the first thing to go when the label will not fit — it
  // says the same thing the words do. Hidden out of flow rather than
  // unmounted, so the width this is judged by is the same either way and the
  // answer cannot flip-flop with its own result (the same trick the landing
  // gate's row label uses).
  const filterBtnRef = useRef<HTMLButtonElement>(null);
  const resetBtnRef = useRef<HTMLButtonElement>(null);
  const [iconFits, setIconFits] = useState(true);
  // The reset button is a circle the height of the button beside it. Stretch
  // alone cannot do that — `aspect-square` derives one axis from the other
  // only while the other is auto, and a stretched item's height is not — so
  // the height is measured and both axes are set from it. Seeded with what
  // the type will come to, so the first paint is already round: a line box
  // plus the padding and the border.
  const [btnH, setBtnH] = useState(
    () =>
      Math.round(filterBtnSize * 1.5) + 2 * Math.round(filterBtnSize * 0.42) + 2,
  );
  useLayoutEffect(() => {
    const measure = () => {
      const el = filterBtnRef.current;
      if (!el) return;
      const cs = getComputedStyle(el);
      const gap = parseFloat(cs.columnGap) || 0;
      let used =
        parseFloat(cs.paddingLeft) +
        parseFloat(cs.paddingRight) +
        2 * parseFloat(cs.borderLeftWidth) -
        gap;
      // Measured with the label held on one line, then put back. Without
      // that this is circular: once the status has wrapped, its box is
      // narrower, the sum fits, and the icon is kept — which is exactly the
      // state the wrap was the symptom of. `getBoundingClientRect`, not
      // `offsetWidth`, because the icon is an <svg> and SVG elements are not
      // HTMLElements: they have no offsetWidth, and the sum came out NaN.
      const kids = Array.from(el.children) as (HTMLElement | SVGElement)[];
      const was = kids.map((k) => k.style.whiteSpace);
      for (const k of kids) k.style.whiteSpace = "nowrap";
      for (const k of kids) used += k.getBoundingClientRect().width + gap;
      kids.forEach((k, i) => (k.style.whiteSpace = was[i]));
      // The reset button sits on the same line when there is anything to
      // reset, so it is part of the room this has to fit in. Its width comes
      // from the button's *height*, not from the label, so taking it off
      // here doesn't make the measurement circular.
      const reset = resetBtnRef.current;
      const room =
        brandRoom - (reset ? reset.getBoundingClientRect().width + gap : 0);
      setIconFits(used <= room);
      setBtnH(Math.round(el.getBoundingClientRect().height));
    };
    measure();
    // And again once the display face has actually loaded. `font-display:
    // swap` means the first measurement is of Helvetica, which sets this
    // label a good deal narrower — so the icon was kept at widths where the
    // real face then had to wrap around it.
    let alive = true;
    void document.fonts?.ready.then(() => {
      if (alive) measure();
    });
    return () => {
      alive = false;
    };
  }, [brandRoom, filterStatus, filterBtnSize, intro, isLandscape, filterCount]);

  // The Filters pill's own left padding, which is where its icon — or its
  // label, when the icon is dropped — begins. The logo and the wordmark are
  // indented by it so the brand block reads down one line rather than two:
  // a mark flush to the rail's edge with a pill's content stepped in under
  // it looked like the pill was wrong rather than the mark.
  const filterPadX = Math.round(filterBtnSize * 0.95);

  const filterButton = (
    <button
      ref={filterBtnRef}
      type="button"
      onClick={onOpenFilters}
      aria-label={
        filterCount > 0
          ? `Filters — showing ${filterSpoken} works`
          : `Filters — showing all ${filterSpoken}`
      }
      className={`inline-flex items-center rounded-full border font-medium transition-colors ${
        filterCount > 0
          ? "border-white bg-white text-black"
          : "border-white/30 text-white hover:border-white/70"
      }`}
      style={{
        fontSize: filterBtnSize,
        gap: Math.round(filterBtnSize * 0.45),
        padding: `${Math.round(filterBtnSize * 0.42)}px ${filterPadX}px`,
      }}
    >
      {/* Four cells in a cell's own proportion, not squares, so it reads as
          the grid it opens rather than as a generic apps menu. */}
      <svg
        width={Math.round(filterBtnSize * 1.05)}
        height={Math.round(filterBtnSize * 1.05)}
        viewBox="0 0 16 16"
        fill="currentColor"
        aria-hidden="true"
        className="shrink-0"
        style={
          iconFits
            ? undefined
            : { position: "absolute", left: 0, top: 0, visibility: "hidden" }
        }
      >
        <rect x="0.8" y="2" width="6.4" height="5" rx="1.2" />
        <rect x="8.8" y="2" width="6.4" height="5" rx="1.2" />
        <rect x="0.8" y="9" width="6.4" height="5" rx="1.2" />
        <rect x="8.8" y="9" width="6.4" height="5" rx="1.2" />
      </svg>
      <span className="whitespace-nowrap">Filters</span>
      {/* A rule rather than a pipe glyph: the display face sets one tall and
          thin enough to read as punctuation, which is not what this is. */}
      <span
        aria-hidden
        className="shrink-0"
        style={{
          width: 1,
          height: "1.15em",
          background: "currentColor",
          opacity: 0.4,
        }}
      />
      {/* The eye carries "showing", so the count can be a bare number. */}
      <svg
        width={Math.round(filterBtnSize * 1.15)}
        height={Math.round(filterBtnSize * 1.15)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="-mr-0.5 shrink-0"
      >
        <path d="M1.8 12S5.2 5.8 12 5.8 22.2 12 22.2 12 18.8 18.2 12 18.2 1.8 12 1.8 12Z" />
        <circle cx="12" cy="12" r="2.9" />
      </svg>
      <span className="whitespace-nowrap">{filterStatus}</span>
    </button>
  );

  // Clear every tag, without opening the panel to do it. Shown only while
  // there is something to clear: a control whose only state is "does
  // nothing" is noise, and the row it sits in is three words wide.
  const resetButton = (
    <button
      ref={resetBtnRef}
      type="button"
      onClick={onResetTags}
      aria-label="Clear all filters"
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-white/30 text-white transition-colors hover:border-white hover:bg-white hover:text-black"
      style={{ width: btnH, height: btnH }}
    >
      <svg
        width={Math.round(filterBtnSize * 0.95)}
        height={Math.round(filterBtnSize * 0.95)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
      >
        <line x1="6" y1="6" x2="18" y2="18" />
        <line x1="18" y1="6" x2="6" y2="18" />
      </svg>
    </button>
  );

  const introAnim = (delay: number): React.CSSProperties => ({
    opacity: intro ? 1 : 0,
    transform: intro ? "none" : "translateY(10px)",
    transition: `opacity 0.38s ease ${delay}ms, transform 0.38s ease ${delay}ms`,
  });

  // Reel / Resumé / Contact, inside the brand block under the portfolio
  // pills (below a divider) in both orientations. The reel leads. It used to
  // be ruled off from the two panels with a typed divider; three pills of the
  // same weight read as one row without it, and the rule only added a mark
  // that wrapped on its own.
  const links = (
    <div className="flex flex-wrap items-center gap-2">
      <Pill
        onClick={onOpenReel}
        onHoverChange={onInfoHover}
        size={linkPillSize}
        pad={linkPillPad}
      >
        Reel
      </Pill>
      <Pill
        onClick={() => onOpenInfo("resume")}
        onHoverChange={onInfoHover}
        size={linkPillSize}
        pad={linkPillPad}
      >
        Resume
      </Pill>
      <Pill
        onClick={() => onOpenInfo("contact")}
        onHoverChange={onInfoHover}
        size={linkPillSize}
        pad={linkPillPad}
      >
        Contact
      </Pill>
    </div>
  );

  // Content is always left-aligned. The portrait column (flex justify-center)
  // centers this whole block horizontally when it's narrower than the column;
  // nothing inside is ever center-aligned. Landscape docks it at top-left.
  const brand = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5" style={{ paddingLeft: filterPadX }}>
        <div style={introAnim(0)}>
          <LogoButton
            width={logoWidth}
            hoverFx={hoverFx}
            onHome={onHome}
            onHold={onLogoHold}
          />
        </div>
        <div className="leading-tight tracking-tighter" style={introAnim(160)}>
          <NameWheel className="font-medium" style={{ fontSize: nameSize }} />
        </div>
      </div>

      <div className="flex flex-col gap-2" style={introAnim(300)}>
        {/* Where Experiential and Branding used to sit. */}
        {/* Wraps rather than overflows: the brand column is half a phone,
            and "Filters | 16 of 28" with a circle after it does not fit on
            one line there however much is dropped from it. Everywhere with
            room the two sit side by side. */}
        <div className="flex flex-wrap items-center gap-2">
          {filterButton}
          {filterCount > 0 && resetButton}
        </div>
        <div className="mt-1 h-px w-full bg-white/15" />
        {links}
      </div>
    </div>
  );

  const listStrip = nodes.map((node) => {
    const p = place(node.key, progress0, total, looping);
    return (
      <button
        key={node.key}
        ref={(el) => void (rowRefs.current[node.key] = el)}
        type="button"
        onClick={() => onSelectItem(node.item)}
        className="absolute flex items-baseline gap-1.5 whitespace-normal text-left font-medium"
        style={{
          top: listTop,
          // Rows span the column width and wrap within it (portrait); text stays
          // left-aligned, so titles fill the column instead of being padded.
          left: isLandscape ? listPadLeft : 12,
          right: chevGutter,
          fontSize,
          transform: `translateY(calc(-50% + ${p * rowHeight}px))`,
          willChange: "transform",
        }}
      >
        <span
          className="font-index shrink-0 tabular-nums text-white/50"
          // Wide enough for two digits at this size and no wider. It was
          // 1.4em, which left most of a figure's width of air after the
          // number before the title's own padding even started.
          style={{ width: fontSize * 0.95, fontSize: fontSize * 0.62 }}
        >
          {String(node.item + 1).padStart(2, "0")}
        </span>
        {/* The canvas carries no titles, so the centred item is marked in the
            active-pill style. Padding is on every title, not just the lit one,
            so the highlight toggling never shifts text sideways mid-scroll. */}
        <span
          ref={(el) => void (titleRefs.current[node.key] = el)}
          data-on={Math.abs(p) < 0.5}
          className="min-w-0 break-words rounded-[5px] px-2 transition-colors duration-150 data-[on=true]:bg-white data-[on=true]:text-black"
        >
          {items[node.item].title}
        </span>
      </button>
    );
  });

  const listFade: React.CSSProperties = {
    opacity: intro ? 1 : 0,
    transition: intro ? "opacity 0.15s ease" : "opacity 0.38s ease 300ms",
  };
  // Landscape: top and bottom fades share this height so the list dissolves
  // symmetrically about its center (the brand box covers everything above the
  // top fade).
  //
  // The ramp holds high for most of its length and only collapses over the
  // last fifth. A straight ramp through alpha 0.2 at its midpoint — what this
  // was — left the fourth row out from the active one at 0.16 and the fifth
  // at 0.08: invisible, on a light page as much as a dark one. These stops
  // put them near 0.70 and 0.52 while keeping both the gradation and the fade
  // to nothing at the window edge, where there is no brand box to hide a row
  // clipped mid-letter.
  const FADE_SPAN = 0.38; // share of the region each end's dissolve covers
  const FADE_IN = 0.45; // fraction along the ramp, and the alpha there
  const FADE_IN_A = 0.8;
  const FADE_OUT = 0.8;
  const FADE_OUT_A = 0.5;
  const fadeH = Math.round(regionHeight * FADE_SPAN);

  // Landscape dissolves the list at its top and bottom through a mask on the
  // list layer itself, not white gradients laid over it. Overlays only hid
  // rows while everything above them was opaque: the Resumé/Contact bar fades
  // in with opacity on the intro and on every portfolio switch, and for those
  // frames the unmasked rows beneath it showed through at full strength. A
  // mask travels with the list, so no sibling's animation can undo it. It
  // also clips to nothing under the brand box. The stops are the FADE_*
  // constants above.
  //
  // Portrait gets no mask at all. Its panel is two fifths of the window, so a
  // ramp that read as an airy dissolve down the full-height rail was instead
  // greying out most of the list — only three titles either side of the
  // active one survived it. Every row inside the panel now reads at full
  // strength and the column's own overflow crops the rest.
  const T = regionTop;
  const B = regionBottom;
  const listMask = isLandscape
    ? `linear-gradient(to bottom, transparent ${T}px, rgba(0,0,0,${FADE_OUT_A}) ${T + fadeH * (1 - FADE_OUT)}px, rgba(0,0,0,${FADE_IN_A}) ${T + fadeH * (1 - FADE_IN)}px, #000 ${T + fadeH}px, #000 calc(100% - ${B + fadeH}px), rgba(0,0,0,${FADE_IN_A}) calc(100% - ${B + fadeH * (1 - FADE_IN)}px), rgba(0,0,0,${FADE_OUT_A}) calc(100% - ${B + fadeH * (1 - FADE_OUT)}px), transparent calc(100% - ${B}px))`
    : undefined;
  const listLayer: React.CSSProperties = {
    ...listFade,
    WebkitMaskImage: listMask,
    maskImage: listMask,
  };

  // Fades in and out with the list it drives; explicitly un-clickable while
  // faded, since opacity alone would leave invisible hit targets during a
  // portfolio switch.
  const stepper = (
    <div
      className="absolute z-20 flex flex-col"
      style={{
        right: chevInset,
        top: isLandscape ? centerY : "50%",
        transform: "translateY(-50%)",
        gap: Math.round(chevSize * 0.3),
        ...listFade,
        pointerEvents: !intro ? "none" : "auto",
      }}
    >
      <StepButton dir={-1} size={chevSize} onClick={() => onStepItem(-1)} />
      <StepButton dir={1} size={chevSize} onClick={() => onStepItem(1)} />
    </div>
  );

  // The two panels trade places in the same rectangle: the brand block and
  // list leave the way the spec asks (left in landscape, down in portrait)
  // and the tags arrive from the opposite edge, so the pair reads as one
  // slide rather than as two things crossing. Both stay mounted — the rail
  // is measured off the brand box, and unmounting it would collapse that
  // measurement every time the filters open.
  const slideOut = isLandscape ? "translateX(-100%)" : "translateY(100%)";
  const slideIn = isLandscape ? "translateX(100%)" : "translateY(-100%)";
  const slideTween = `transform ${FILTER_SLIDE_MS}ms ${FILTER_SLIDE_EASE}`;

  return (
    <aside
      data-menu
      className="relative h-full w-full overflow-hidden bg-black text-white"
    >
      <div
        className="absolute inset-0"
        style={{
          transform: filtersOpen ? slideOut : "none",
          transition: slideTween,
          pointerEvents: filtersOpen ? "none" : "auto",
        }}
        aria-hidden={filtersOpen}
      >
        {isLandscape ? (
          // Single column: list fills the whole panel. The brand floats over the
          // top on an opaque box (masking the top), and the list runs to
          // the bottom edge, dissolving there.
          <div className="relative h-full w-full overflow-hidden">
            <div className="absolute inset-0" style={listLayer}>
              {listStrip}
            </div>
            {stepper}
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10">
              {/* paddingLeft matches the list's, so the brand block and the
                titles below it share one left edge at every width. */}
              <div
                ref={brandBoxRef}
                className="pointer-events-auto bg-black p-5 min-[992px]:p-7"
                style={{ paddingLeft: railPad }}
              >
                {brand}
              </div>
            </div>
          </div>
        ) : (
          // Two equal columns: brand/links and the menu list. Each column centers
          // its content block horizontally (flex), content stays left-aligned.
          // The list column's width is what makes long titles wrap.
          <div className="flex h-full w-full">
            <div
              className="flex w-1/2 shrink-0 items-center justify-center px-2"
              style={{ paddingLeft: viewport.width < 450 ? 18 : undefined }}
            >
              {brand}
            </div>
            <div className="relative h-full w-1/2 overflow-hidden">
              <div className="absolute inset-0" style={listLayer}>
                {listStrip}
              </div>
              {stepper}
            </div>
          </div>
        )}
      </div>

      <div
        className="absolute inset-0"
        style={{
          transform: filtersOpen ? "none" : slideIn,
          transition: slideTween,
          pointerEvents: filtersOpen ? "auto" : "none",
        }}
        aria-hidden={!filtersOpen}
      >
        <FilterPanel
          tags={filterTags}
          selected={selectedTags}
          onToggle={onToggleTag}
          onReset={onResetTags}
          onClose={onCloseFilters}
          // Landscape has a full-height rail and can carry the portfolio
          // pills' size; portrait has two fifths of a phone and a dozen-odd
          // labels to fit in it, so the tags take the quiet row's size
          // instead. At the portfolio pills' size they ran off the bottom,
          // taking Reset and the close X with them. Exactly the quiet row's
          // size, not a notch above it: these are a list to scan, not a row
          // of controls to aim at, and the padding is derived from the type
          // so every pill narrows with it — which is what gets a dozen of
          // them onto a phone without scrolling.
          pillSize={isLandscape ? workPillSize : linkPillSize}
          padLeft={isLandscape ? railPad : viewport.width < 450 ? 18 : 20}
          closeSize={chevSize}
        />
      </div>
    </aside>
  );
}
