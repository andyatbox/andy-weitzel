"use client";

import { useEffect, type RefObject } from "react";

/**
 * Lean an element toward the cursor as it comes near, and settle it back when
 * the cursor leaves.
 *
 * This was `MagneticPill`, a component wrapping the landing gate's two
 * portfolio buttons — the question was typed at you, so the answers reaching
 * back was the point. The gate and those buttons are gone; the behaviour now
 * belongs to all four controls in the navbar, which cannot be a wrapper
 * component because one of them is the pill, and the pill already owns its
 * own markup, its measured width and two cross-fading labels. So it is a
 * hook that takes a ref and writes a transform, and nothing about the element
 * it is attached to has to change.
 *
 * Desktop only, and gated on `(pointer: fine) and (hover: hover)` rather than
 * on touch points: an iPad with a trackpad reports touch points and still has
 * hover intent (see CLAUDE.md), while a phone has neither and would only get
 * a control that jumps under the finger already pressing it. Reduced motion
 * turns it off outright.
 *
 * The pull is a rAF lerp, not a CSS transition. The target moves with every
 * pointer event, and a transition on top of that chases a value that has
 * already changed — which reads as lag, not as weight.
 *
 * `transform` is the only property it touches, so it composes with everything
 * else the navbar animates (the pill's width, the labels' opacity) without
 * either knowing about the other. The element must not carry a `transform` of
 * its own.
 */

/** Field reach past the element's own edge, in multiples of its height. */
const FIELD = 0.9;
/** Fraction of the cursor's offset the element travels at full strength. */
const PULL = 0.3;
/** Lerp toward the target each frame. */
const EASE = 0.2;
/** Distance below which the motion is called done and the loop stops. */
const REST = 0.05;

export function useMagnetic(
  ref: RefObject<HTMLElement | null>,
  active = true,
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fine = window.matchMedia?.("(pointer: fine) and (hover: hover)");
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!fine?.matches || still?.matches) return;

    const target = { x: 0, y: 0 };
    const at = { x: 0, y: 0 };
    let frame = 0;

    const draw = () => {
      at.x += (target.x - at.x) * EASE;
      at.y += (target.y - at.y) * EASE;
      const done =
        Math.abs(target.x - at.x) < REST && Math.abs(target.y - at.y) < REST;
      if (done) {
        at.x = target.x;
        at.y = target.y;
      }
      el.style.transform =
        at.x === 0 && at.y === 0
          ? ""
          : `translate3d(${at.x.toFixed(2)}px, ${at.y.toFixed(2)}px, 0)`;
      frame = done ? 0 : requestAnimationFrame(draw);
    };

    const kick = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };

    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      // The rect already carries the pull we applied, so take it back out
      // before measuring — otherwise the element chases its own displacement
      // and walks away from the cursor instead of toward it.
      const cx = r.left + r.width / 2 - at.x;
      const cy = r.top + r.height / 2 - at.y;
      const reach = r.height * FIELD;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      // An ellipse around the element rather than a circle: the field should
      // sit the same distance off a long edge as off a short one.
      const n = Math.hypot(
        dx / (r.width / 2 + reach),
        dy / (r.height / 2 + reach),
      );
      // Zero at the edge of the field — the pull grows as the cursor closes.
      const strength = n >= 1 ? 0 : 1 - n;
      target.x = dx * PULL * strength;
      target.y = dy * PULL * strength;
      kick();
    };

    const away = () => {
      target.x = 0;
      target.y = 0;
      kick();
    };

    if (active) {
      window.addEventListener("pointermove", move, { passive: true });
      document.addEventListener("pointerleave", away);
    } else {
      away();
    }

    return () => {
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", away);
      cancelAnimationFrame(frame);
      el.style.transform = "";
    };
  }, [ref, active]);
}
