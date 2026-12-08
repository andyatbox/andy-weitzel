// The AW logo animation: geometry, timeline and a signed-distance rasteriser.
//
// Everything is drawn from signed distance fields, so one renderer covers the
// whole film: the build (polygons moving), the scale-up (the same polygons,
// bigger) and the liquid fill (a smooth union between neighbouring stripes,
// clamped to the parallelogram). Edges are antialiased from the field itself;
// every fill is pure black on pure white.

export const WIDTH = 1920;
export const HEIGHT = 1080;
export const FPS = 60;

// ---------------------------------------------------------------------------
// Geometry. Taken from the storyboard PDF (AW-storyboard.pdf, page 4), whose
// pages are 1920x1080pt, in px with the origin at the centre of the frame.
// The storyboard's gaps are a little wider than components/LogoMark.tsx's
// (pitch 172.0 vs 162.2 at page-3 size), and the brief says to follow it.

const KS = 284.534 / 893.218; // stripe lean: dx per dy (to the right going down)
const CS = 279.281 / 893.218; // the parallelogram's sides lean the other way
const YT = -446.609; // top of the mark
const YB = 446.609; // bottom of the mark
const SW = 281.907; // a stripe's horizontal width
const PITCH = 461.481; // stripe to stripe
const X0 = -921.648; // band 0's left edge at YB
const NRM = Math.hypot(1, KS);
const GAP = (PITCH - SW) / NRM; // a gap's width, measured square to it
const S_SMALL = 332.829 / 893.218; // page 3's size as a share of page 4's
const Y_NOTCH = YB - PITCH / (KS + CS); // where the parallelogram's side meets band 1

// x of band j's left edge at height y; a point in a band is (u, y), u 0..1 across.
const bandX = (j, y) => X0 + j * PITCH - KS * (YB - y);

// The parallelogram (page 5).
const P_POLY = [X0, YB, X0 + CS * (YB - YT), YT, -X0, YT, -X0 - CS * (YB - YT), YB];

// The five shapes. Each one is its own stripe (a band), cut at each end by a
// line at a fixed angle: the mark's top or bottom edge, or a side of the
// parallelogram. Those cuts are all that ever moves, and they move only along
// the stripe, so every edge on screen keeps its angle the whole time and every
// move runs down a stripe's own line. Nothing slides sideways.
//
// A cut is a half-plane, n . p >= c, with n a unit normal pointing inside.
const NC = Math.hypot(1, CS);
const half = (nx, ny, c) => ({ nx, ny, c });
const CUT = {
  top: half(0, 1, YT),
  bottom: half(0, -1, -YB),
  pLeft: half(1 / NC, CS / NC, (X0 + CS * YB) / NC),
  pRight: half(-1 / NC, -CS / NC, (X0 - CS * YT) / NC),
};
// A band's two long sides. Moving along the stripe leaves these where they are.
const SIDES = [0, 1, 2, 3, 4].map((j) => [
  half(1 / NRM, -KS / NRM, bandX(j, 0) / NRM),
  half(-1 / NRM, KS / NRM, -(bandX(j, 0) + SW) / NRM),
]);

// `dir` -1 comes down its line from above the frame, +1 up it from below.
// `head` is the end that leads (and arrives first), `tail` the end that
// trails it. The order is the middle stripe, then the two either side of it,
// then the two triangles, and each pair is the other's 180-degree turn --
// same moment, opposite ends of the frame -- so whatever has arrived is
// centred by construction and nothing has to be moved to keep it there.
const SHAPES = [
  { band: 0, dir: -1, head: [CUT.bottom], tail: [CUT.pLeft] },
  { band: 1, dir: +1, head: [CUT.top, CUT.pLeft], tail: [CUT.bottom] },
  { band: 2, dir: -1, head: [CUT.bottom], tail: [CUT.top] },
  { band: 3, dir: -1, head: [CUT.bottom, CUT.pRight], tail: [CUT.top] },
  { band: 4, dir: +1, head: [CUT.top], tail: [CUT.pRight] },
];

// ---------------------------------------------------------------------------
// Timing (seconds). The film runs forward to the pill, holds, and then plays
// the same timeline backwards to an empty frame.

export const TL = {
  // Each shape first appears as a drop, growing from nothing where it sits:
  // the middle stripe, then the pair either side of it, then the triangles.
  grows: [0.34, 0.22, 0.1, 0.22, 0.34],
  growDur: 0.16,
  // ... and pours along its line into place the moment it is full: never a
  // still circle. The pour starts this long before the drop finishes growing,
  // so the head is already pulling out as the circle completes -- and, the
  // film running backwards, the line is still drawing in as it shrinks away.
  pourLead: 0.06,
  scaleStart: 2.4, // after a 1s hold on the built mark (page 3)
  scaleDur: 0.9,
  liquidStart: 4.0, // after a 0.7s hold at full size (page 4)
  liquidDur: 1.0, // the fronts are all out by 0.95s
  pHold: 0.16, // the parallelogram (page 5), only a beat
  straightenDur: 0.15, // its sides snap up: a 16:9 rectangle
  rectBeat: 0.044,
  pillDur: 0.45, // its corners round off into a pill
  // The pill, held long. On the site this is only a fallback: the landing
  // holds the pill for as long as the reel inside it runs (CUES.holdStart).
  hold: 5.8,
  tail: 0.018, // white at the very end
};
// Everything worked out from TL (and P, below) is recomputed by retime(), so
// the browser page can change a number and see the film follow it. The
// exports are live bindings: an importer always reads the current values.
let SOLID_START, STRAIGHTEN_START, PILL_START, FWD_END, REV_START;
let STARTS; // when each shape starts to pour: as its drop fills (TL.pourLead)
export let DURATION, FRAMES, CUES;


/** Where on the forward timeline the film is at time t. */
export function forwardTime(t) {
  if (t <= FWD_END) return t;
  if (t <= REV_START) return FWD_END;
  return Math.max(0, FWD_END - (t - REV_START));
}

// The build's character, in page-4 px from the centre where it is a length
// (all of the build happens at page-3 size). Change these and call retime().
export const P = {
  // Where the drops sit: at page-3 size, 1180 is 100px in from the top or
  // bottom of the frame.
  yDrop: 1180,
  // A travelling end is rounded: a liquid front as round as the stripe is
  // wide (all but: a full half-circle would leave the rounding nothing to be
  // the outline of). It sets square as it lands. A drop is both ends at once.
  endRound: 0.99,
  // Each shape is thrown in like a stream: its leading drop rides the head's
  // spring, the body behind it a softer one, so on the fast part of the entry
  // the stroke stretches, necks and parts, and as the drop lands the body
  // runs back into it. The break closes the way the gaps do in the liquid
  // fill: the two facing ends reach toward each other and run together.
  dropLen: 420, // the drop's length (in y, as all of these)
  overlap: 140, // the body runs this far into the drop at rest: no seam
  meniscus: 0.9, // how far the meniscus reaches across the break, in stripe widths
  // The springs: stiffness (omega) and damping (zeta, 1 = no overshoot).
  headOmega: 15.9,
  headZeta: 0.65,
  bodyOmega: 13,
  bodyZeta: 0.75,
};
let R_END, L_DROP, OVERLAP, K_DROP;

// ---------------------------------------------------------------------------
// Easing.

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smoothstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** CSS-style cubic-bezier(x1, y1, x2, y2). */
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dsx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    x = clamp01(x);
    let t = x;
    for (let i = 0; i < 8; i++) {
      const e = sx(t) - x;
      const d = dsx(t);
      if (Math.abs(e) < 1e-7) break;
      if (Math.abs(d) < 1e-6) break;
      t -= e / d;
    }
    // Bisection fallback for flat spots.
    if (Math.abs(sx(t) - x) > 1e-5) {
      let lo = 0, hi = 1;
      t = x;
      for (let i = 0; i < 40; i++) {
        if (sx(t) < x) lo = t;
        else hi = t;
        t = (lo + hi) / 2;
      }
    }
    return sy(t);
  };
}

// The elastic arrival: a damped spring released from rest, peaking about a
// quarter-second in; whatever residue is left after 0.7s is eased out so the
// shape is exactly still by 1s. Every shape overshoots along its own line
// (about 7%), where there is nothing to hit.
const OMEGA = 15.9;
function makeSpring(zeta, omega = OMEGA) {
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const e = Math.exp(-zeta * omega * t);
    const x = 1 - e * (Math.cos(wd * t) + ((zeta * omega) / wd) * Math.sin(wd * t));
    return 1 - (1 - x) * (1 - smoothstep(0.7, 1.0, t));
  };
}
let springLong, springBody; // the body's is the softer: it trails its drop

const tailEase = bezier(0.55, 0, 0.12, 1); // a shape's tail closing up
const growEase = bezier(0.3, 0, 0.15, 1); // a drop growing from nothing
const straightenEase = bezier(0.7, 0, 0.2, 1); // the parallelogram standing up
const pillEase = bezier(0.6, 0, 0.2, 1); // its corners rounding off
const scaleEase = bezier(0.75, 0, 0.22, 1); // page 3 to page 4
const frontEase = bezier(0.3, 0.1, 0.25, 1); // the liquid fronts: a quick bridge, a long settle

// ---------------------------------------------------------------------------
// Signed distance helpers. Polygons are flat arrays [x0, y0, x1, y1, ...].

function sdPoly(v, px, py) {
  const n = v.length >> 1;
  let d = Infinity;
  let s = 1;
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const vix = v[2 * i], viy = v[2 * i + 1];
    const ex = v[2 * j] - vix, ey = v[2 * j + 1] - viy;
    const wx = px - vix, wy = py - viy;
    const ee = ex * ex + ey * ey;
    let h = ee > 1e-12 ? (wx * ex + wy * ey) / ee : 0;
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    const bx = wx - ex * h, by = wy - ey * h;
    const dd = bx * bx + by * by;
    if (dd < d) d = dd;
    const c1 = py >= viy, c2 = py < v[2 * j + 1], c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

function bbox(v) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < v.length; i += 2) {
    x0 = Math.min(x0, v[i]); x1 = Math.max(x1, v[i]);
    y0 = Math.min(y0, v[i + 1]); y1 = Math.max(y1, v[i + 1]);
  }
  return [x0, y0, x1, y1];
}

function bboxDist(b, px, py) {
  const dx = Math.max(b[0] - px, 0, px - b[2]);
  const dy = Math.max(b[1] - py, 0, py - b[3]);
  return Math.hypot(dx, dy);
}

/** Polynomial smooth minimum; k is the blend radius (0 = a plain min). */
function smin(a, b, k) {
  if (k <= 1e-6) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return (a < b ? a : b) - h * h * k * 0.25;
}

function unionField(polys) {
  const boxes = polys.map(bbox);
  return (px, py) => {
    let d = Infinity;
    for (let i = 0; i < polys.length; i++) {
      if (bboxDist(boxes[i], px, py) >= Math.abs(d)) continue;
      const di = sdPoly(polys[i], px, py);
      if (di < d) d = di;
    }
    return d;
  };
}

// ---------------------------------------------------------------------------
// The build and the scale-up: five shapes, each travelling down its own line,
// drawn at a size about the centre of the frame.

/** A convex polygon cut by the half-plane nx*x + ny*y >= c. */
function clip(v, nx, ny, c) {
  const out = [];
  const n = v.length >> 1;
  for (let i = 0; i < n; i++) {
    const j = i + 1 === n ? 0 : i + 1;
    const ax = v[2 * i], ay = v[2 * i + 1], bx = v[2 * j], by = v[2 * j + 1];
    const da = nx * ax + ny * ay - c;
    const db = nx * bx + ny * by - c;
    if (da >= 0) out.push(ax, ay);
    if (da >= 0 !== db >= 0) {
      const t = da / (da - db);
      out.push(ax + (bx - ax) * t, ay + (by - ay) * t);
    }
  }
  return out;
}

// How far a cut's line moves along its normal when it is carried `delta`
// down the stripe (the stripe's direction is (KS, 1) per unit of y).
const along = (h) => h.nx * KS + h.ny;

// One end of a shape: its band, cut at that end only, with the end rounded to
// radius r. The rounding is done the usual way for a distance field -- shrink
// the region by r, take its distance, subtract r -- so the end's corners are
// circular arcs and its leading point still touches the cut's line. At r = 0
// it is exactly the band cut square.
const BIG = 20000;
const BOX = [-BIG, -BIG, BIG, -BIG, BIG, BIG, -BIG, BIG];
function endRegion(sides, cuts, delta, r) {
  let v = BOX;
  for (const h of sides) v = clip(v, h.nx, h.ny, h.c + r);
  for (const h of cuts) v = clip(v, h.nx, h.ny, h.c + delta * along(h) + r);
  return v;
}

/**
 * The shapes on screen at forward time f and size s, as a distance field in
 * screen px. A shape is its head end intersected with its tail end; each is
 * exact outside, so the intersection is a fair field for antialiasing.
 */
/**
 * How far to carry a set of cuts down the stripe so that, inset by r, the
 * region they leave ends exactly at the point (px, py): that end, rounded,
 * is then a half-circle about the point.
 */
function deltaTo(cuts, px, py, r) {
  const g = (d) => Math.min(...cuts.map((h) => h.nx * px + h.ny * py - h.c - d * along(h) - r));
  let lo = -6000, hi = 6000;
  const up = g(hi) > g(lo);
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (g(m) > 0 === up) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
}

// Each shape's drop: a point on its stripe's centre line near the edge it
// comes from, with the head and tail carried there, so that the shape is a
// circle as wide as the stripe, centred on that point.
let DROPS;
const dropsFor = (yDrop, r) =>
  SHAPES.map((sh) => {
    const y = sh.dir < 0 ? -yDrop : yDrop;
    const x = bandX(sh.band, y) + SW / 2;
    return { x, y, dh: deltaTo(sh.head, x, y, r), dt: deltaTo(sh.tail, x, y, r) };
  });

/** The build at forward time f and size s: each shape as polygons on screen. */
function buildParts(f, s) {
  const cx = WIDTH / 2, cy = HEIGHT / 2;
  const toScreen = (v) => v.map((c, i) => (i % 2 ? cy + s * c : cx + s * c));
  // A line in page-4 px, carried delta down its stripe, as a line on screen.
  const screenHalf = (h, delta) =>
    half(h.nx, h.ny, s * (h.c + delta * along(h)) + h.nx * cx + h.ny * cy);
  const parts = [];
  SHAPES.forEach((sh, i) => {
    const grow = growEase((f - TL.grows[i]) / TL.growDur);
    if (grow <= 1e-3) return; // not there yet
    const drop = DROPS[i];
    const tau = Math.max(0, f - STARTS[i]);
    // The head pulls out of the drop on the spring; the tail lets go of it later.
    const dh = drop.dh * (1 - springLong(tau));
    const dt = drop.dt * (1 - tailEase((tau - 0.1) / 0.75));
    // The head sets square as it lands, the tail as it closes up.
    const rh = R_END * (1 - smoothstep(0.1, 0.55, tau));
    const rt = R_END * (1 - smoothstep(0.42, 0.8, tau));
    const sides = SIDES[sh.band];
    // The break between drop and body. Its ends are square to the stripe, so
    // they round into true half-circles and the neck between them is an even
    // hourglass rather than a twist. They are only ever seen rounded: by the
    // time they set square the body has run into the drop and covers them.
    let split = null;
    if (tau < 0.6) {
      const hy0 = sh.dir < 0 ? YB : YT; // where the head comes to rest
      const yd = hy0 + dh + sh.dir * L_DROP; // the drop's back
      const db = drop.dh * (1 - springBody(tau));
      const yb = hy0 + sh.dir * (L_DROP - OVERLAP) + db; // the body's front
      const ra = R_END * (1 - smoothstep(0.25, 0.5, tau));
      // Distance along the stripe of its centre line at height y.
      const at = (y) => ((bandX(sh.band, y) + SW / 2) * KS + y) / NRM;
      const ux = KS / NRM, uy = 1 / NRM;
      split = {
        drop: toScreen(endRegion(sides, [half(-sh.dir * ux, -sh.dir * uy, -sh.dir * at(yd))], 0, ra)),
        body: toScreen(endRegion(sides, [half(sh.dir * ux, sh.dir * uy, sh.dir * at(yb))], 0, ra)),
        r: s * ra,
        k: s * K_DROP * (1 - smoothstep(0.35, 0.6, tau)),
      };
    }
    parts.push({
      index: i,
      head: toScreen(endRegion(sides, sh.head, dh, rh)),
      rh: s * rh,
      tail: toScreen(endRegion(sides, sh.tail, dt, rt)),
      rt: s * rt,
      split,
      // While the drop grows, the shape is drawn scaled about its centre.
      g: grow,
      gx: cx + s * drop.x,
      gy: cy + s * drop.y,
      // Every line the shape lies inside: the furthest of them from a point
      // is a lower bound on the shape's distance, cheap enough to skip it.
      lines: [
        ...sides.map((h) => screenHalf(h, 0)),
        ...sh.head.map((h) => screenHalf(h, dh)),
        ...sh.tail.map((h) => screenHalf(h, dt)),
      ],
    });
  });
  return parts;
}

function buildFieldOf(parts) {
  return (qx, qy) => {
    let d = Infinity;
    for (const p of parts) {
      // A field scaled by g about (gx, gy) is g times the field at the point
      // pulled back toward it; dd is the best so far in those unscaled terms.
      const g = p.g;
      const px = g < 1 ? p.gx + (qx - p.gx) / g : qx;
      const py = g < 1 ? p.gy + (qy - p.gy) / g : qy;
      const dd = d / g;
      let lb = -Infinity;
      for (const h of p.lines) {
        const v = h.c - h.nx * px - h.ny * py;
        if (v > lb) lb = v;
      }
      if (lb >= dd) continue;
      const a = p.head.length >= 6 ? sdPoly(p.head, px, py) - p.rh : Infinity;
      const b = p.tail.length >= 6 ? sdPoly(p.tail, px, py) - p.rt : Infinity;
      let v = a > b ? a : b;
      const sp = p.split;
      if (sp && v < dd) {
        const m = smin(sdPoly(sp.drop, px, py) - sp.r, sdPoly(sp.body, px, py) - sp.r, sp.k);
        if (m > v) v = m;
      }
      if (v * g < d) d = v * g;
    }
    return d;
  };
}

function markScale(f) {
  const p = scaleEase((f - TL.scaleStart) / TL.scaleDur);
  // Interpolated in log space, so the zoom reads as one even move.
  return S_SMALL * Math.pow(1 / S_SMALL, p);
}

// ---------------------------------------------------------------------------
// The liquid fill (page 4 to page 5). Each gap bridges at its middle -- the
// two stripes swell toward each other and touch -- and the bridge then runs
// up and down the gap and out through the parallelogram's edges.
//
// It is done on the stripes as whole bands, clipped by the parallelogram, which
// is what the mark is: P intersected with five bands. That makes every gap a
// plain parallel channel inside P, the two that taper at the ends included.
// Along a gap the smooth-union radius k ramps from GAP (no effect) to 2*GAP
// (closed) over LAMBDA, so each front is a half-ellipse LAMBDA long: with
// LAMBDA about GAP/2, a meniscus.

const LAMBDA = 0.55 * GAP;
const SOFT_MAX = 0.6 * LAMBDA;
const K_MAX = 2.4; // in GAPs
const A_MAX = 640; // how far a front runs (along the gap) by the end
const FRONT_DUR = 1.3;
const BANDS = [0, 1, 2, 3, 4].map((j) => {
  const y0 = YT - 400, y1 = YB + 400; // well past P, so no band end is near it
  return [bandX(j, y0), y0, bandX(j, y0) + SW, y0, bandX(j, y1) + SW, y1, bandX(j, y1), y1];
});
const BAND_BOXES = BANDS.map(bbox);
const GAP_FIELDS = [0, 1, 2, 3].map((j) => {
  // The gap's centre line where it crosses y = 0 ...
  const uc = X0 + j * PITCH + SW + (PITCH - SW) / 2 - KS * YB;
  // ... and the middle of the length of it inside P, which is where it bridges.
  const top = j === 0 ? Y_NOTCH : YT;
  const bottom = j === 3 ? -Y_NOTCH : YB;
  return {
    uc,
    y0: (top + bottom) / 2,
    t0: j * 0.13, // left to right
    // The upper and lower fronts run at slightly different speeds, as
    // liquid does (+ = the lower one leads).
    skew: [-0.04, 0.03, -0.03, 0.04][j],
  };
});

/** How far each gap's fronts have run at forward time f, and how soft they are. */
function liquidParams(f) {
  const tl = f - TL.liquidStart;
  const A = GAP_FIELDS.map((g) => A_MAX * frontEase((tl - g.t0) / FRONT_DUR));
  const SOFT = A.map((a) => SOFT_MAX * Math.tanh((0.5 * a) / SOFT_MAX));
  return { A, SOFT };
}

function liquidFieldOf({ A, SOFT }) {
  return (px, py) => {
    const x = px - WIDTH / 2;
    const y = py - HEIGHT / 2;
    const u0 = x - KS * y;
    let j = Math.round((u0 - GAP_FIELDS[0].uc) / PITCH);
    j = j < 0 ? 0 : j > 3 ? 3 : j;
    const G = GAP_FIELDS[j];
    const along = ((u0 - G.uc) * KS) / NRM + NRM * (y - G.y0);
    // A soft |along|, so the two swellings are round bumps that meet
    // rounded rather than pointed. Its softness grows with the front, so
    // the first swelling is as round as it is tall instead of a long flat
    // shoulder. And a skew that is smooth through the middle.
    const c = SOFT[j];
    const dist = Math.sqrt(along * along + c * c) - c;
    const a = A[j] * (1 + (G.skew * along) / Math.sqrt(along * along + LAMBDA * LAMBDA));
    let k = GAP * (1 + (a - dist) / LAMBDA);
    k = k < 0 ? 0 : k > K_MAX * GAP ? K_MAX * GAP : k;

    let m = smin(sdPoly(BANDS[j], x, y), sdPoly(BANDS[j + 1], x, y), k);
    for (let i = 0; i < 5; i++) {
      if (i === j || i === j + 1) continue;
      if (bboxDist(BAND_BOXES[i], x, y) >= Math.abs(m)) continue;
      const di = sdPoly(BANDS[i], x, y);
      if (di < m) m = di;
    }
    const dP = sdPoly(P_POLY, x, y);
    return m > dP ? m : dP;
  };
}

// ---------------------------------------------------------------------------
// What is on screen at forward time f: a distance field in screen px, and a
// bound on how fast it can change (for skipping uniform tiles safely).

// After the parallelogram: its sides stand up, straightening it into a 16:9
// rectangle of the same height, and then its corners round off into a pill.
// Throughout, it is the shape whose middle (at y = 0) runs from -a to a and
// whose sides lean by sh: the parallelogram is a = its half-width there and
// sh = CS, the rectangle sh = 0 and a = 16:9 of its height, halved.
const A_P = -(X0 + CS * YB);
const A_RECT = ((YB - YT) * 16) / 9 / 2;
// The 16:9 rectangle (and so the pill's bounding box) as a share of the
// frame, centred in it: the landing fits the reel's own frame to exactly
// this, so the whole picture is seen inside the pill and none of it is lost
// off the top and bottom.
export const RECT_SHARE = { x: (2 * A_RECT) / WIDTH, y: (YB - YT) / HEIGHT };
function solidScene(f) {
  const ox = WIDTH / 2, oy = HEIGHT / 2;
  if (f < PILL_START) {
    const p = straightenEase((f - STRAIGHTEN_START) / TL.straightenDur);
    const a = A_P + (A_RECT - A_P) * p;
    const sh = CS * (1 - p);
    const v = [-a - sh * YB, YB, -a - sh * YT, YT, a - sh * YT, YT, a - sh * YB, YB];
    return { kind: "poly", poly: v.map((c, i) => c + (i % 2 ? oy : ox)) };
  }
  // A rounded box, its corners' radius growing to half its height.
  const r = YB * pillEase((f - PILL_START) / TL.pillDur);
  return { kind: "pill", cx: ox, cy: oy, bx: A_RECT - r, by: YB - r, r };
}

function pillFieldOf({ cx, cy, bx, by, r }) {
  return (px, py) => {
    const qx = Math.abs(px - cx) - bx, qy = Math.abs(py - cy) - by;
    const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
    return outside + Math.min(Math.max(qx, qy), 0) - r;
  };
}

/**
 * What is on screen at time t, as data: the one description both this file's
 * rasteriser and the browser's shader (web/) draw from. Lengths are in frame
 * px, on a WIDTH x HEIGHT frame.
 *
 *   build   parts: per shape, its head, tail and (while it is in two) drop and
 *           body polygons, their rounding, and a scale g about (gx, gy)
 *   liquid  A, SOFT: each gap's front, over the constants in LIQUID
 *   poly    poly: the parallelogram on its way to the rectangle
 *   pill    cx, cy, bx, by, r: a rounded box
 */
export function frameScene(t) {
  const f = forwardTime(t);
  if (f >= SOLID_START) return solidScene(f);
  if (f > TL.liquidStart) return { kind: "liquid", ...liquidParams(f) };
  return { kind: "build", parts: buildParts(f, markScale(f)) };
}

/** A frame's distance field, and a bound on how fast it can change. */
export function frameField(t) {
  const sc = frameScene(t);
  if (sc.kind === "poly") return { field: unionField([sc.poly]), lip: 1 };
  if (sc.kind === "pill") return { field: pillFieldOf(sc), lip: 1 };
  if (sc.kind === "liquid") return { field: liquidFieldOf(sc), lip: 2.5 };
  return { field: buildFieldOf(sc.parts), lip: 1 };
}

// The liquid fill's constants, for the shader. Its coordinates are centred.
export const LIQUID = { BANDS, P_POLY, GAP_FIELDS, LAMBDA, GAP, K_MAX, KS, NRM, PITCH };

/** Recompute everything derived from TL and P. Call after changing either. */
export function retime() {
  STARTS = TL.grows.map((g) => g + Math.max(0, TL.growDur - TL.pourLead));
  SOLID_START = TL.liquidStart + TL.liquidDur;
  STRAIGHTEN_START = SOLID_START + TL.pHold;
  PILL_START = STRAIGHTEN_START + TL.straightenDur + TL.rectBeat;
  FWD_END = PILL_START + TL.pillDur;
  REV_START = FWD_END + TL.hold;
  DURATION = REV_START + FWD_END + TL.tail;
  FRAMES = Math.round(DURATION * FPS);
  // The moments the site's landing listens for (components/AgentIntro reads
  // these directly, as it draws the film live): the reel behind the mark
  // shows while the mark is large -- it opens up as the mark scales up from
  // page 3's size, and closes over the reel as the mark, running backwards,
  // scales back down to it. `fade` is how long each of those takes, the
  // scale's own duration, so the reel arrives and leaves with the move.
  // `holdStart` / `holdEnd` bound the pill's hold: the landing stretches it
  // to the reel's own length (TL.hold is only what it falls back to), and
  // nothing changes on screen inside it, so it can wait there for as long as
  // it likes and pick up again at `holdEnd`.
  const scaleEnd = TL.scaleStart + TL.scaleDur;
  CUES = {
    reelOn: TL.scaleStart,
    reelOff: REV_START + (FWD_END - scaleEnd),
    fade: TL.scaleDur,
    holdStart: FWD_END,
    holdEnd: REV_START,
    duration: DURATION,
  };
  R_END = (P.endRound * (SW / NRM)) / 2;
  L_DROP = P.dropLen;
  OVERLAP = P.overlap;
  K_DROP = P.meniscus * (SW / NRM);
  springLong = makeSpring(P.headZeta, P.headOmega);
  springBody = makeSpring(P.bodyZeta, P.bodyOmega);
  DROPS = dropsFor(P.yDrop, R_END);
}
retime();

// ---------------------------------------------------------------------------
// Rasterise: 8px tiles; a tile whose centre is far enough from the edge is
// filled flat, the rest get 2x2 samples per pixel with the edge antialiased
// from the field and its own gradient. Coverage is blended in linear light.

const TILE = 8;
const LUT = new Uint8Array(1025);
for (let i = 0; i <= 1024; i++) LUT[i] = Math.round(255 * Math.pow(1 - i / 1024, 1 / 2.2));

export function renderFrame(t, out = new Uint8Array(WIDTH * HEIGHT)) {
  const { field, lip } = frameField(t);
  const thr = lip * (TILE * Math.SQRT1_2 + 1) + 1;
  for (let ty = 0; ty < HEIGHT; ty += TILE) {
    for (let tx = 0; tx < WIDTH; tx += TILE) {
      const dc = field(tx + TILE / 2, ty + TILE / 2);
      if (dc > thr || dc < -thr) {
        const v = dc > 0 ? 255 : 0;
        for (let y = ty; y < ty + TILE; y++) out.fill(v, y * WIDTH + tx, y * WIDTH + tx + TILE);
        continue;
      }
      for (let y = ty; y < ty + TILE; y++) {
        for (let x = tx; x < tx + TILE; x++) {
          const cx = x + 0.5, cy = y + 0.5;
          const d00 = field(cx - 0.25, cy - 0.25);
          const d10 = field(cx + 0.25, cy - 0.25);
          const d01 = field(cx - 0.25, cy + 0.25);
          const d11 = field(cx + 0.25, cy + 0.25);
          const d = (d00 + d10 + d01 + d11) * 0.25;
          const gxv = d10 - d00 + d11 - d01;
          const gyv = d01 - d00 + d11 - d10;
          let gm = Math.hypot(gxv, gyv);
          gm = gm < 0.2 ? 0.2 : gm > 3 ? 3 : gm;
          let cov = 0.5 - d / gm;
          cov = cov < 0 ? 0 : cov > 1 ? 1 : cov;
          out[y * WIDTH + x] = LUT[Math.round(cov * 1024)];
        }
      }
    }
  }
  return out;
}
