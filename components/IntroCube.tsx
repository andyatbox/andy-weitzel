"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  attachHls,
  createVideoElement,
  resolveHls,
  retryOnNextGesture,
  throttleUploads,
} from "@/lib/hlsVideo";
import {
  MOUSE_CHROMA_RATIO,
  MOUSE_EASE,
  MOUSE_RADIUS_RATIO,
  MOUSE_TWIST,
  detectTouch,
} from "@/lib/pointerFx";
// The reel the sky plays. Any proportions work: the wrap takes the whole
// picture. Shared with the "Reel" overlay, which shows the same stream
// flat.
import { REEL_BACKDROP_EMBED as EMBED } from "@/lib/reel";
// The decode, capped in height, with uploads gated well below the source's
// frame rate. Desktops get up to 1080p, which the sky shows near 1:1; touch
// devices, where both decode and upload cost more, stop at 720p.
const MAX_VIDEO_HEIGHT = 1080;
const MAX_VIDEO_HEIGHT_TOUCH = 720;
const MAX_TEXTURE_FPS = 30;

/**
 * Streams the reel into a VideoTexture for as long as the intro is up, and
 * plays it only while `playing` asks: the landing holds it still until the
 * logo film has opened the mark up (see AgentIntro).
 */
function useReelTexture(
  enabled: boolean,
  playing: boolean,
  reelRef?: React.MutableRefObject<HTMLVideoElement | null>,
) {
  const [texture, setTexture] = useState<THREE.VideoTexture | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // Read by the listeners below, which outlive any one render.
  const wantRef = useRef(playing);
  wantRef.current = playing;
  const texRef = useRef<THREE.VideoTexture | null>(null);
  const hlsRef = useRef<{ destroy: () => void } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;

    const onVisibility = () => {
      // rAF stops when the tab is hidden, so the per-frame gate stops running.
      // Pause explicitly rather than decode in the background.
      if (document.hidden) videoRef.current?.pause();
      else if (wantRef.current) void videoRef.current?.play().catch(() => {});
    };

    void (async () => {
      const src = await resolveHls(EMBED);
      if (!alive || !src) return;

      const video = createVideoElement();
      // Played through once per opening of the mark, not looped: the landing
      // holds the pill for exactly the reel's length and starts it from the
      // top each time, so at its end it should rest on its last frame while
      // the tint closes over it, not wrap round to its first.
      video.loop = false;
      videoRef.current = video;
      if (reelRef) reelRef.current = video;

      const tex = new THREE.VideoTexture(video);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      throttleUploads(tex, MAX_TEXTURE_FPS);
      texRef.current = tex;

      const handle = await attachHls(video, src, {
        maxHeight: detectTouch() ? MAX_VIDEO_HEIGHT_TOUCH : MAX_VIDEO_HEIGHT,
        bufferSeconds: 10,
        // Open on the top rendition rather than climbing to it: the sky
        // shows the picture large from the first frame.
        assumeBandwidth: 6_000_000,
      });
      if (!alive) {
        handle?.destroy();
        return;
      }
      hlsRef.current = handle;

      // Publish only once there's a decodable frame, so the first paint isn't
      // a black face.
      const onReady = () => {
        if (!alive || video.readyState < 2) return;
        setTexture(tex);
      };
      for (const ev of ["loadeddata", "canplay", "playing"] as const) {
        video.addEventListener(ev, onReady);
      }
      // Started even when it is meant to be still, because `preload` is not
      // a promise of a frame (iOS loads nothing until asked to play) — and
      // stopped again the moment it plays. Any other start it was not asked
      // for, such as the retry on a first gesture, is caught by the same
      // listener.
      video.addEventListener("playing", () => {
        if (!wantRef.current) video.pause();
      });
      document.addEventListener("visibilitychange", onVisibility);
      void video.play().catch(() => retryOnNextGesture(video));
    })();

    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisibility);
      // The element is discarded below, and its listeners with it.
      hlsRef.current?.destroy();
      hlsRef.current = null;
      texRef.current?.dispose();
      texRef.current = null;
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
        video.remove();
      }
      videoRef.current = null;
      if (reelRef) reelRef.current = null;
      setTexture(null);
    };
  }, [enabled, reelRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (playing && !document.hidden) void video.play().catch(() => {});
    else if (!playing) video.pause();
  }, [playing, texture]);

  return texture;
}

/**
 * The reel, flat and filling its canvas, exactly as CSS `cover` would lay
 * it: the picture is scaled until it fills the box and the overflow is
 * cropped off the long axis, centred. No camera to pull back — this is a
 * quad covering the clip volume with the crop done in texture coordinates,
 * so there is no perspective to get wrong and no letterbox at any shape.
 *
 * It used to be wrapped stereographically and shown through a lens bent away
 * from that wrap, which curved it like a planetarium dome and let the pointer
 * turn the view around inside it. That is gone: straight edges in the footage
 * bowed, and the frame had to be held well inside the picture to leave room
 * to turn, so the reel was both distorted and cropped. The old shape is at
 * the git tag `pre-single-portfolio`.
 *
 * What the pointer does instead is the gallery teasers' own effect — a swirl
 * and a chromatic split under the cursor, from lib/pointerFx, so the landing
 * and the work behave the same way under the hand. The teasers do it by
 * displacing geometry and summing additive R/G/B planes; here there is one
 * quad and a fragment shader already, so it is done by sampling — the swirl
 * inverted (rotate the *sample* back, and the picture turns forward) and the
 * channels taken from either side of the cursor's radial.
 *
 * Hovering the way in turns that effect up into the **psychedelic warp** the
 * portfolio plays behind its own panels: the swirl opens out from a patch
 * under the cursor to the whole screen, the colour split widens, and a
 * travelling domain warp rolls through it. Not `PsychedelicFX` — that samples
 * a finished canvas into a second WebGL context, which here would mean
 * reading back the reel every frame to redraw it. Same gesture, same
 * vocabulary, done in the shader that is already drawing the picture.
 */
// The picture is written out at full strength. Its darkening tint is a DOM
// layer over this box now (see AgentIntro), which is one number in one place
// rather than a shader constant multiplied by a scrim's alpha — and the two
// used to compound, so "40%" meant neither 40% nor anything nameable.
// The warp, at full strength. The radius is a multiple of the resting one —
// the patch under the cursor opens out until it covers the screen — and the
// twist and split are multiples of the teasers' own, so the effect is the
// same one turned up rather than a different one.
const WARP_RADIUS = 6;
const WARP_TWIST = 2.6;
const WARP_CHROMA = 5;
// Travelling ripple: how far it pushes the sample, in the same units as the
// swirl, and how fast it rolls.
const WARP_RIPPLE = 0.09;
const WARP_RIPPLE_FREQ = 5.5;
const WARP_RIPPLE_SPEED = 1.1;
// How quickly it ramps in and out. Slower than the pointer's own ease: this
// is a mood, not a response.
const WARP_EASE = 0.055;

const REEL_VERT = `
varying vec2 vNdc;
void main() {
  vNdc = position.xy;
  // A full-screen quad, at the back of the depth range.
  gl_Position = vec4(position.xy, 0.999, 1.0);
}
`;

// Sampled as stored and written out unchanged but for the dim, so what shows
// is the reel's own colour.
const REEL_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D u_map;
// How many of the picture's own widths and heights the canvas spans: below 1
// on an axis the picture is cropped (cover), above 1 the canvas runs past the
// picture's edge and is filled by mirroring it (see toUv).
uniform vec2 u_scale;
// Screen aspect, used to measure distance in units that are square on screen.
uniform float u_aspect;
// Cursor in those same units, its eased strength, and the effect's numbers.
uniform vec2 u_mouse;
uniform float u_strength;
uniform float u_radius;
uniform float u_twist;
uniform float u_chroma;
// The warp, 0 at rest and 1 with the way in under the cursor, and a clock
// for the ripple to roll along.
uniform float u_warp;
uniform float u_time;
varying vec2 vNdc;

// Past the picture's edge the picture is mirrored rather than clamped or
// left black: the logo at full size reaches beyond the rectangle the reel's
// frame is fitted to, and its tips are better under a reflection of the
// footage's edge than under a smear of its last column or under nothing.
vec2 toUv(vec2 ndc) {
  vec2 uv = 0.5 + 0.5 * ndc * u_scale;
  return 1.0 - abs(1.0 - mod(uv, 2.0));
}

void main() {
  vec2 a = vec2(u_aspect, 1.0);
  vec2 p = vNdc * a;
  vec2 m = u_mouse * a;
  vec2 d = p - m;
  float dist = length(d);
  // The warp opens the radius out and leans on the twist and the split; at
  // rest every one of these multipliers is 1 and the line is the teasers'.
  float radius = u_radius * mix(1.0, ${WARP_RADIUS.toFixed(3)}, u_warp);
  float twist = u_twist * mix(1.0, ${WARP_TWIST.toFixed(3)}, u_warp);
  float chroma = u_chroma * mix(1.0, ${WARP_CHROMA.toFixed(3)}, u_warp);
  // Full strength directly under the cursor, smoothstepped to nothing at the
  // radius — the same falloff the teasers use.
  float f = max(0.0, 1.0 - dist / radius);
  f = f * f * (3.0 - 2.0 * f) * max(u_strength, u_warp);

  vec2 sample_ = p;
  vec2 radial = vec2(0.0);
  if (f > 0.0) {
    // Rotate the sample point backwards about the cursor: the picture then
    // turns forwards, which is what displacing the geometry does directly.
    float ang = -twist * f;
    float cs = cos(ang);
    float sn = sin(ang);
    sample_ = m + vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
    if (dist > 0.0001) radial = (d / dist) * (chroma * f);
  }
  // A ripple travelling across the picture, on top of the swirl. Two sines
  // at right angles, each driven by the other axis, which folds the straight
  // edges in the footage without tearing them.
  if (u_warp > 0.0) {
    float t = u_time * ${WARP_RIPPLE_SPEED.toFixed(3)};
    sample_ += vec2(
      sin(sample_.y * ${WARP_RIPPLE_FREQ.toFixed(3)} + t),
      cos(sample_.x * ${WARP_RIPPLE_FREQ.toFixed(3)} + t * 1.3)
    ) * (${WARP_RIPPLE.toFixed(3)} * u_warp);
  }

  // Red drawn from inside the radial and blue from outside, so red reads as
  // pushed out and blue pulled in. Green holds the centre, so the three
  // realign and the picture is exact wherever the effect is zero.
  vec3 col = vec3(
    texture2D(u_map, toUv((sample_ - radial) / a)).r,
    texture2D(u_map, toUv(sample_ / a)).g,
    texture2D(u_map, toUv((sample_ + radial) / a)).b
  );
  gl_FragColor = vec4(col, 1.0);
}
`;

function Reel({
  texture,
  warp,
  frame,
}: {
  texture: THREE.VideoTexture | null;
  /** The way in is under the cursor: turn the effect up. */
  warp: boolean;
  /** See IntroCube's `frame`. */
  frame?: { width: number; height: number };
}) {
  const { size, gl } = useThree();
  const isTouch = useMemo(detectTouch, []);
  // Cursor in -1..1 with y up, and whether it is over the window at all.
  const pointer = useRef({ x: 0, y: 0, active: false, strength: 0 });
  const warped = useRef(0);

  const { geometry, material, uniforms } = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(2, 2);
    const uniforms = {
      u_map: { value: null as THREE.Texture | null },
      u_scale: { value: new THREE.Vector2(1, 1) },
      u_aspect: { value: 1 },
      u_mouse: { value: new THREE.Vector2(0, 0) },
      u_strength: { value: 0 },
      u_radius: { value: 1 },
      u_twist: { value: MOUSE_TWIST },
      u_chroma: { value: 0 },
      u_warp: { value: 0 },
      u_time: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({
      vertexShader: REEL_VERT,
      fragmentShader: REEL_FRAG,
      uniforms,
      // Always behind: drawn first, and never occluding anything.
      depthWrite: false,
      depthTest: false,
    });
    return { geometry, material, uniforms };
  }, []);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  // Desktop only, like the teasers' own effect. Listened for on the window
  // rather than the canvas: the canvas is behind the copy and takes no
  // pointer events, so an event on the gate's type still has to steer it.
  useEffect(() => {
    if (isTouch) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = gl.domElement.getBoundingClientRect();
      pointer.current.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.current.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
      pointer.current.active = true;
    };
    const onLeave = () => {
      pointer.current.active = false;
    };
    window.addEventListener("pointermove", onMove);
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [isTouch, gl]);

  useFrame((state) => {
    const video = texture?.image as HTMLVideoElement | undefined;
    const vw = video?.videoWidth || 16;
    const vh = video?.videoHeight || 9;
    const va = vw / vh;
    const aspect = size.width / Math.max(1, size.height);
    // The picture covers the frame (the whole canvas when there is none):
    // it fills both of the frame's axes and crops any overflow off the
    // longer one, and the canvas is then that many pictures across.
    const fw = frame?.width || size.width;
    const fh = frame?.height || size.height;
    const pw = fw / fh > va ? fw : fh * va;
    uniforms.u_scale.value.set(size.width / pw, size.height / (pw / va));
    uniforms.u_aspect.value = aspect;

    // The effect's radius and split are fractions of the canvas's short side,
    // which in these units (the screen's height spans 2) is 2·min(aspect, 1).
    const minDim = 2 * Math.min(aspect, 1);
    uniforms.u_radius.value = Math.max(0.0001, MOUSE_RADIUS_RATIO * minDim);
    uniforms.u_chroma.value = MOUSE_CHROMA_RATIO * minDim;

    const want = !isTouch && pointer.current.active ? 1 : 0;
    pointer.current.strength += (want - pointer.current.strength) * MOUSE_EASE;
    uniforms.u_strength.value = pointer.current.strength;
    uniforms.u_mouse.value.set(pointer.current.x, pointer.current.y);

    warped.current += ((warp ? 1 : 0) - warped.current) * WARP_EASE;
    if (warped.current < 0.0005) warped.current = 0;
    uniforms.u_warp.value = warped.current;
    uniforms.u_time.value = state.clock.elapsedTime;

    if (uniforms.u_map.value !== texture) uniforms.u_map.value = texture;
  });

  return (
    <mesh
      geometry={geometry}
      material={material}
      renderOrder={-1}
      frustumCulled={false}
    />
  );
}

/**
 * The landing's backdrop: the sizzle reel flat behind the copy, cropped as
 * CSS `cover` would, until the visitor asks for the work (see Reel). It
 * owned the whole viewport while the gate was copy over a full-bleed film;
 * the gate is a monogram with the reel inside its letterforms now, so it is
 * given a `box` the size of that mark and crops for it.
 *
 * A morphing shape of the same footage used to hang in front of it, riding
 * the cursor; then the reel itself was a curved dome the cursor turned. Both
 * are gone. The cursor's job now is the swirl and colour split the gallery
 * teasers answer it with, which is the one gesture the whole site shares.
 */
function IntroCube({
  visible,
  playing = true,
  warp = false,
  box,
  frame,
  onReady,
  reelRef,
}: {
  /** False holds the reel on its current frame. */
  playing?: boolean;
  /** The reel has a frame to show. */
  onReady?: () => void;
  /** Filled with the reel's video element while there is one, for a caller
   *  that times itself to the reel: the landing holds the logo film's pill
   *  for as long as the reel has left to run. */
  reelRef?: React.MutableRefObject<HTMLVideoElement | null>;
  /** False once the intro is dismissed; tears the stream down. */
  visible: boolean;
  /** The way in is under the cursor: the reel warps behind it. */
  warp?: boolean;
  /**
   * The rectangle the reel is `cover`-fitted inside, centred in the window.
   * Omitted, it fills the window as it always did.
   *
   * The landing shows the reel only through the holes in a monogram, so a
   * full-bleed picture was mostly being thrown away — and worse, cropped for
   * a shape it was not seen in: a 16:9 reel covering a 16:9 window shows
   * everything, while the letterforms it actually reaches are a band across
   * the middle. Sizing the box to the mark instead means `cover` crops for
   * the mark, so what survives is chosen rather than left over.
   */
  box?: { width: number; height: number };
  /**
   * The rectangle, centred in the box, that the reel's own frame is fitted
   * to — covered exactly, so the whole picture is inside it. Past it, out to
   * the box's edges, the picture is mirrored. Omitted, the frame is the box.
   *
   * The landing passes the logo film's 16:9 rectangle: the reel used to be
   * cropped for the film's whole frame, which is a fifth larger, so the pill
   * that rectangle rounds into lost a band of the picture off its top and
   * bottom. The box stays the film's size because the logo at full size is
   * wider than the rectangle, and its tips need picture under them too.
   */
  frame?: { width: number; height: number };
}) {
  const texture = useReelTexture(visible, playing, reelRef);
  useEffect(() => {
    if (texture) onReady?.();
  }, [texture, onReady]);

  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute z-0 ${
        box ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" : "inset-0"
      }`}
      style={{
        ...box,
        opacity: texture ? 1 : 0,
        transition: "opacity 1s ease",
      }}
    >
      <Canvas
        // The reel is shown flat and near 1:1 now rather than enlarged
        // through a lens, so it is worth a sharper buffer than the dome
        // needed — capped short of the full device ratio, since this is a
        // dimmed backdrop behind type and not the subject.
        dpr={[1, 2]}
        // Unused: the quad is written straight to clip space (see REEL_VERT),
        // so there is no camera to pull back and nothing to get wrong.
        camera={{ fov: 45, position: [0, 0, 6] }}
        // Opaque black to match the page behind it.
        gl={{ alpha: false, antialias: false }}
        style={{ position: "absolute", inset: 0 }}
      >
        <color attach="background" args={["#000000"]} />
        <Reel texture={texture} warp={warp} frame={frame} />
      </Canvas>
    </div>
  );
}

// Memoised because the landing re-renders on every frame the typewriter
// advances, and without this each of those renders reconciled the whole 3D
// scene again — sixty times a second, for a prop that changes once a visit.
export default memo(IntroCube);
