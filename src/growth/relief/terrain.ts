import { drainage, weather } from "./water";
export type Recipe = {
  seed: number;
  radius: number;
  rise: number;
  fracture: number;
  erosion: number;
  angle: number;
};
export const city: Recipe = {
  seed: 1729,
  radius: 174,
  rise: 188,
  fracture: 1,
  erosion: 1,
  angle: 0,
};
export const sacred: Recipe = { ...city, radius: 612, rise: 595.35 };
export const clamp = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const { hypot, cos, sin, sqrt, abs, exp, pow, max, min } = Math;
export function field(seed: number) {
  function h(x: number, y: number) {
    let n =
      Math.imul(x, 73856093) ^
      Math.imul(y, 19349663) ^
      Math.imul(seed, 1376312589);
    n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
    n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
    return ((n ^ (n >>> 16)) >>> 0) / 2147483648 - 1;
  }
  return (x: number, y: number) => {
    const a = Math.floor(x),
      b = Math.floor(y),
      u = ease(x - a),
      v = ease(y - b);
    return (
      (1 - v) * (h(a, b) * (1 - u) + h(a + 1, b) * u) +
      v * (h(a, b + 1) * (1 - u) + h(a + 1, b + 1) * u)
    );
  };
}
// Sparse watershed divides in a 348 m reference footprint. x east, y north, relief fraction, half width.
type Knot = [number, number, number, number];
export const ridges: Knot[][] = [
  [
    [-143, 32, 0.04, 22],
    [-107, 39, 0.19, 34],
    [-83, 53, 0.3, 36],
    [-65, 47, 0.46, 46],
    [-37, 36, 0.43, 47],
    [-8, 27, 0.68, 57],
    [14, 17, 0.83, 60],
    [39, 29, 0.59, 53],
    [67, 54, 0.47, 43],
    [95, 66, 0.31, 34],
    [138, 80, 0.01, 24],
  ],
  [
    [-9, 23, 0.63, 55],
    [-27, -3, 0.57, 56],
    [-50, -17, 0.41, 47],
    [-74, -42, 0.43, 41],
    [-111, -61, 0.24, 35],
    [-137, -90, 0.01, 21],
  ],
  [
    [17, 11, 0.76, 52],
    [38, -12, 0.57, 49],
    [52, -39, 0.49, 42],
    [60, -64, 0.31, 33],
    [93, -92, 0.19, 27],
    [106, -130, 0.01, 21],
  ],
  [
    [-16, 34, 0.55, 48],
    [-13, 75, 0.4, 38],
    [-30, 97, 0.31, 32],
    [-33, 133, 0.1, 27],
    [-9, 166, 0, 17],
  ],
  [
    [-49, -19, 0.39, 38],
    [-47, -63, 0.29, 30],
    [-57, -95, 0.23, 27],
    [-48, -149, 0.01, 24],
  ],
  [
    [-26, -35, 0.31, 36],
    [-13, -62, 0.248, 31],
    [-21, -87, 0.131, 27],
    [-9, -133, 0.004, 22],
  ],
  [
    [51, -29, 0.46, 40],
    [94, -32, 0.3, 38],
    [125, -8, 0.19, 26],
    [164, 0, 0, 19],
  ],
  [
    [-78, 49, 0.3, 42],
    [-110, 81, 0.17, 21],
    [-112, 112, 0, 18],
  ],
];
// Intrusive granite cores. Plan dimensions, strike, crest height and profile exponent.
const cores = [
  [12, 16, 39, 30, -0.54, 1, 0.54],
  [-14, 28, 19, 17, -0.6, 0.846, 0.42],
  [32, 23, 17, 13, 0.41, 0.898, 0.39],
  [-61, 42, 22, 23, 0.81, 0.686, 0.69],
  [-85, 29, 11, 16, 0.55, 0.51, 0.33],
  [-52, 65, 10, 19, 0.42, 0.49, 0.36],
  [-33, -10, 25, 15, 0.72, 0.671, 0.34],
  [-65, -40, 17, 24, -0.76, 0.473, 0.77],
  [-76, -47, 10, 15, -0.65, 0.517, 0.46],
  [58, 48, 27, 13, 0.63, 0.65, 0.32],
  [85, 37, 17, 9, 0.66, 0.54, 0.36],
  [46, -16, 19, 32, -0.43, 0.661, 0.72],
  [57, -50, 25, 15, -0.77, 0.51, 0.68],
  [85, -47, 13, 9, -0.35, 0.391, 0.43],
  [-21, -51, 16, 18, -0.36, 0.325, 0.69],
  [9, 83, 17, 19, 0.48, 0.436, 0.5],
  [-30, 94, 11, 19, -0.7, 0.412, 0.58],
].map(([x, y, a, b, t, h, p]) => ({ x, y, a, b, c: cos(t), s: sin(t), h, p }));
const spine = ridges.flatMap((line) =>
  line.slice(1).map(([x, y, h, w], i) => {
    const [ax, ay, ah, aw] = line[i],
      u = x - ax,
      v = y - ay;
    return {
      ax,
      ay,
      ah,
      aw,
      u,
      v,
      dh: h - ah,
      dw: w - aw,
      inv: 1 / (u * u + v * v),
    };
  }),
);
function merge(a: number, b: number, width: number) {
  width = min(a, b, width);
  if (width <= 0) return max(a, b);
  const k = max(0, width - abs(a - b));
  return max(a, b) + (k * k) / (4 * width);
}
function joint(a: number, d: number) {
  const t = a / d;
  return abs(t - Math.round(t)) * d;
}
export function generate(q: Recipe, n = 385, passes = 9) {
  if (n < 33 || n > 1025 || n % 2 !== 1 || q.radius <= 0 || q.rise <= 0)
    throw Error("地形范围错误");
  const F = field(q.seed),
    dx = (q.radius * 2) / (n - 1),
    length = n * n;
  const z = new Float32Array(length),
    weak = z.slice(),
    rock = z.slice(),
    grain = z.slice();
  const c = cos((q.angle * Math.PI) / 180),
    s = sin((q.angle * Math.PI) / 180);
  let top = 0;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i,
        X = 174 * ((i * 2) / (n - 1) - 1),
        Y = 174 * ((j * 2) / (n - 1) - 1),
        r = hypot(X, Y);
      if (r >= 174) continue;
      const xx = X * c + Y * s,
        yy = Y * c - X * s;
      const x =
        xx +
        5.5 * F(xx / 36, yy / 47) +
        1.62 * F(xx / 12, yy / 11) +
        0.27 * F(xx / 4, yy / 4);
      const y =
        yy +
        6 * F(153 + xx / 48, yy / 31) +
        1.68 * F(81 + xx / 14, yy / 11) +
        0.26 * F(81 + xx / 3, yy / 4);
      const toe = 135 + 18 * F(x / 43, y / 53) + 13 * F(x / 22, y / 34);
      let mass = 0.174 * max(0, 1 - (r / toe) ** 1.58) ** 1.3;
      for (const b of spine) {
        const rx = x - b.ax,
          ry = y - b.ay,
          t = clamp((rx * b.u + ry * b.v) * b.inv);
        const w = b.aw + b.dw * t,
          d = ((rx - b.u * t) ** 2 + (ry - b.v * t) ** 2) / (w * w);
        if (d > 1.05) continue;
        const shoulder = (b.ah + b.dh * t) * pow(max(0, 1 - d), 1.6);
        mass = merge(mass, shoulder, 0.052);
      }
      const u = 0.844 * xx + 0.536 * yy,
        v = -0.536 * xx + 0.844 * yy;
      const l = F(u / 18, v / 6),
        m = F(u / 8 + 89, v / 21);
      const j1 = joint(v + 2.7 * l + 2 * F(x / 37, y / 31), 14.7),
        j2 = joint(0.94 * u - 0.23 * v + 2.3 * m, 23.4);
      const f1 = exp((-j1 * j1) / 2.7),
        f2 = exp((-j2 * j2) / 4.4),
        j3 = joint(v + 0.17 * u + 0.43 * F(u / 6, v / 5), 4.8);
      const faults = 0.57 * f1 + 0.39 * f2 + 0.18 * exp((-j3 * j3) / 0.59);
      weak[k] = clamp(0.08 + 0.66 * faults + 0.25 * (0.5 + 0.5 * l) + 0.12 * m);
      let body = merge(
        mass,
        0.7 * max(0, 1 - ((x - 12) / 82) ** 2 - ((y - 16) / 68) ** 2) ** 1.25,
        0.048,
      );
      for (const p of cores) {
        const a = ((x - p.x) * p.c + (y - p.y) * p.s) / p.a,
          b = ((y - p.y) * p.c - (x - p.x) * p.s) / p.b;
        const dist =
          max(
            abs(a + 0.14 * b),
            abs(b - 0.08 * a),
            0.62 * abs(a - b),
            0.69 * abs(a + b),
          ) **
          (2.4 + 1.45 * p.c);
        if (dist >= 1) continue;
        const bevel =
          1 -
          0.16 * max(0, a + 0.27 * b - 0.22) -
          0.088 * max(0, -b - 0.5 * a - 0.13);
        body = merge(body, p.h * bevel * pow(1 - dist, p.p), 0.042);
      }
      const blend = ease((body - 0.06) / 0.42);
      const raw =
        0.58 * F(u / 13, v / 5.7) +
        0.25 * F(u / 5.8, v / 2.4) +
        0.12 * F(u / 2.9, v / 1.2) +
        0.05 * F(u / 0.98, v / 0.72);
      const cracks = (0.004 + 0.091 * blend) * faults ** 2;
      const cut =
        q.fracture * (cracks - (0.008 + 0.016 * blend) * raw - 0.017 * l);
      // Resistive shoulders separated by weaker zones. A compact summit has a gently tilted crown.
      const crown = ease((body - 0.922) / 0.048);
      const H = body - cut * ease(body / 0.21) * (1 - 0.97 * crown);
      const lip = 0.01 * ease(body / 0.13) * F(u / 36 + 14, v / 23);
      const crest =
        0.9935 -
        0.00017 * (xx - 11) -
        0.00037 * (yy - 16) +
        0.0018 * F(xx / 9, yy / 9);
      // Differential retreat between resistant bands with variable dip and thickness.
      const level =
        H + lip + 0.062 * F(u / 52, v / 48) + 0.00133 * v - 0.00042 * u;
      let shelf = 0;
      for (const [h, w] of [
        [0.112, 0.043],
        [0.218, 0.054],
        [0.367, 0.071],
        [0.475, 0.036],
        [0.628, 0.074],
        [0.799, 0.043],
      ]) {
        const d = (level - h) / w;
        if (abs(d) < 1)
          shelf -=
            d *
            w *
            (1 - d ** 4) ** 2 *
            0.94 *
            ease(0.63 + 1.45 * F(u / 36 + 71 * h, v / 38 - 18 * h));
      }
      const fin =
        0.049 *
        ease((body - 0.69) / 0.22) *
        max(0, 1 - ((x - 23) / 11) ** 2 - ((y - 11) / 14) ** 2) ** 0.71;
      const base =
        (H + lip + shelf * ease(body / 0.18)) * (1 - crown) +
        crest * crown +
        fin;
      const fade =
        ease((174 - r + 8 * F(xx / 25, yy / 29)) / 49) * ease((174 - r) / 23);
      z[k] = max(0, base) * fade;
      top = max(top, z[k]);
      rock[k] = clamp(0.26 + blend * 0.46 - weak[k] * 0.35 + 0.23 * raw);
      grain[k] = raw;
    }
  for (let i = 0; i < length; i++) z[i] *= q.rise / top;
  const initial = z.slice();
  const { soil, eroded, exportVolume, creepVolume } = weather(
    z,
    n,
    dx,
    weak,
    q.erosion,
    passes,
  );
  const water = drainage(z, n, dx);
  const slope = z.slice(),
    trees = z.slice(),
    wet = z.slice();
  let summit = 0,
    loss = 0;
  for (let k = 0; k < length; k++) {
    if (z[k] > z[summit]) summit = k;
    loss += initial[k] - z[k];
    if (z[k] <= 0.001) {
      slope[k] = wet[k] = trees[k] = 0;
      continue;
    }
    const gx = (z[k + 1] - z[k - 1]) / (2 * dx),
      gy = (z[k + n] - z[k - n]) / (2 * dx);
    const d = hypot(gx, gy),
      concave = (z[k + 1] + z[k - 1] + z[k + n] + z[k - n] - 4 * z[k]) / dx;
    slope[k] = (Math.atan(d) * 180) / Math.PI;
    wet[k] = clamp(
      0.125 * Math.log1p(water.area[k] / (dx * dx)) +
        0.16 * concave +
        (0.16 * gy) / (1 + d),
    );
    const earth = clamp(
      0.47 +
        0.16 * concave +
        (0.47 * soil[k]) / dx -
        0.35 * rock[k] +
        0.5 * wet[k],
    );
    trees[k] =
      ease((1.38 - d) / 0.87) *
      earth *
      ease(z[k] / 2) *
      (1 - 0.72 * ease((z[k] / q.rise - 0.62) / 0.31)) *
      (1 - ease((water.area[k] - 550) / 480));
  }
  const balance = abs(loss * dx * dx - exportVolume);
  return {
    n,
    q,
    dx,
    z,
    initial,
    weak,
    rock,
    grain,
    soil,
    eroded,
    slope,
    wet,
    trees,
    water,
    summit,
    exportVolume,
    creepVolume,
    balance,
  };
}
export type Massif = ReturnType<typeof generate>;
