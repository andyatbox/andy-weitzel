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
import { REEL_EMBED as EMBED } from "@/lib/reel";
// The decode, capped in height, with uploads gated well below the source's
// frame rate. Desktops get up to 1080p, which the sky shows near 1:1; touch
// devices, where both decode and upload cost more, stop at 720p.
const MAX_VIDEO_HEIGHT = 1080;
const MAX_VIDEO_HEIGHT_TOUCH = 720;
const MAX_TEXTURE_FPS = 30;

/**
 * Streams the reel into a VideoTexture for as long as the intro is up.
 */
function useReelTexture(enabled: boolean) {
  const [texture, setTexture] = useState<THREE.VideoTexture | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const texRef = useRef<THREE.VideoTexture | null>(null);
  const hlsRef = useRef<{ destroy: () => void } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;

    const onVisibility = () => {
      // rAF stops when the tab is hidden, so the per-frame gate stops running.
      // Pause explicitly rather than decode in the background.
      if (document.hidden) videoRef.current?.pause();
      else void videoRef.current?.play().catch(() => {});
    };

    void (async () => {
      const src = await resolveHls(EMBED);
      if (!alive || !src) return;

      const video = createVideoElement();
      videoRef.current = video;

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
      document.addEventListener("visibilitychange", onVisibility);
      void video.play().catch(() => retryOnNextGesture(video));
    })();

    return () => {
      alive = false;
      document.removeEventListener("visibilitychange", onVisibility);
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
      setTexture(null);
    };
  }, [enabled]);

  return texture;
}

/**
 * The reel, flat and full-screen, exactly as CSS `cover` would lay it: the
 * picture is scaled until it fills the window and the overflow is cropped off
 * the long axis, centred. No camera to pull back — this is a full-screen quad
 * with the crop done in texture coordinates, so there is no perspective to
 * get wrong and no letterbox at any window shape.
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
 */
// The picture, dimmed: the sky is a bed for the copy over it, so it reads
// below the type rather than competing with it.
const REEL_DIM = 0.55;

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
uniform float u_dim;
// Cover: the share of the picture each axis shows, 1 on the axis that fits.
uniform vec2 u_crop;
// Screen aspect, used to measure distance in units that are square on screen.
uniform float u_aspect;
// Cursor in those same units, its eased strength, and the effect's numbers.
uniform vec2 u_mouse;
uniform float u_strength;
uniform float u_radius;
uniform float u_twist;
uniform float u_chroma;
varying vec2 vNdc;

vec2 toUv(vec2 ndc) {
  return 0.5 + 0.5 * ndc * u_crop;
}

void main() {
  vec2 a = vec2(u_aspect, 1.0);
  vec2 p = vNdc * a;
  vec2 m = u_mouse * a;
  vec2 d = p - m;
  float dist = length(d);
  // Full strength directly under the cursor, smoothstepped to nothing at the
  // radius — the same falloff the teasers use.
  float f = max(0.0, 1.0 - dist / u_radius);
  f = f * f * (3.0 - 2.0 * f) * u_strength;

  vec2 sample_ = p;
  vec2 radial = vec2(0.0);
  if (f > 0.0) {
    // Rotate the sample point backwards about the cursor: the picture then
    // turns forwards, which is what displacing the geometry does directly.
    float ang = -u_twist * f;
    float cs = cos(ang);
    float sn = sin(ang);
    sample_ = m + vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
    if (dist > 0.0001) radial = (d / dist) * (u_chroma * f);
  }

  // Red drawn from inside the radial and blue from outside, so red reads as
  // pushed out and blue pulled in. Green holds the centre, so the three
  // realign and the picture is exact wherever the effect is zero.
  vec3 col = vec3(
    texture2D(u_map, toUv((sample_ - radial) / a)).r,
    texture2D(u_map, toUv(sample_ / a)).g,
    texture2D(u_map, toUv((sample_ + radial) / a)).b
  );
  gl_FragColor = vec4(col * u_dim, 1.0);
}
`;

function Reel({ texture }: { texture: THREE.VideoTexture | null }) {
  const { size, gl } = useThree();
  const isTouch = useMemo(detectTouch, []);
  // Cursor in -1..1 with y up, and whether it is over the window at all.
  const pointer = useRef({ x: 0, y: 0, active: false, strength: 0 });

  const { geometry, material, uniforms } = useMemo(() => {
    const geometry = new THREE.PlaneGeometry(2, 2);
    const uniforms = {
      u_map: { value: null as THREE.Texture | null },
      u_dim: { value: REEL_DIM },
      u_crop: { value: new THREE.Vector2(1, 1) },
      u_aspect: { value: 1 },
      u_mouse: { value: new THREE.Vector2(0, 0) },
      u_strength: { value: 0 },
      u_radius: { value: 1 },
      u_twist: { value: MOUSE_TWIST },
      u_chroma: { value: 0 },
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
    [geometry, material]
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

  useFrame(() => {
    const video = texture?.image as HTMLVideoElement | undefined;
    const vw = video?.videoWidth || 16;
    const vh = video?.videoHeight || 9;
    const va = vw / vh;
    const aspect = size.width / Math.max(1, size.height);
    // Cover: fill both axes and crop the overflow off the longer one.
    if (aspect > va) uniforms.u_crop.value.set(1, va / aspect);
    else uniforms.u_crop.value.set(aspect / va, 1);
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

    if (uniforms.u_map.value !== texture) uniforms.u_map.value = texture;
  });

  return (
    <mesh geometry={geometry} material={material} renderOrder={-1} frustumCulled={false} />
  );
}

/**
 * The landing's backdrop: the sizzle reel flat and full-bleed behind the
 * copy, cropped as CSS `cover` would, until the visitor asks for the work
 * (see Reel). It owns the viewport rather than sitting in a box.
 *
 * A morphing shape of the same footage used to hang in front of it, riding
 * the cursor; then the reel itself was a curved dome the cursor turned. Both
 * are gone. The cursor's job now is the swirl and colour split the gallery
 * teasers answer it with, which is the one gesture the whole site shares.
 */
function IntroCube({ visible }: {
  /** False once the intro is dismissed; tears the stream down. */
  visible: boolean;
}) {
  const texture = useReelTexture(visible);

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 z-0"
      style={{
        opacity: texture ? 1 : 0,
        transition: "opacity 1.1s ease 120ms",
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
        <Reel texture={texture} />
      </Canvas>
    </div>
  );
}

// Memoised because the landing re-renders on every frame the typewriter
// advances, and without this each of those renders reconciled the whole 3D
// scene again — sixty times a second, for a prop that changes once a visit.
export default memo(IntroCube);
