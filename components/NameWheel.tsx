"use client";

import { useEffect, useRef, useState } from "react";

const WORDS = ["Andy Weitzel", "Creative Director"];
const HOLD_MS = 3000;
// Taller than the type so descenders (the y in Andy) aren't clipped by the
// overflow that makes the roll work. Also the step the wheel travels.
const LINE = "1.28em";

// The word that sets the box's width. The wheel reserves the widest word's
// room, so a row built around the wordmark doesn't breathe in and out as the
// name rolls over to the role. Both words are flush left inside that room:
// the wordmark opens the gate's bottom row, and a word centred in a box
// wider than itself starts somewhere that has nothing to do with the gutter
// everything else is squared up to.
const WIDEST = WORDS.reduce((a, b) => (b.length > a.length ? b : a));

/**
 * The wordmark, rolling vertically between the name and the role like a
 * gauge wheel. The first word is repeated at the end as a clone, so the loop
 * back to the top happens off-screen with the transition switched off and
 * never reads as a rewind.
 *
 * Two boxes, not one. The outer box is an ordinary line of invisible type —
 * the widest word, at the wheel's own size and leading — and the roll is
 * clipped inside a layer pinned over it. That strut is the whole point: a
 * box whose only content is `overflow: hidden` has no baseline for the row
 * around it to align to, and flexbox falls back to synthesising one from an
 * edge, which lands the wordmark by the bottom of its descender space rather
 * than by the bottom of its letters. With a real line of type in flow the
 * box has the real baseline, in exactly the place the rolling word's own
 * baseline sits, so `items-baseline` on the row puts the wordmark's letters
 * on the same line as the links beside it with nothing measured or nudged.
 */
export default function NameWheel({
  className,
  style,
  onSlack,
  running = true,
}: {
  /** False holds the first word, so the wheel never rolls mid-arrival. */
  running?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /**
   * The room the box reserves beyond the first word — the widest word's
   * width less the name's. Reported rather than derived by the caller,
   * because only this component knows which words are in the wheel and at
   * what tracking they are set; measuring them again outside would be the
   * same two strings and the same type settings kept in step by hand.
   *
   * The phone's bar is what wants it: the lockup is centred there, and a box
   * sized to "Creative Director" centres the name a half-slack to the left
   * of where it looks like it should be.
   */
  onSlack?: (px: number) => void;
}) {
  const [i, setI] = useState(0);
  const [animate, setAnimate] = useState(true);
  const listRef = useRef<HTMLSpanElement>(null);

  // Measured, not computed from `WIDEST`: that picks the longer *string*,
  // which is a fair guess at the wider word and not its width.
  //
  // Measured off the words already on the wheel, with a Range, rather than
  // from a hidden copy of them: each word is a `block`, so its own box is the
  // full width of the wheel and says nothing, but the text inside it has the
  // width wanted. A hidden row of copies would also be a second set of the
  // same strings, and — being wider than the wheel it sits in — would hang
  // out past the bar's gutter for anything walking the bar to trip over.
  //
  // Re-read on `fonts.ready`, or the first pass measures the fallback face.
  useEffect(() => {
    if (!onSlack) return;
    const el = listRef.current;
    if (!el) return;
    const read = () => {
      const kids = [...el.children].slice(0, WORDS.length);
      if (kids.length < WORDS.length) return;
      const w = kids.map((k) => {
        const r = document.createRange();
        r.selectNodeContents(k);
        return r.getBoundingClientRect().width;
      });
      onSlack(Math.max(0, Math.max(...w) - w[0]));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    void document.fonts?.ready.then(read);
    return () => ro.disconnect();
  }, [onSlack]);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setI((n) => n + 1), HOLD_MS);
    return () => clearInterval(id);
  }, [running]);

  // Landed on the clone: snap back to the real first word, mid-hold.
  useEffect(() => {
    if (i !== WORDS.length) return;
    const t = setTimeout(() => {
      setAnimate(false);
      setI(0);
    }, 700);
    return () => clearTimeout(t);
  }, [i]);

  // Re-arm the transition a frame after the snap.
  useEffect(() => {
    if (animate) return;
    const r = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(r);
  }, [animate]);

  const list = [...WORDS, WORDS[0]];

  return (
    <span className={`relative block ${className ?? ""}`} style={style}>
      {/* The full pair for assistive tech; the roll itself is decoration. */}
      <span className="sr-only">{WORDS.join(", ")}</span>

      {/* The strut: invisible, in flow, and the only thing here with a
          baseline. It also sets the width. */}
      <span
        aria-hidden
        className="invisible block whitespace-nowrap"
        style={{ height: LINE, lineHeight: LINE }}
      >
        {WIDEST}
      </span>
      <span
        aria-hidden
        className="absolute inset-0 block overflow-hidden"
      >
        <span
          ref={listRef}
          className="block"
          style={{
            transform: `translateY(calc(-${LINE} * ${i}))`,
            transition: animate
              ? "transform 0.9s cubic-bezier(0.65, 0, 0.2, 1)"
              : "none",
            willChange: "transform",
          }}
        >
          {list.map((word, k) => (
            <span
              key={k}
              className="block whitespace-nowrap"
              style={{ height: LINE, lineHeight: LINE }}
            >
              {word}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
