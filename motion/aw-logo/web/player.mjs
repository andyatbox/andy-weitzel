// The AW logo film, drawn live in WebGL2 from the same scene the MP4 is
// rendered from (../scene.mjs). Each frame, scene.mjs describes what is on
// screen as data -- polygons, roundings, the liquid's fronts -- and a fragment
// shader turns that description into the same signed distance field the
// Node renderer rasterises, so the two agree edge for edge and this one is
// sharp at any size.
//
//   const player = createPlayer(canvas, { ink: "#000", paper: "#fff" });
//   player.draw(seconds);
//   player.dispose(); // when the canvas goes away
//
// The film's 1920x1080 frame is fitted inside the canvas ("contain") and
// centred; outside it the canvas is paper.

import { frameScene, LIQUID, WIDTH, HEIGHT } from "../scene.mjs";

// The data texture: one row per build shape, one for the liquid, one for the
// solid. A texel holds two vertices; a polygon gets four texels (eight
// vertices, which is more than clipping ever leaves).
const ROW_W = 20;
const ROWS = 7;
const MAX_VERTS = 8;
const ROW_LIQUID = 5;
const ROW_SOLID = 6;

const f3 = (x) => x.toFixed(6);

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D uData;
uniform int uKind;       // 0 build, 1 liquid, 2 poly, 3 pill
uniform vec2 uOffset;    // the frame's top-left, in device px from the canvas's
uniform float uScale;    // frame px per device px
uniform float uCanvasH;  // device px
uniform vec3 uInk;       // linear light
uniform vec3 uPaper;
out vec4 outColor;

const float KS = ${f3(LIQUID.KS)};
const float NRM = ${f3(LIQUID.NRM)};
const float PITCH = ${f3(LIQUID.PITCH)};
const float GAP = ${f3(LIQUID.GAP)};
const float LAMBDA = ${f3(LIQUID.LAMBDA)};
const float K_MAX = ${f3(LIQUID.K_MAX)};
const vec2 CENTRE = vec2(${f3(WIDTH / 2)}, ${f3(HEIGHT / 2)});
const float BIG = 1e20;

vec4 T(int x, int y) { return texelFetch(uData, ivec2(x, y), 0); }
vec2 V(int row, int start, int i) {
  vec4 t = T(start + i / 2, row);
  return (i % 2 == 0) ? t.xy : t.zw;
}

// Signed distance to a polygon of n vertices stored from texel start of row.
float sdPoly(int row, int start, int n, vec2 p) {
  float d = BIG;
  float s = 1.0;
  vec2 vj = V(row, start, n - 1);
  for (int i = 0; i < ${MAX_VERTS}; i++) {
    if (i >= n) break;
    vec2 vi = V(row, start, i);
    vec2 e = vj - vi;
    vec2 w = p - vi;
    float ee = dot(e, e);
    float h = ee > 1e-12 ? clamp(dot(w, e) / ee, 0.0, 1.0) : 0.0;
    vec2 b = w - e * h;
    d = min(d, dot(b, b));
    bool c1 = p.y >= vi.y, c2 = p.y < vj.y, c3 = e.x * w.y > e.y * w.x;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    vj = vi;
  }
  return s * sqrt(d);
}

float smin(float a, float b, float k) {
  if (k <= 1e-6) return min(a, b);
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

// The build: per shape, head and tail intersected, the break between drop and
// body closed with a smooth union, the whole scaled about the drop's centre.
float buildField(vec2 q) {
  float d = BIG;
  for (int i = 0; i < 5; i++) {
    vec4 a = T(0, i);
    if (a.x < 0.5) continue;
    float g = a.y;
    vec2 p = a.zw + (q - a.zw) / g;
    vec4 r = T(1, i);   // rh, rt, split on, split rounding
    vec4 n = T(2, i);   // k, head n, tail n, drop n
    vec4 n2 = T(3, i);  // body n
    float hd = n.y >= 3.0 ? sdPoly(i, 4, int(n.y), p) - r.x : BIG;
    float tl = n.z >= 3.0 ? sdPoly(i, 8, int(n.z), p) - r.y : BIG;
    float v = max(hd, tl);
    if (r.z > 0.5) {
      float m = smin(sdPoly(i, 12, int(n.w), p) - r.w, sdPoly(i, 16, int(n2.x), p) - r.w, n.x);
      v = max(v, m);
    }
    d = min(d, v * g);
  }
  return d;
}

float band(int i, vec2 p) { return sdPoly(${ROW_LIQUID}, 2 * i, 4, p); }

// The liquid fill: see liquidFieldOf in scene.mjs, line for line.
float liquidField(vec2 q) {
  vec2 p = q - CENTRE;
  float u0 = p.x - KS * p.y;
  float uc0 = T(12, ${ROW_LIQUID}).x;
  int j = int(clamp(floor((u0 - uc0) / PITCH + 0.5), 0.0, 3.0));
  vec4 G = T(12 + j, ${ROW_LIQUID});
  float A = T(16, ${ROW_LIQUID})[j];
  float soft = T(17, ${ROW_LIQUID})[j];
  float along = ((u0 - G.x) * KS) / NRM + NRM * (p.y - G.y);
  float dist = sqrt(along * along + soft * soft) - soft;
  float a = A * (1.0 + (G.z * along) / sqrt(along * along + LAMBDA * LAMBDA));
  float k = clamp(GAP * (1.0 + (a - dist) / LAMBDA), 0.0, K_MAX * GAP);
  float m = smin(band(j, p), band(j + 1, p), k);
  for (int i = 0; i < 5; i++) {
    if (i == j || i == j + 1) continue;
    m = min(m, band(i, p));
  }
  float dP = sdPoly(${ROW_LIQUID}, 10, 4, p);
  return max(m, dP);
}

float pillField(vec2 p) {
  vec4 a = T(2, ${ROW_SOLID});
  float r = T(3, ${ROW_SOLID}).x;
  vec2 qq = abs(p - a.xy) - a.zw;
  return length(max(qq, 0.0)) + min(max(qq.x, qq.y), 0.0) - r;
}

void main() {
  vec2 q = vec2(gl_FragCoord.x - uOffset.x, uCanvasH - gl_FragCoord.y - uOffset.y) * uScale;
  float d;
  if (uKind == 0) d = buildField(q);
  else if (uKind == 1) d = liquidField(q);
  else if (uKind == 2) d = sdPoly(${ROW_SOLID}, 0, 4, q);
  else d = pillField(q);
  // Antialiased from the field's own gradient, as the rasteriser does it.
  float gm = length(vec2(dFdx(d), dFdy(d)));
  gm = clamp(gm, 0.2 * uScale, 3.0 * uScale);
  float cov = clamp(0.5 - d / gm, 0.0, 1.0);
  vec3 lin = mix(uPaper, uInk, cov);
  outColor = vec4(pow(lin, vec3(1.0 / 2.2)), 1.0);
}
`;

/** "#rrggbb" to linear light, the way the rasteriser blends (gamma 2.2). */
function linear(hex) {
  const n = parseInt(hex.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.pow(c / 255, 2.2));
}

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}

export function createPlayer(canvas, { ink = "#000000", paper = "#ffffff" } = {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl) throw new Error("WebGL2 is not available");
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "aPos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const U = (name) => gl.getUniformLocation(prog, name);
  const u = {
    data: U("uData"), kind: U("uKind"), offset: U("uOffset"), scale: U("uScale"),
    canvasH: U("uCanvasH"), ink: U("uInk"), paper: U("uPaper"),
  };
  gl.uniform1i(u.data, 0);

  const data = new Float32Array(ROW_W * ROWS * 4);
  const at = (row, texel) => (row * ROW_W + texel) * 4;
  const putPoly = (row, texel, v) => {
    if (v.length > MAX_VERTS * 2) throw new Error(`polygon of ${v.length / 2} vertices`);
    data.set(v, at(row, texel));
  };
  // The liquid's constants never change: bands, the parallelogram, the gaps.
  LIQUID.BANDS.forEach((b, i) => putPoly(ROW_LIQUID, 2 * i, b));
  putPoly(ROW_LIQUID, 10, LIQUID.P_POLY);
  LIQUID.GAP_FIELDS.forEach((g, j) => data.set([g.uc, g.y0, g.skew, 0], at(ROW_LIQUID, 12 + j)));

  const KIND = { build: 0, liquid: 1, poly: 2, pill: 3 };
  const colours = { ink: linear(ink), paper: linear(paper) };

  function pack(sc) {
    if (sc.kind === "build") {
      for (let i = 0; i < 5; i++) data.fill(0, at(i, 0), at(i, ROW_W));
      sc.parts.forEach((p) => {
        const i = p.index;
        const sp = p.split;
        data.set([1, p.g, p.gx, p.gy], at(i, 0));
        data.set([p.rh, p.rt, sp ? 1 : 0, sp ? sp.r : 0], at(i, 1));
        data.set([sp ? sp.k : 0, p.head.length / 2, p.tail.length / 2, sp ? sp.drop.length / 2 : 0], at(i, 2));
        data.set([sp ? sp.body.length / 2 : 0, 0, 0, 0], at(i, 3));
        putPoly(i, 4, p.head);
        putPoly(i, 8, p.tail);
        if (sp) {
          putPoly(i, 12, sp.drop);
          putPoly(i, 16, sp.body);
        }
      });
    } else if (sc.kind === "liquid") {
      data.set(sc.A, at(ROW_LIQUID, 16));
      data.set(sc.SOFT, at(ROW_LIQUID, 17));
    } else if (sc.kind === "poly") {
      putPoly(ROW_SOLID, 0, sc.poly);
    } else {
      data.set([sc.cx, sc.cy, sc.bx, sc.by], at(ROW_SOLID, 2));
      data.set([sc.r, 0, 0, 0], at(ROW_SOLID, 3));
    }
  }

  return {
    setColours({ ink: i, paper: p }) {
      if (i) colours.ink = linear(i);
      if (p) colours.paper = linear(p);
    },
    /** The frame's rectangle inside the canvas, in CSS px. */
    frameRect() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const k = Math.min(w / WIDTH, h / HEIGHT);
      return { x: (w - WIDTH * k) / 2, y: (h - HEIGHT * k) / 2, w: WIDTH * k, h: HEIGHT * k };
    },
    draw(t) {
      const dpr = window.devicePixelRatio || 1;
      const cw = Math.round(canvas.clientWidth * dpr), ch = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      gl.viewport(0, 0, cw, ch);
      const k = Math.min(cw / WIDTH, ch / HEIGHT); // device px per frame px
      const sc = frameScene(t);
      pack(sc);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ROW_W, ROWS, 0, gl.RGBA, gl.FLOAT, data);
      gl.uniform1i(u.kind, KIND[sc.kind]);
      gl.uniform2f(u.offset, (cw - WIDTH * k) / 2, (ch - HEIGHT * k) / 2);
      gl.uniform1f(u.scale, 1 / k);
      gl.uniform1f(u.canvasH, ch);
      gl.uniform3fv(u.ink, colours.ink);
      gl.uniform3fv(u.paper, colours.paper);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    /** Free what this player made. The context itself is left alive: a
     *  canvas hands the same context to whoever asks next, so losing it here
     *  would give a player made again on this canvas (React mounts effects
     *  twice in development) a dead one. It goes when the canvas does. */
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    },
  };
}
