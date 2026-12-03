import type { CSSProperties } from "react";

/**
 * The landing's arrival, as one sequence: the weather's cells, then the mark
 * with the reel inside it, then the navbar left to right. Everything rises by
 * the same distance at the same pace, so it reads as one gesture and not as
 * three things loading.
 *
 * Nothing starts until the page says it has `entered` (see AgentIntro), which
 * waits for the fonts, the weather lookup and the reel's first frame, so no
 * element pops, reflows or fills in after it has arrived.
 */

/** Delay between neighbours arriving, and how long each takes. */
export const STEP_MS = 90;
export const RISE_MS = 600;
const RISE_PX = 12;

/** When the mark and the navbar join, counted from the weather's first cell. */
export const MARK_AT = 300;
export const MARK_MS = 1000;
export const NAV_AT = 650;

/**
 * One element's place in the sequence. The standalone `translate` property
 * rather than `transform`, which the magnetic controls and the mark's scroll
 * scale are already writing.
 */
export function rise(on: boolean, delay: number, ms = RISE_MS): CSSProperties {
  return {
    opacity: on ? 1 : 0,
    translate: on ? "none" : `0 ${RISE_PX}px`,
    transition: `opacity ${ms}ms ease ${delay}ms, translate ${ms}ms ease ${delay}ms`,
  };
}
