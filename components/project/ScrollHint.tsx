"use client";

import { useEffect, useState, type RefObject } from "react";

interface ScrollHintProps {
  /** The project sheet's scroll container. */
  scrollRef: RefObject<HTMLElement | null>;
  /**
   * The sheet's content. Watched rather than measured once: the body arrives
   * from Sanity after the sheet mounts and its images settle later still, so
   * whether there is anything to scroll isn't known at mount.
   */
  contentRef: RefObject<HTMLElement | null>;
  height: number;
  /** The sheet is up and nothing is covering it. */
  active: boolean;
}

// How far down the sheet counts as "scrolled" and retires the hint. Far
// enough that a trackpad twitch doesn't dismiss it, near enough that one
// wheel notch does.
const DISMISS_PX = 40;
// Where the hint starts, below the nav column it now hangs from: the column
// is inset 20px and holds three 44px buttons with 8px between them, so it
// ends at 168px. A gap under that, and the hint begins. It takes that same
// inset and that same 44px width (`right-5 w-11`), so the two share a centre
// line rather than nearly sharing one.
const HINT_TOP = 196;
// How tall a box it is rotated inside. The row is about 160px long, and
// rotation happens about its centre — so without a box of its own the hint
// would spread half its length *upwards*, back into the buttons it is meant
// to hang under. Given this height and centred in it, it starts at HINT_TOP
// and runs down.
const HINT_HEIGHT = 176;
// Below this the window has no room for the column and the hint both, so the
// hint stands down rather than running off the bottom. Measured, never 100vh.
const MIN_HEIGHT = 520;

/**
 * "SCROLL" and a long arrow, turned a quarter turn so it reads down the page.
 * It hangs under the nav column at the right edge — the same column the back
 * and prev/next buttons are in, so the one vertical thing on screen reads as
 * one thing. It used to sit centred on the left edge, which is where the
 * nav was. Desktop only, and only until the reader has taken the hint.
 */
export default function ScrollHint({
  scrollRef,
  contentRef,
  height,
  active,
}: ScrollHintProps) {
  const [atTop, setAtTop] = useState(true);
  const [scrollable, setScrollable] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;

    const read = () => {
      setAtTop(el.scrollTop <= DISMISS_PX);
      setScrollable(el.scrollHeight - el.clientHeight > DISMISS_PX);
    };
    read();

    el.addEventListener("scroll", read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(content);
    return () => {
      el.removeEventListener("scroll", read);
      ro.disconnect();
    };
  }, [scrollRef, contentRef, active]);

  const show = active && atTop && scrollable && height >= MIN_HEIGHT;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed right-5 z-10 hidden w-11 items-center justify-center text-black/70 md:flex"
      style={{
        top: HINT_TOP,
        height: HINT_HEIGHT,
        opacity: show ? 1 : 0,
        transition: "opacity 0.5s ease",
      }}
    >
      {/* Rotated clockwise: the label reads downward and the arrow, drawn
          pointing right, points down the page. Rotation doesn't affect
          layout, so the row's real width becomes its apparent height, and
          the box it is rotated inside only has to be as tall as the row's
          own ~12px — which is why it can hang this close under the nav. */}
      <div className="flex origin-center rotate-90 items-center gap-3 whitespace-nowrap">
        <span className="font-label text-[11px] uppercase tracking-[0.3em]">
          Scroll
        </span>
        <svg
          width="90"
          height="12"
          viewBox="0 0 90 12"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.25}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {/* Shaft and head move as one — see scroll-hint-run in globals.css.
              The viewBox is wider than the arrow to leave room for that
              travel; SVG clips at its own edge. */}
          <g className="scroll-hint-run">
            <path d="M8 6h66" />
            <path d="M68 1l6 5-6 5" />
          </g>
        </svg>
      </div>
    </div>
  );
}
