import { field, generate, city } from "./relief/terrain";
export const W = 137,
  H = 109,
  N = W * H,
  S = 12;
export const X = (i: number) => i % W,
  Y = (i: number) => Math.floor(i / W),
  at = (x: number, y: number) => Math.round(y) * W + Math.round(x);
export const dist = (a: number, b: number) =>
  Math.hypot(X(a) - X(b), Y(a) - Y(b));
export const cells = Array.from({ length: N }, (_, i) => i);
export const inside = (x: number, y: number, m = 0) =>
  x >= m && x < W - m && y >= m && y < H - m;
export const near = [1, W, -1, -W, W + 1, W - 1, -W + 1, -W - 1];
export type Land = ReturnType<typeof landscape>;
export type Basin = "gorge" | "delta" | "foothill";
const { max, min, sin, cos, abs, hypot } = Math;
export function landscape(seed: number, basin: Basin, relief: number) {
  const noise = field(seed),
    f = seed % 61,
    low = basin === "delta",
    high = basin === "gorge";
  const mountain = generate(
    { ...city, seed, radius: 510, rise: relief, angle: seed % 360 },
    97,
    4,
  );
  const sample = (x: number, y: number, r: number) => {
    const a = Math.round(48 + (48 * x) / r),
      b = Math.round(48 + (48 * y) / r);
    return min(a, b) < 0 || max(a, b) > 96 ? 0 : mountain.z[b * 97 + a];
  };
  const z = new Float32Array(N),
    slope = z.slice(),
    bank = z.slice(),
    soil = z.slice(),
    timber = z.slice(),
    wet = z.slice(),
    water = new Uint8Array(N);
  const course = Array.from({ length: H }, (_, y) => {
    const center =
      W * (high ? 0.57 : low ? 0.51 : 0.61) +
      12 * sin(y * 0.061 + f) +
      4.5 * cos(y * 0.117 + f * 0.34) +
      1.7 * noise(y * 0.11, 2);
    const width =
      (low ? 4.3 : high ? 1.9 : 2.7) +
      1.4 * noise(y / 18, 5) +
      max(0, 34 - y) ** 1.35 * (low ? 0.145 : 0.043);
    return [center, width] as const;
  });
  for (const i of cells) {
    const x = X(i),
      y = Y(i),
      [r, w] = course[y],
      d = abs(x - r) - w;
    bank[i] = d;
    const stream = y * 0.06;
    water[i] = +(d < 0);
    // The river bed is lower than both banks, with a gently descending water surface.
    if (water[i]) {
      z[i] = stream;
      continue;
    }
    const fold = (x: number, y: number) =>
      max(0, noise(x / 21, y / 16) + 0.3) ** 2;
    const mass =
      sample(x - 17, y - 89, low ? 29 : high ? 65 : 51) +
      0.78 * sample(122 - x, 84 - y, low ? 28 : high ? 55 : 44) +
      0.48 * sample(10 - x, y - 6, high ? 56 : 36);
    const ripples =
      fold(x, y) * 0.04 * relief +
      noise(x / 12, y / 10) * 2.7 +
      noise(x / 4, y / 4) * 0.72;
    const ridge =
      relief *
      (low ? 0.035 : high ? 0.18 : 0.085) *
      max(0, (abs(x - r) - 23) / 55) ** 2;
    z[i] =
      stream +
      1.65 +
      d * 0.114 +
      min(1, d / 11) * max(0, 4 + ripples + mass + ridge);
  }
  for (const i of cells)
    if (!water[i]) {
      const x = X(i),
        y = Y(i);
      let g = 0;
      for (let k = 0; k < 8; k++) {
        const j = i + near[k];
        if (!inside(X(j), Y(j)) || water[j] || abs(x - X(j)) > 1) continue;
        g = max(g, abs(z[i] - z[j]) / S / (k < 4 ? 1 : Math.SQRT2));
      }
      slope[i] = g;
      wet[i] =
        max(0, 1 - bank[i] / 5) * max(0, 1 - (z[i] - y * 0.06 - 1.65) / 5);
      soil[i] =
        max(0, 1 - g * 3.5) *
        (0.32 + 0.68 * Math.exp(-((bank[i] - 10) ** 2) / 500)) *
        (1 - 0.8 * wet[i]) *
        (1 + 0.2 * noise(x / 10, y / 8));
      timber[i] = min(
        1,
        max(
          0,
          0.08 +
            z[i] / 80 +
            noise(x / 8, y / 9) * 0.58 +
            noise(x / 20, y / 25) * 0.3 -
            g * 0.45,
        ),
      );
    }
  // A crossing is a finite site with two buildable banks. Prefer a short channel and a mild approach.
  const crossings: number[] = [];
  for (const start of [12, 42, 77]) {
    let best = Infinity,
      row = start;
    for (let y = start; y < start + 23; y++) {
      const [x, w] = course[y],
        u = at(x - w - 2, y),
        v = at(x + w + 2, y);
      const score =
        w +
        3 * (slope[u] + slope[v]) +
        abs(y - start - 11) * 0.085 +
        abs(course[y - 1][0] - x);
      if (score < best) {
        best = score;
        row = y;
      }
    }
    crossings.push(row);
  }
  return {
    seed,
    basin,
    relief,
    z,
    slope,
    bank,
    water,
    wet,
    soil,
    timber,
    crossings,
    course,
  };
}
// Least-cost field. Crossing the channel is allowed only along a designated bridge.
export function travel(
  t: Land,
  seeds: number[],
  network?: Uint8Array,
  goal = -1,
  hard?: Uint8Array,
  bridge = true,
  perimeter?: { mask: Uint8Array; doors: number[] },
  extra?: Float32Array,
) {
  const prev = new Int32Array(N).fill(-1),
    cost = new Float64Array(N).fill(Infinity);
  const heap: number[] = [],
    key: number[] = [],
    sorted = new Uint8Array(N);
  function push(n: number) {
    let k = heap.length;
    const value = cost[n];
    while (k) {
      const p = (k - 1) >> 1;
      if (key[p] <= value) break;
      heap[k] = heap[p];
      key[k] = key[p];
      k = p;
    }
    heap[k] = n;
    key[k] = value;
  }
  for (const seed of seeds) {
    cost[seed] = 0;
    push(seed);
  }
  while (heap.length) {
    const i = heap[0],
      last = heap.pop()!,
      value = key.pop()!;
    if (heap.length) {
      let k = 0;
      while (k * 2 + 1 < heap.length) {
        let j = k * 2 + 1;
        if (j + 1 < heap.length && key[j + 1] < key[j]) j++;
        if (key[j] >= value) break;
        heap[k] = heap[j];
        key[k] = key[j];
        k = j;
      }
      heap[k] = last;
      key[k] = value;
    }
    if (sorted[i]) continue;
    sorted[i] = 1;
    if (i === goal) break;
    for (const [k, step] of near.entries()) {
      const j = i + step,
        diag = k >= 4;
      if (
        j < 0 ||
        j >= N ||
        sorted[j] ||
        abs(X(i) - X(j)) > 1 ||
        (hard?.[j] && j !== goal)
      )
        continue;
      if (
        perimeter &&
        perimeter.mask[i] !== perimeter.mask[j] &&
        !perimeter.doors.some((p) => dist(p, i) < 1.65 || dist(p, j) < 1.65)
      )
        continue;
      const crossing = t.water[i] || t.water[j];
      if (crossing && (!bridge || Y(i) !== Y(j) || !t.crossings.includes(Y(j))))
        continue;
      if (diag && (t.water[at(X(i), Y(j))] || t.water[at(X(j), Y(i))]))
        continue;
      const d = diag ? Math.SQRT2 : 1,
        grade = abs(t.z[i] - t.z[j]) / (d * S);
      const effort = crossing
        ? 3.25
        : 1 + 18 * grade * grade + t.wet[j] * 0.65 + t.timber[j] * 0.12;
      const a =
        cost[i] + d * (effort * (network?.[j] ? 0.54 : 1) + (extra?.[j] ?? 0));
      if (a < cost[j]) {
        prev[j] = i;
        cost[j] = a;
        push(j);
      }
    }
  }
  return { cost, prev };
}
export function sight(t: Land, i: number, j: number, eye = 12) {
  const n = Math.ceil(dist(i, j)),
    z = t.z[i] + eye;
  for (let k = 1; k < n; k++) {
    const f = k / n,
      x = X(i) + (X(j) - X(i)) * f,
      y = Y(i) + (Y(j) - Y(i)) * f;
    if (t.z[at(x, y)] > z + (t.z[j] + 1.6 - z) * f) return false;
  }
  return true;
}
