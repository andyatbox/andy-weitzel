"use client";

import { useEffect, type RefObject } from "react";

// In as soon as any part of it is in the window — no inset at all.
//
// It used to hold back until an element was a tenth of the window clear of
// the bottom, which was there to keep an entrance from finishing underneath
// the prev/next strip that used to be fixed along the bottom of the sheet.
// That strip is gone, and without it the inset only meant that something
// already on screen sat there blank, waiting to be scrolled further.
const ROOT_MARGIN = "0px";
// Stagger between elements arriving together (the first screenful, or a row of
// columns), capped so a long batch doesn't keep the last one waiting.
const STAGGER_MS = 120;
const MAX_STAGGER_STEPS = 6;
// How long to leave the sheet's contents alone after it is closed: long
// enough for it to be off the side of the window. Keep it at or above
// OPEN_MS in PortfolioApp.
const REARM_MS = 1300;

/**
 * Animates every `[data-reveal]` element inside `root` in as it enters the
 * window (see `.reveal-on [data-reveal]` in globals.css), once each.
 *
 * `active` is the sheet being shown. Hiding it rearms everything, so the next
 * project — or the same one reopened — animates in again rather than
 * appearing already in place. Elements that mount while shown (the project's
 * data arriving after its title, or anything re-rendered into new nodes) are
 * picked up as they're added, so nothing is left in its hidden state just
 * because it wasn't in the DOM when watching began.
 */
export function useReveal(rootRef: RefObject<HTMLElement | null>, active: boolean) {
  // Rearm once the sheet has gone, not as it goes.
  //
  // It used to rearm the instant `active` went false, on the reasoning that
  // the sheet was fading out and nothing would be seen dropping back to its
  // starting state. The sheet doesn't fade any more — it slides off to the
  // right — so every block inside it was visibly blanking out on the way,
  // which read as the project fading even though it wasn't. The wait is the
  // open/close move's own length (OPEN_MS in PortfolioApp) plus a little.
  useEffect(() => {
    if (active) return;
    let raf = 0;
    const t = setTimeout(() => {
      const root = rootRef.current;
      if (!root) return;
      // No transition on the way back: see `.reveal-rearm` in globals.css.
      root.classList.add("reveal-rearm");
      root
        .querySelectorAll<HTMLElement>("[data-reveal].is-in")
        .forEach((el) => {
          el.classList.remove("is-in");
          el.style.transitionDelay = "";
        });
      raf = requestAnimationFrame(() => root.classList.remove("reveal-rearm"));
    }, REARM_MS);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [active, rootRef]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !active) return;
    // The hidden starting state only applies once this is running, so the
    // content is never left invisible if it isn't.
    root.classList.add("reveal-on");

    const io = new IntersectionObserver(
      (entries) => {
        const arriving = entries
          .filter((e) => e.isIntersecting)
          .map((e) => e.target as HTMLElement)
          // Top to bottom, then left to right, so a row of columns ripples
          // across rather than landing in DOM order.
          .sort((a, b) => {
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            return ra.top - rb.top || ra.left - rb.left;
          });
        arriving.forEach((el, i) => {
          el.style.transitionDelay = `${Math.min(i, MAX_STAGGER_STEPS) * STAGGER_MS}ms`;
          el.classList.add("is-in");
          io.unobserve(el);
        });
      },
      { rootMargin: ROOT_MARGIN, threshold: 0 }
    );

    const watch = (el: HTMLElement) => {
      if (!el.classList.contains("is-in")) io.observe(el);
    };
    root.querySelectorAll<HTMLElement>("[data-reveal]").forEach(watch);

    // Anything added later gets watched too.
    const mo = new MutationObserver((records) => {
      for (const r of records) {
        r.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          if (n.matches("[data-reveal]")) watch(n);
          n.querySelectorAll<HTMLElement>("[data-reveal]").forEach(watch);
        });
      }
    });
    mo.observe(root, { childList: true, subtree: true });

    return () => {
      io.disconnect();
      mo.disconnect();
    };
  }, [active, rootRef]);
}
