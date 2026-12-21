/**
 * Wide-display breathing room for the left rail.
 *
 * The rail is a flat quarter of the window, with its content starting at the
 * window's own edge. That reads fine at laptop widths and badly past about
 * 1500px, where the content ends up pinned into the corner with a very wide
 * gallery beside it.
 *
 * Past WIDE_MIN the list's content starts further in from the window's edge
 * (the inset), so it is no longer pinned into the corner. It used to claim
 * that inset as extra rail width on top of a quarter; since 2026-12-21 the
 * rail is also capped at what a `COLUMN_MAX` text column needs, so on a wide
 * window the inset comes out of a column that was wider than it needed to be,
 * and the gallery beside it gets the rest. Two smaller adjustments ride the same ramp: the
 * prev/next chevrons pull further from the rail's right edge, and the list's
 * type grows, since at these widths the old size was small against the brand
 * block above it.
 *
 * Ramped rather than switched at a breakpoint on purpose: the rail's width
 * sets the canvas width, so a step change would reallocate the drawing buffer
 * and jump the teaser mid-resize.
 */

/** The rail's share of the window in landscape, before any wide-display inset. */
export const RAIL_FRACTION = 0.25;

/**
 * The widest the list's text column may be, in px. A quarter of the window
 * keeps growing with the window, and past about 1650px that was room the
 * titles did nothing with — they sat in a wide white column while the
 * teasers beside it were held narrower than they had to be. So the rail stops
 * growing once its column reaches this, and every pixel beyond it goes to the
 * gallery. A min rather than a breakpoint, so it is continuous like the ramp
 * below: nothing about the rail's width ever steps. Asked for on 2026-12-21.
 */
export const COLUMN_MAX = 300;

// Nothing below this width has room to give away; everything is at full
// strength from WIDE_FULL up, rather than drifting further out forever.
const WIDE_MIN = 1500;
const WIDE_FULL = 2000;

const INSET_MAX = 88; // extra left inset for the list on a wide display
const CHEV_INSET_MAX = 24; // extra gap between the chevrons and the rail's edge
const LIST_FONT_MAX = 5; // px added to the project list's type

/** How much larger the centred title is set than every other row. */
export const FOCUS_SCALE = 1.4;

/**
 * Each row's index (`01`): its type size and its width, both in the row's
 * own em, and the gap between it and the title. Here rather than in Menu
 * because the navbar's lockup is placed from them (`titleLeft`).
 */
export const INDEX_SIZE_EM = 0.62;
/** In the index's *own* em: the 0.95 of the title's size this wants, / 0.62. */
export const INDEX_WIDTH_EM = 1.53;
export const INDEX_GAP = 6;

function ramp(width: number, isLandscape: boolean) {
  if (!isLandscape || width <= WIDE_MIN) return 0;
  return Math.min(1, (width - WIDE_MIN) / (WIDE_FULL - WIDE_MIN));
}

export function railMetrics(width: number, isLandscape: boolean) {
  const t = ramp(width, isLandscape);
  const large = width >= 992;
  const inset = Math.round(INSET_MAX * t);
  const chevInset = isLandscape
    ? (large ? 14 : 10) + Math.round(CHEV_INSET_MAX * t)
    : 8;
  const chevSize = large ? 34 : 30;
  const listLeft = isLandscape ? (large ? 28 : 20) + inset : 20;
  const fontBump = Math.round(LIST_FONT_MAX * t);
  // The size the *centred* title is set at; every other row is this over
  // FOCUS_SCALE, so the list has one type size and one scale.
  const focusSize =
    (width >= 1200 ? 27 : large ? 23 : width >= 768 ? 20 : 17) + fontBump;
  const fontSize = focusSize / FOCUS_SCALE;
  return {
    /** The wide-display share of `listLeft`. */
    inset,
    /**
     * Where the list's rows begin, from the window's left edge. The navbar's
     * desktop gutters are offset from it by the index (`titleLeft`).
     */
    listLeft,
    /**
     * Where a resting row's title *words* begin: past its index and the gap.
     * The centred row's begin a few px further right, since its index grows
     * with it; the resting rows are the column's edge, so they are the line.
     */
    titleLeft: listLeft + fontSize * INDEX_SIZE_EM * INDEX_WIDTH_EM + INDEX_GAP,
    focusSize,
    fontSize,
    /** The chevrons' size and their inset from the rail's right edge. */
    chevSize,
    chevInset,
    /** What the list's text column leaves for the chevrons beside it. */
    chevGutter: chevSize + chevInset + 8,
    /** Added to the project list's font size. */
    fontBump,
  };
}

/**
 * The rail's width in landscape: a quarter of the window plus the inset, but
 * never more than a `COLUMN_MAX` text column needs.
 */
export function railWidth(width: number, isLandscape: boolean) {
  const m = railMetrics(width, isLandscape);
  return Math.min(
    width * RAIL_FRACTION + m.inset,
    m.listLeft + COLUMN_MAX + m.chevGutter,
  );
}

/**
 * The navbar's side gutters in the desktop row, and so the landing's weather
 * row's too: where the list's title words begin (past their index numbers),
 * on both sides. The lockup then starts exactly where the titles do, and
 * Contact ends the same distance from the right edge. Null where there is no rail beside the list to line up with
 * (portrait), which keeps the bar's own responsive gutters.
 */
export function navGutter(width: number, isLandscape: boolean) {
  return isLandscape
    ? Math.round(railMetrics(width, isLandscape).titleLeft)
    : null;
}
