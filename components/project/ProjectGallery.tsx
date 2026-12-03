"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { GallerySlide } from "@/lib/portfolios";
import { urlFor } from "@/lib/sanity";
import {
  getVideoEmbedSrc,
  isVideoEndedMessage,
  isVideoReadyMessage,
  subscribeVideoEnded,
} from "@/lib/videoEmbed";

// Ceiling on the slide height as a fraction of the window. Only bites where
// the strip is wide relative to the window — short landscape laptops — since
// otherwise the 16:9 width constraint is the smaller of the two.
const MAX_HEIGHT = 0.72;
// Vertical room the expanded view keeps for the controls row under the media
// (button height + its margin + the overlay's own padding).
const CONTROLS_SPACE = 120;
// Past this many slides the dot row grows as wide as the media it sits under,
// and the dots stop being countable at a glance — so the strip shows its
// position as a figure instead.
const DOTS_MAX = 6;

export default function ProjectGallery({
  images,
  height,
  active = true,
  onExpandedChange,
}: {
  images?: GallerySlide[];
  /**
   * False once the project sheet is on its way out. The sheet only fades —
   * nothing here unmounts — so a player left running would go on playing,
   * heard but not seen, over the gallery behind it.
   */
  active?: boolean;
  /** Measured window height — never size this in vh (mobile chrome). */
  height: number;
  /**
   * Announces the expanded state. The overlay below is `fixed`, but it lives
   * inside the modal's own `z-40` stacking context, so its z-index can't lift
   * it over the project nav at `z-50` — the sheet has to raise itself.
   */
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const [current, setCurrent] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  // Per-slide reload counters: bumped when that video finishes, remounting its
  // iframe so the player rewinds and shows its cover again (with the play
  // button back on top).
  const [reloadTicks, setReloadTicks] = useState<Record<number, number>>({});
  // Poster image per video slide, resolved via /api/video-poster. Shown as our
  // own cover over the iframe: restores the poster while fully hiding the
  // provider's built-in center play button (Gumlet's is purple and can't be
  // disabled via embed params).
  const [posters, setPosters] = useState<Record<number, string>>({});
  const startX = useRef<number | null>(null);
  const deltaX = useRef(0);
  const dragging = useRef(false);
  // Magnitude of the last completed drag, so the video overlay can tell a
  // tap (toggle playback) apart from the tail end of a swipe.
  const lastDragAbs = useRef(0);
  const iframeRefs = useRef<Record<number, HTMLIFrameElement | null>>({});
  // The strip's own width, measured. It used to be derived from `100vw` in a
  // calc, which both ignored whatever padding the caller applies (the sheet
  // now insets this to clear the fixed nav) and counted the scrollbar.
  const stripRef = useRef<HTMLDivElement>(null);
  const [stripW, setStripW] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  // Which slide the pointer is over, for the hint pill. The index rather than
  // the label, so a video's hint follows its own play/pause state without a
  // second piece of hover bookkeeping.
  const [hoverSlide, setHoverSlide] = useState<number | null>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  // The last thing the pill said, kept so it fades out reading the same as it
  // did rather than emptying the instant the pointer leaves.
  const lastHint = useRef("");
  // Hint only where there's a pointer to hang it on. Touch gets the behaviour
  // without the label — there's no hover to show it in.
  const [finePointer, setFinePointer] = useState(false);

  useEffect(() => {
    setFinePointer(window.matchMedia?.("(pointer: fine)").matches ?? false);
  }, []);

  // Watch every mounted player (iframes stay mounted across slides so swiping
  // never drops to a black frame): subscribe to each one's "ended" event when
  // it reports ready, and reset that slide to its cover when playback ends.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const entry = Object.entries(iframeRefs.current).find(
        ([, frame]) => frame && frame.contentWindow === e.source,
      );
      if (!entry) return;
      const [key, frame] = entry;
      const i = Number(key);
      const win = frame!.contentWindow!;
      if (isVideoReadyMessage(e.data)) subscribeVideoEnded(win, frame!.src);
      if (isVideoEndedMessage(e.data)) {
        setPlayingIndex((p) => (p === i ? null : p));
        setReloadTicks((m) => ({ ...m, [i]: (m[i] ?? 0) + 1 }));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Resolve poster images for the video slides.
  useEffect(() => {
    if (!images?.length) return;
    let alive = true;
    images.forEach((item, i) => {
      if (item._type !== "videoSlide") return;
      const src = getVideoEmbedSrc(item.videoUrl);
      if (!src) return;
      fetch(`/api/video-poster?src=${encodeURIComponent(src)}`)
        .then((r) => r.json())
        .then((data: { poster?: string | null }) => {
          if (alive && data?.poster) {
            setPosters((m) => ({ ...m, [i]: data.poster! }));
          }
        })
        .catch(() => {});
    });
    return () => {
      alive = false;
    };
  }, [images]);

  // Expanded: Escape closes, and the wheel is swallowed so the project sheet
  // underneath doesn't scroll away behind the overlay. Touch needs no handler —
  // the strip already carries `touch-none`, and so does the overlay.
  useEffect(() => {
    onExpandedChange?.(fullscreen);
  }, [fullscreen, onExpandedChange]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    const onWheel = (e: WheelEvent) => e.preventDefault();
    window.addEventListener("keydown", onKey);
    // Non-passive, because React's own wheel listener is passive and can't
    // preventDefault.
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel);
    };
  }, [fullscreen]);

  // Must run before the early return below, and must re-run once `images`
  // arrives — the ref points at DOM that only exists past that guard, so on the
  // first (null-returning) render there is nothing to observe.
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const measure = () => setStripW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [images]);

  // Send play/pause to a player iframe — Vimeo's player protocol or Gumlet's
  // player.js protocol. Declared up here with the hooks because the effect
  // below needs it and nothing may be declared past the early return.
  const postCommand = useCallback((i: number, method: "play" | "pause") => {
    const frame = iframeRefs.current[i];
    const win = frame?.contentWindow;
    if (!frame || !win) return;
    if (frame.src.includes("vimeo")) {
      win.postMessage(JSON.stringify({ method }), "*");
    } else {
      win.postMessage(
        JSON.stringify({ context: "player.js", version: "0.0.11", method }),
        "*",
      );
    }
  }, []);

  // Leaving the project stops whatever was playing. The sheet is still
  // mounted behind the gallery at this point, so without this the sound
  // carries on with nothing on screen to explain it.
  useEffect(() => {
    if (active || playingIndex === null) return;
    postCommand(playingIndex, "pause");
    setPlayingIndex(null);
  }, [active, playingIndex, postCommand]);

  if (!images?.length) return null;
  const count = images.length;
  // 16:9 against the width actually available, capped against the measured
  // window height (never vh — that's the large viewport, so mobile Safari's
  // collapsing chrome makes it wrong by exactly the chrome's height).
  // Expanded, the cap is the window less the controls row beneath it.
  const cap = fullscreen
    ? Math.max(120, height - CONTROLS_SPACE)
    : height * MAX_HEIGHT;
  const stripH = Math.round(Math.min((stripW * 9) / 16, cap));
  const ink = fullscreen ? "text-white" : "text-black";
  // Null when there's nothing to say: a lone still has nowhere to step on to.
  const hint =
    hoverSlide === null || dragging.current
      ? null
      : images[hoverSlide]._type === "videoSlide"
        ? playingIndex === hoverSlide
          ? "Pause"
          : "Play"
        : count > 1
          ? "Next Slide"
          : null;
  if (hint) lastHint.current = hint;

  const goTo = (index: number) => {
    // Players stay mounted across slides, so pause the one that was playing
    // instead of letting it run (or unmounting it to black, as before).
    if (playingIndex !== null) postCommand(playingIndex, "pause");
    setCurrent((index + count) % count);
    setDragOffset(0);
    setPlayingIndex(null);
  };

  // A click on a still steps the slider on; a click on a video plays or
  // pauses it. Either way a release at the end of a drag isn't a click.
  const tapped = (i: number) => {
    if (lastDragAbs.current > 10) return;
    if (images[i]._type === "videoSlide") toggleVideo(i);
    else if (count > 1) goTo(current + 1);
  };

  // Follows the pointer rather than sitting in a corner of the slide: the
  // media runs most of the window's width, and a label pinned to it would be
  // nowhere near what the visitor is actually pointing at. Written straight
  // to the DOM — a hint that re-rendered the slider on every mousemove would
  // be doing that through nine mounted player iframes.
  const moveHint = (e: React.MouseEvent) => {
    const el = hintRef.current;
    if (!el) return;
    // Window coordinates, straight through — which is only true because the
    // pill is portalled to `document.body` (see below). Everything above it
    // here is inside the work's region, and `fixed` is not the window in
    // there: the region is placed by a transform, the project inside it by
    // another, and a transformed ancestor is the containing block for every
    // fixed descendant under it. This used to subtract the region's own
    // offset to compensate, which was right until the project started
    // sliding and became the nearer transformed ancestor — at which point
    // the pill sat a teaser column's width away from the cursor.
    // `offsetParent` can't be asked either: it is specified to return null
    // for a fixed element. Portalling out is the fix that cannot drift,
    // because there is nothing left between the pill and the window.
    const x = e.clientX;
    const y = e.clientY;
    // Close in beside the pointer. The cursor draws its ring small over a
    // hinted slide (`data-cursor="slide"`), which is what leaves room.
    el.style.transform = `translate(calc(${x}px + 18px), calc(${y}px - 50%))`;
  };

  // The iframe sits under a transparent overlay so swipes reach the slider
  // (drag works on touch); taps control the player through its postMessage
  // API instead.
  const toggleVideo = (i: number) => {
    postCommand(i, playingIndex === i ? "pause" : "play");
    setPlayingIndex(playingIndex === i ? null : i);
  };

  const dragStart = (x: number) => {
    startX.current = x;
    deltaX.current = 0;
    dragging.current = true;
  };
  const dragMove = (x: number) => {
    if (!dragging.current || startX.current === null) return;
    deltaX.current = x - startX.current;
    setDragOffset(deltaX.current);
  };
  const dragEnd = () => {
    if (!dragging.current) return;
    lastDragAbs.current = Math.abs(deltaX.current);
    if (Math.abs(deltaX.current) > 50)
      goTo(current + (deltaX.current < 0 ? 1 : -1));
    else setDragOffset(0);
    dragging.current = false;
    deltaX.current = 0;
  };

  return (
    // Full-bleed strip: slides travel to the window edges, but each slide's
    // media keeps the previous boxed dimensions (16:9 at the old max-w-7xl
    // content width), centered and vh-capped — the strip's height matches
    // that media box, so nothing scales up to "cover" the wider strip.
    // Expanding only swaps classes on this wrapper — the slider markup below is
    // untouched, so React never unmounts the player iframes and a video keeps
    // playing straight through the transition. Portalling it elsewhere, or
    // rendering a second copy, would reload every player.
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-[60] flex touch-none flex-col items-center justify-center bg-black p-4 sm:p-6"
          : undefined
      }
    >
      <div ref={stripRef} className="w-full">
        <div
          className="relative cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
          style={{ height: stripH || undefined }}
          onTouchStart={(e) => dragStart(e.touches[0].clientX)}
          onTouchMove={(e) => dragMove(e.touches[0].clientX)}
          onTouchEnd={dragEnd}
          onMouseDown={(e) => dragStart(e.clientX)}
          onMouseMove={(e) => dragMove(e.clientX)}
          onMouseUp={dragEnd}
          onMouseLeave={dragEnd}
        >
          <div
            className="flex h-full"
            style={{
              width: `${count * 100}%`,
              transform: `translateX(calc(${-current * (100 / count)}% + ${dragOffset}px))`,
              transition: dragging.current
                ? "none"
                : "transform 0.7s cubic-bezier(0.65, 0, 0.2, 1)",
            }}
          >
            {images.map((item, i) => {
              const base =
                item._type === "videoSlide"
                  ? getVideoEmbedSrc(item.videoUrl)
                  : null;
              // Gumlet: hide the player's own controls (its purple play button
              // would ring around ours); our overlay drives play/pause anyway.
              const videoSrc = base
                ? base.includes("vimeo")
                  ? base
                  : `${base}?disable_player_controls=true`
                : null;
              return (
                <div
                  key={i}
                  className="h-full flex-shrink-0"
                  style={{ width: `${100 / count}%` }}
                >
                  {/* Centered, contained media box: 16:9 at the strip height.
                    Clips its own corners so the rounding applies to the image,
                    the iframe and the poster/play overlay alike. */}
                  <div
                    className="relative mx-auto aspect-video h-full max-w-full overflow-hidden rounded-xl"
                    // Positioned on enter as well as on move: a pointer
                    // that never moves can still find itself over a slide —
                    // the column animation slides one under it — and the
                    // pill would then appear at the region's top left, where
                    // an unwritten transform leaves it.
                    onMouseEnter={(e) => {
                      setHoverSlide(i);
                      moveHint(e);
                    }}
                    onMouseMove={moveHint}
                    onMouseLeave={() => setHoverSlide(null)}
                    onClick={() => tapped(i)}
                    // Only where there is a hint to sit beside the cursor.
                    data-cursor={
                      item._type === "videoSlide" || count > 1
                        ? "slide"
                        : undefined
                    }
                  >
                    {item._type === "videoSlide" ? (
                      videoSrc ? (
                        <div className="absolute inset-0">
                          <iframe
                            key={reloadTicks[i] ?? 0}
                            ref={(el) => void (iframeRefs.current[i] = el)}
                            src={videoSrc}
                            allow="autoplay; fullscreen; picture-in-picture"
                            allowFullScreen
                            className="pointer-events-none h-full w-full bg-black"
                          />
                          {/* Labels the tap target and hides the provider's own
                          play button; the click itself is handled by the media
                          box above, which already tells a tap from a swipe. */}
                          <div
                            role="button"
                            aria-label={
                              playingIndex === i ? "Pause video" : "Play video"
                            }
                            className={`absolute inset-0 flex cursor-pointer items-center justify-center outline-none ${
                              playingIndex === i ? "" : "bg-black"
                            }`}
                          >
                            {/* Our own cover until playback starts: the video's
                            poster (fetched via /api/video-poster) over an
                            opaque black backing. Covering the iframe hides the
                            provider's built-in play button (Gumlet's purple
                            circle) while keeping the poster visible. */}
                            {playingIndex !== i && posters[i] && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={posters[i]}
                                alt=""
                                draggable={false}
                                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                              />
                            )}
                            {playingIndex !== i && (
                              <span
                                className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-lg"
                                style={{
                                  animation: "play-invert 1.4s infinite",
                                }}
                              >
                                <svg
                                  width="24"
                                  height="24"
                                  viewBox="0 0 24 24"
                                  fill="#000000"
                                  className="ml-1"
                                >
                                  <polygon points="6 4 20 12 6 20" />
                                </svg>
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="h-full w-full bg-black" />
                      )
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={urlFor(item)
                          .width(1200)
                          .height(675)
                          .fit("crop")
                          .auto("format")
                          .url()}
                        alt={item.alt || `Slide ${i + 1}`}
                        className="h-full w-full object-contain"
                        draggable={false}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dots stay dead-centred under the media; the expand/close toggle is
          absolutely placed so adding it doesn't shift them off centre. Colours
          invert when expanded, where the ground is black rather than the
          sheet. */}
        <div className="relative mt-4 flex min-h-11 items-center justify-center gap-3 sm:gap-0">
          {count > 1 && (
            <div
              className={`flex items-center gap-4 rounded-full border-2 px-4 py-2 ${ink} ${
                fullscreen ? "border-white" : "border-black"
              }`}
            >
              <button
                type="button"
                onClick={() => goTo(current - 1)}
                className="flex h-6 w-6 items-center justify-center transition-opacity hover:opacity-50"
                aria-label="Previous slide"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>
              {count > DOTS_MAX ? (
                // Tabular figures and a width sized to the widest reading
                // ("19 / 19"), so stepping through never resizes the pill or
                // shifts the arrows either side of it.
                <span
                  className="text-center font-label text-sm tabular-nums"
                  style={{ minWidth: `${String(count).length * 2 + 3}ch` }}
                  aria-live="polite"
                >
                  {current + 1} / {count}
                </span>
              ) : (
                <div className="flex gap-3">
                  {images.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => goTo(i)}
                      className={`h-3 w-3 rounded-full border-2 transition-colors ${
                        fullscreen ? "border-white" : "border-black"
                      }`}
                      style={{
                        backgroundColor:
                          i === current
                            ? fullscreen
                              ? "white"
                              : "black"
                            : "transparent",
                      }}
                      aria-label={`Go to slide ${i + 1}`}
                    />
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => goTo(current + 1)}
                className="flex h-6 w-6 items-center justify-center transition-opacity hover:opacity-50"
                aria-label="Next slide"
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            aria-label={fullscreen ? "Exit full screen" : "View full screen"}
            // In flow beside the dots on narrow screens, where an absolute
            // button would sit on top of a full-width pill; docked right (dots
            // dead-centred) once there's room.
            className={`right-0 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 transition-colors sm:absolute ${
              fullscreen
                ? "border-white text-white hover:bg-white hover:text-black"
                : "border-black text-black hover:bg-black hover:text-white"
            }`}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {fullscreen ? (
                <>
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </>
              ) : (
                <>
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* What a click on the slide will do, riding beside the pointer.

          Portalled to the body, and that is load-bearing rather than tidy:
          it is positioned from raw `clientX`/`clientY`, which only means
          window coordinates while nothing between it and the window carries
          a transform. Left in place it sits inside the project sheet, which
          is translated, and inside the work's region, which is translated —
          so its `fixed` resolves against one of those and the pill lands
          some hundreds of pixels from the cursor it is meant to ride. */}
      {finePointer &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={hintRef}
            aria-hidden
            className="pointer-events-none fixed left-0 top-0 z-[70] whitespace-nowrap rounded-full bg-white/85 px-3.5 py-1.5 text-[15px] font-medium text-black shadow-lg backdrop-blur-md"
            style={{
              opacity: hint ? 1 : 0,
              transition: "opacity 0.15s ease",
              willChange: "transform",
            }}
          >
            {hint ?? lastHint.current}
          </div>,
          document.body,
        )}
    </div>
  );
}
