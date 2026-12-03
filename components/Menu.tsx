"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PortfolioItem } from "@/lib/portfolios";
import { shouldLoop, type ScrollEngine } from "@/lib/ScrollEngine";
import type { ViewportState } from "@/lib/useViewport";
import FilterPanel from "./FilterPanel";
import { railMetrics, railWidth } from "@/lib/rail";

interface MenuProps {
  /** What the tags let through — the list, and what the count counts. */
  items: PortfolioItem[];
  isLandscape: boolean;
  viewport: ViewportState;
  /** The work's own region: the window less the docked navbar. */
  height: number;
  engine: ScrollEngine;
  onSelectItem: (index: number) => void;
  // Prev/next chevrons: ±1 teaser, no wheel or drag involved.
  onStepItem: (delta: number) => void;
  // --- the filter panel, which slides in over this one -------------------
  /** True while the rail shows the tags instead of the project list. */
  filtersOpen: boolean;
  /** Every tag the portfolio in front of the visitor carries, in order. */
  filterTags: string[];
  selectedTags: string[];
  onCloseFilters: () => void;
  onToggleTag: (tag: string) => void;
  onResetTags: () => void;
}

// How long the rail takes to trade the project list for the tag row. Matched
// to the gallery's own morph into the grid (see GRID_EASE in Gallery), so the
// two read as one movement.
const FILTER_SLIDE_MS = 860;
const FILTER_SLIDE_EASE = "cubic-bezier(0.7, 0, 0.2, 1)";

/**
 * How much larger the centred title is than the rest.
 *
 * Real type, not a `scale()`. Scaling is the stable choice — a transform
 * doesn't touch layout, so a row's measured height would be a constant and
 * the stacking below could trust one measurement per title for ever — but it
 * scales the *line breaks* with it, so either the resting rows wrap in a
 * column a third narrower than the one they are in, or the grown one runs
 * out of the rail. Setting the size instead lets each row wrap in the column
 * it actually occupies, at whatever size it is, which is the only way the
 * list reads as typography rather than as artwork being zoomed.
 *
 * What that costs is a measurement that moves, and it is paid for below: the
 * sizes are a pure function of the scroll — nothing about them depends on a
 * height — so the observer simply follows, one frame behind, by a fraction
 * of a pixel per frame.
 */
const FOCUS_SCALE = 1.4;

/**
 * The tag pills, against the rail's own list type.
 *
 * They used to be set at exactly it, on the reasoning that a tag is a list
 * to scan and should read like one. In landscape that makes them the size
 * of the project titles — and on a wide display, where the list type rides
 * the rail's ramp, larger again. A tag is a label on a filter, not a
 * sibling of the work's own names, and at parity a dozen of them filled the
 * rail and read as the loudest thing on the page. Three quarters of it is
 * still plainly legible and plainly subordinate.
 *
 * The floor is what a label stays readable at: the ramp is a share, and a
 * share of a small rail is smaller still.
 */
const TAG_SCALE = 0.75;
const TAG_MIN = 13;

/**
 * The weight of the focus at `a` item-steps from the centre, and its own
 * integral — the two have to be the same function, because the first is how
 * much a row grows and the second is how far the rows beyond it move to make
 * room while the measurement catches up. Both are flat at the ends (nothing
 * happens a step away) *and* flat at the centre, so the active title holds
 * its size while it is the active title and does all its growing on the way
 * in and out.
 */
const focusW = (a: number) => (a >= 1 ? 0 : (1 - a * a) ** 2);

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
      className="flex items-center justify-center rounded-full border border-black/20 bg-white/70 text-black transition-colors hover:border-black hover:bg-black hover:text-white"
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

/**
 * The project list: every title in the portfolio, scrolling in lockstep with
 * the teasers beside it, with the active one enlarged at the centre.
 *
 * It used to be a rail with a brand block floating over the top of it — the
 * monogram, the wordmark, a Filters button and Reel / Resume / Contact —
 * and the list running in what was left underneath. All of that is in the
 * site's one navbar now, so the column holds nothing but the work and the
 * list runs the full height of it.
 *
 * The active title is marked by being *bigger*, not by being inverted. The
 * highlight it replaces was a white pill behind black type, which on a white
 * column would be invisible and on any column answers the wrong question:
 * it says "this one is selected", when nothing here is selected — the list
 * is a position, and the thing that moves is which title you are at. Size
 * says that, and it says it continuously, so a title grows into the centre
 * and shrinks out of it as the teasers beside it do the same.
 */
export default function Menu({
  items,
  isLandscape,
  viewport,
  height,
  engine,
  onSelectItem,
  onStepItem,
  filtersOpen,
  filterTags,
  selectedTags,
  onCloseFilters,
  onToggleTag,
  onResetTags,
}: MenuProps) {
  const isXL = viewport.width >= 1200;
  const isLarge = viewport.width >= 992;
  const isMedium = viewport.width >= 768;
  // Wide displays: the rail is wider than a flat quarter and spends the extra
  // on a left inset, so everything anchored to its left edge moves in by the
  // same amount and the content column keeps its width. See lib/rail.
  const rail = railMetrics(viewport.width, isLandscape);
  const railPad = (isLarge ? 28 : 20) + rail.inset;
  // The size the *centred* title is set at. Everything else here is that
  // divided by FOCUS_SCALE, so the list has one type size and one scale.
  const focusSize =
    (isXL ? 27 : isLarge ? 23 : isMedium ? 20 : 17) + rail.fontBump;
  const fontSize = focusSize / FOCUS_SCALE;
  const baseRow = Math.round(focusSize * 1.5);
  // Vertical breathing space added to each row's measured (possibly wrapped)
  // height, so multi-line items still separate cleanly.
  const ROW_GAP = Math.round(fontSize * 0.75);

  // The list has the whole column now: no brand box over the top of it, so
  // the region is the panel and the active row sits at its centre.
  const regionHeight = Math.max(baseRow * 2, height);
  const centerY = regionHeight / 2;
  // Space rows so the fade-out radius (FADE_ZERO steps) lands at the region
  // edges. Portrait keeps the tight text-based spacing.
  const rowHeight = isLandscape
    ? Math.max(baseRow, Math.round(regionHeight / 2 / FADE_ZERO))
    : baseRow;
  const listPadLeft = isLandscape ? railPad : 20;
  // Prev/next chevrons dock at the list's right edge, centred on the active
  // row. The text column stops short of them, so a wrapped title can never
  // run underneath — and it stops short by its own scaled width, not its
  // resting one, or the title that matters would be the one that overlapped.
  const chevSize = isLarge ? 34 : 30;
  const chevInset = isLandscape ? (isLarge ? 14 : 10) + rail.chevInset : 8;
  const chevGutter = chevSize + chevInset + 8;
  const colWidth = Math.max(
    80,
    (isLandscape ? railWidth(viewport.width, true) : viewport.width) -
      listPadLeft -
      chevGutter,
  );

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
  const reps =
    n === 0 ? 0 : looping ? Math.max(1, Math.ceil((2 * FADE_ZERO + 1) / n)) : 1;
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
  useEffect(() => {
    needsPlacement.current = true;
  });

  // Drive placement/size from the shared scroll engine every frame — the same
  // source the WebGL gallery reads, so list and gallery stay locked, snap
  // together, and the active item settles dead-centre. Always vertical,
  // regardless of orientation.
  //
  // Titles may wrap to multiple lines, so rows have *different* heights: we
  // measure each unique item's rendered height and stack the strip by those
  // cumulative heights (with infinite wrap), instead of a constant pitch.
  // Landscape keeps its airy spread by enforcing the orientation row pitch as
  // a minimum advance; portrait stays text-tight.
  useEffect(() => {
    let raf = 0;
    const N = n;
    if (N === 0) return;
    // Per *node*, not per item. A looped strip renders several copies of each
    // title, and they are no longer interchangeable: the copy at the centre
    // is set larger than its siblings and takes more room than they do, so
    // one height per title would misplace every copy but the lit one.
    const heights = new Array(total).fill(baseRow); // measured heights (px)
    const advance = new Array(total).fill(baseRow); // height + the shared gap
    const prefix = new Array(total + 1).fill(0); // prefix sums of `advance`
    const sized = new Array(total).fill(0); // last size written, to skip work
    const mod = (a: number, b: number) => ((a % b) + b) % b;

    // Heights are pushed in by the observer rather than read every frame. Two
    // reasons: N layout reads a frame is the most expensive thing this loop
    // did, and a re-read that's gated on "has anything moved" can go stale
    // exactly when it matters — a row rewrapping while the list sits still.
    let lastCurrent = NaN;
    let dirty = true;
    // Which row the gallery is showing. Marked on the element rather than
    // derived from the type size: the size says it to anyone looking, and
    // this says it to a screen reader and to a browser-driven test, neither
    // of which can read "this one is bigger".
    let lastCur = -1;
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
    for (let k = 0; k < total; k++) {
      const el = rowRefs.current[k];
      if (!el) continue;
      indexOf.set(el, k);
      heights[k] = el.offsetHeight || baseRow; // seed before the first frame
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
      for (let k = 0; k < total; k++) advance[k] = heights[k] + gap;
      for (let k = 0; k < total; k++) {
        prefix[k] = H;
        H += advance[k];
      }
      prefix[total] = H;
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

      // Sizes first, placement second, and in that order every frame: a row's
      // size is a pure function of how far it is from the centre *in item
      // steps*, which the scroll alone decides, so nothing here can depend on
      // a height it is about to change. The observer picks the new heights up
      // and the next frame stacks by them.
      const wrap = looping;
      let cur = -1;
      let curA = Infinity;
      for (let k = 0; k < total; k++) {
        const el = rowRefs.current[k];
        if (!el) continue;
        const a = Math.abs(place(k, progress, total, wrap));
        if (a < curA) {
          curA = a;
          cur = k;
        }
        // Quantised, because the only cost here is invalidating layout and
        // a twentieth of a pixel of type is not a size anyone can see.
        const px =
          Math.round(fontSize * (1 + (FOCUS_SCALE - 1) * focusW(a)) * 20) / 20;
        if (px !== sized[k]) {
          sized[k] = px;
          el.style.fontSize = `${px}px`;
        }
      }
      if (cur !== lastCur) {
        const was = rowRefs.current[lastCur];
        if (was) was.removeAttribute("aria-current");
        const now = rowRefs.current[cur];
        if (now) now.setAttribute("aria-current", "true");
        lastCur = cur;
      }

      if (dirty) {
        total_H = relayout();
        dirty = false;
      }
      const ET = total_H; // wrap period in px — the whole node strip

      // Pixel scroll position that should sit at the viewport center. At an
      // integer progress the active item is centered; between two items it
      // interpolates by their half-heights so the motion stays smooth.
      const iI = Math.floor(progress);
      const frac = progress - iI;
      const nI = mod(iI, total);
      const nI1 = mod(iI + 1, total);
      const hI = advance[nI];
      const hI1 = advance[nI1];
      const cumCenterI = Math.floor(iI / total) * ET + prefix[nI] + hI / 2;
      const raw = cumCenterI + frac * (hI / 2 + hI1 / 2);
      const S = wrap ? mod(raw, ET) : raw;

      for (let k = 0; k < total; k++) {
        const el = rowRefs.current[k];
        if (!el) continue;
        // Linear center of this node, then nearest wrapped copy around S.
        const Lk = prefix[k] + advance[k] / 2;
        const pPx = wrap ? mod(Lk - S + ET / 2, ET) - ET / 2 : Lk - S;
        el.style.transform = `translateY(calc(-50% + ${pPx}px))`;
        // Landscape dissolves rows toward the panel edges, so the ones the
        // mask has taken to nothing must stop answering clicks — and only
        // those. The mask runs out at the edges of the region, so the line
        // is there, measured in the same pixels the row was just placed in.
        //
        // Portrait masks nothing and lets the column's own overflow crop the
        // rest, which already takes those rows out of hit testing; gating
        // there would leave live-looking rows dead.
        el.style.pointerEvents =
          isLandscape && Math.abs(pPx) >= regionHeight / 2 ? "none" : "auto";
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // `regionHeight` is in here for the hit-testing line above: it can change
    // while `rowHeight` sits still on its `baseRow` floor, and a stale line
    // would cut in the wrong place.
  }, [
    engine,
    total,
    rowHeight,
    regionHeight,
    isLandscape,
    n,
    looping,
    baseRow,
    fontSize,
    ROW_GAP,
  ]);

  // Initial inline placement so the first paint is already positioned.
  const progress0 = engine.current / (engine.spacing || 1);

  const listStrip = nodes.map((node) => {
    const p = place(node.key, progress0, total, looping);
    return (
      <button
        key={node.key}
        ref={(el) => void (rowRefs.current[node.key] = el)}
        type="button"
        onClick={() => onSelectItem(node.item)}
        className="absolute flex items-baseline gap-1.5 text-left font-medium"
        style={{
          top: `${centerY}px`,
          left: listPadLeft,
          width: colWidth,
          fontSize,
          transform: `translateY(calc(-50% + ${p * rowHeight}px))`,
          willChange: "transform",
        }}
      >
        {/* Both of these are stated in `em`, so the index tracks the title
            as the row grows instead of being a second size to keep in step.
            Wide enough for two digits and no wider: it was 1.4em, which left
            most of a figure's width of air after the number. */}
        <span
          className="font-index shrink-0 tabular-nums text-black/40"
          // The width is in the index's *own* em, so it is the 0.95 of the
          // title's size this wants divided by the 0.62 it is set at.
          style={{ width: "1.53em", fontSize: "0.62em" }}
        >
          {String(node.item + 1).padStart(2, "0")}
        </span>
        <span className="min-w-0 break-words">{items[node.item].title}</span>
      </button>
    );
  });

  // Landscape: top and bottom fades share this height so the list dissolves
  // symmetrically about its center.
  //
  // The ramp holds high for most of its length and only collapses over the
  // last fifth. A straight ramp through alpha 0.2 at its midpoint — what this
  // was — left the fourth row out from the active one at 0.16 and the fifth
  // at 0.08: invisible, on a light page as much as a dark one. These stops
  // put them near 0.70 and 0.52 while keeping both the gradation and the fade
  // to nothing at the window edge.
  const FADE_SPAN = 0.38; // share of the region each end's dissolve covers
  const FADE_IN = 0.45; // fraction along the ramp, and the alpha there
  const FADE_IN_A = 0.8;
  const FADE_OUT = 0.8;
  const FADE_OUT_A = 0.5;
  const fadeH = Math.round(regionHeight * FADE_SPAN);

  // Landscape dissolves the list at its top and bottom through a mask on the
  // list layer itself, not gradients laid over it. Overlays only hid rows
  // while everything above them was opaque, and anything above the list that
  // fades spends those frames letting the unmasked rows beneath it show
  // through at full strength. A mask travels with the list, so no sibling's
  // animation can undo it. Black and white here are alpha, not colour — see
  // the theme notes in CLAUDE.md.
  //
  // Portrait gets no mask at all. Its panel is two fifths of the window, so a
  // ramp that read as an airy dissolve down the full-height rail was instead
  // greying out most of the list — only three titles either side of the
  // active one survived it. Every row inside the panel now reads at full
  // strength and the column's own overflow crops the rest.
  const listMask = isLandscape
    ? `linear-gradient(to bottom, transparent 0px, rgba(0,0,0,${FADE_OUT_A}) ${fadeH * (1 - FADE_OUT)}px, rgba(0,0,0,${FADE_IN_A}) ${fadeH * (1 - FADE_IN)}px, #000 ${fadeH}px, #000 calc(100% - ${fadeH}px), rgba(0,0,0,${FADE_IN_A}) calc(100% - ${fadeH * (1 - FADE_IN)}px), rgba(0,0,0,${FADE_OUT_A}) calc(100% - ${fadeH * (1 - FADE_OUT)}px), transparent 100%)`
    : undefined;
  const listLayer: React.CSSProperties = {
    WebkitMaskImage: listMask,
    maskImage: listMask,
  };

  const stepper = (
    <div
      className="absolute z-20 flex flex-col"
      style={{
        right: chevInset,
        top: centerY,
        transform: "translateY(-50%)",
        gap: Math.round(chevSize * 0.3),
      }}
    >
      <StepButton dir={-1} size={chevSize} onClick={() => onStepItem(-1)} />
      <StepButton dir={1} size={chevSize} onClick={() => onStepItem(1)} />
    </div>
  );

  // The two panels trade places in the same rectangle: the list leaves the
  // way the spec asks (left in landscape, down in portrait) and the tags
  // arrive from the opposite edge, so the pair reads as one slide rather
  // than as two things crossing. The tag panel keeps its dark ground — it is
  // a tool laid over the work, and the one place on the site that still says
  // so.
  const slideOut = isLandscape ? "translateX(-100%)" : "translateY(100%)";
  const slideIn = isLandscape ? "translateX(100%)" : "translateY(-100%)";
  const slideTween = `transform ${FILTER_SLIDE_MS}ms ${FILTER_SLIDE_EASE}`;

  return (
    <aside
      data-menu
      className="relative h-full w-full overflow-hidden bg-white text-black"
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
        <div className="relative h-full w-full overflow-hidden">
          <div className="absolute inset-0" style={listLayer}>
            {listStrip}
          </div>
          {stepper}
        </div>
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
          // A share of the rail's list type rather than all of it (see
          // TAG_SCALE), and smaller again in portrait, where two fifths of
          // a phone has to carry a dozen-odd labels — at the larger size
          // they ran off the bottom, taking Reset with them. The padding is
          // derived from the type, so every pill narrows with it: that is
          // what gets a dozen of them onto a phone without scrolling, and
          // what makes one change here enough.
          pillSize={
            isLandscape
              ? Math.max(TAG_MIN, Math.round(fontSize * TAG_SCALE))
              : isMedium
                ? 13
                : 12
          }
          padLeft={isLandscape ? railPad : 20}
          closeSize={chevSize}
        />
      </div>
    </aside>
  );
}
