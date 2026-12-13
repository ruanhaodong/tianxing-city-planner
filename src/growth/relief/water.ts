// Priority-Flood on the drainage surface only. The render surface keeps genuine depressions.
export function drainage(z: Float32Array, n: number, dx: number) {
  const count = z.length,
    receiver = new Int32Array(count).fill(-2),
    level = z.slice();
  const queue = new Int32Array(count),
    order = new Int32Array(count),
    area = new Float64Array(count);
  const dirs = [1, n, -1, -n, 1 + n, n - 1, -1 - n, 1 - n],
    unit = dirs.map((_, i) => dx * (i >= 4 ? Math.SQRT2 : 1));
  const earlier = (a: number, b: number) =>
    level[a] < level[b] || (level[a] === level[b] && a < b);
  let size = 0;
  function push(i: number) {
    let end = size++;
    while (end > 0) {
      const p = (end - 1) >> 1;
      if (!earlier(i, queue[p])) break;
      queue[end] = queue[p];
      end = p;
    }
    queue[end] = i;
  }
  function take() {
    const q = queue[0],
      last = queue[--size];
    let j = 0;
    while (2 * j + 1 < size) {
      let a = 2 * j + 1;
      if (a + 1 < size && earlier(queue[a + 1], queue[a])) a++;
      if (!earlier(queue[a], last)) break;
      queue[j] = queue[a];
      j = a;
    }
    if (size) queue[j] = last;
    return q;
  }
  for (let i = 0; i < n; i++)
    for (const j of [i, count - 1 - i, i * n, i * n + n - 1]) {
      if (receiver[j] === -2) {
        receiver[j] = -1;
        push(j);
      }
    }
  const done = new Uint8Array(count),
    grade = new Float32Array(count);
  let visited = 0,
    pits = 0,
    pond = 0;
  while (size) {
    const i = take();
    if (receiver[i] >= 0) {
      let best = 0;
      for (let k = 0; k < 8; k++) {
        const j = i + dirs[k];
        if (!done[j]) continue;
        const slope = (level[i] - level[j]) / unit[k];
        if (slope > best) {
          best = slope;
          receiver[i] = j;
        }
      }
      grade[i] = best;
      if (level[i] > z[i] + 0.001) {
        pits++;
        pond += dx * dx * (level[i] - z[i]);
      }
    }
    done[i] = 1;
    order[visited++] = i;
    area[i] = dx * dx;
    for (let k = 0; k < 8; k++) {
      const j = i + dirs[k];
      if (
        j < 0 ||
        j >= count ||
        receiver[j] !== -2 ||
        Math.abs((j % n) - (i % n)) > 1
      )
        continue;
      receiver[j] = i;
      level[j] = Math.max(level[i], z[j]);
      push(j);
    }
  }
  const flow = new Float64Array(8);
  let discharge = 0;
  for (let j = count - 1; j >= 0; j--) {
    const i = order[j],
      to = receiver[i];
    if (to < 0) {
      discharge += area[i];
      continue;
    }
    // Disperse runoff on convex slopes. A flat spills to the earlier flood parent.
    let total = 0;
    for (let k = 0; k < 8; k++) {
      const d = Math.max(0, (level[i] - level[i + dirs[k]]) / unit[k]);
      flow[k] = d * Math.sqrt(d) * (k < 4 ? 1 : Math.SQRT1_2);
      total += flow[k];
    }
    if (!total) area[to] += area[i];
    else
      for (let k = 0; k < 8; k++)
        area[i + dirs[k]] += (flow[k] * area[i]) / total;
  }
  if (
    visited !== count ||
    Math.abs(discharge - count * dx * dx) > count * dx * dx * 1e-8
  )
    throw Error("汇水面积不守恒");
  return { receiver, area, grade, order, pond, pits, discharge };
}
export function weather(
  z: Float32Array,
  n: number,
  dx: number,
  weak: Float32Array,
  exposure: number,
  passes: number,
) {
  const soil = new Float32Array(z.length),
    eroded = new Float32Array(z.length);
  const dirs = [1, n, -1, -n, n + 1, n - 1, 1 - n, -n - 1],
    unit = dirs.map((_, k) => dx * (k < 4 ? 1 : Math.SQRT2));
  const delta = new Float32Array(z.length);
  let lost = 0,
    transfer = 0;
  // Erosion amount is a dimensionless art control; iterations have no geologic time calibration.
  for (let run = 0; run < passes && exposure > 0; run++) {
    const { receiver, area, grade, order } = drainage(z, n, dx);
    const strength = (exposure * dx * 10) / passes;
    for (let p = order.length - 1; p >= 0; p--) {
      const i = order[p],
        to = receiver[i];
      if (to < 0 || z[i] < 0.025) continue;
      const stream = Math.max(
        0,
        Math.sqrt(area[i] / (dx * dx)) * grade[i] - 0.55,
      );
      const cut = Math.min(
        0.32 * Math.max(0, z[i] - z[to]),
        strength * (0.028 + 0.123 * weak[i]) * Math.log1p(stream),
      );
      z[i] -= cut;
      eroded[i] += cut;
      soil[i] = Math.max(0, soil[i] - cut);
      lost += cut;
    }
    for (let relax = 0; relax < 3; relax++) {
      delta.fill(0);
      for (let y = 1; y < n - 1; y++)
        for (let x = 1; x < n - 1; x++) {
          const i = y * n + x;
          if (z[i] < 0.015) continue;
          let excess = 0,
            down = i;
          const crit = soil[i] > 0.12 * dx ? 0.74 : 2.94 - 2.02 * weak[i];
          for (let k = 0; k < 8; k++) {
            const d = z[i] - z[i + dirs[k]] - unit[k] * crit;
            if (d > excess) {
              excess = d;
              down = i + dirs[k];
            }
          }
          if (down === i || z[down] <= 0) continue;
          const move = Math.min(
            0.12 * excess,
            strength * (0.04 + 0.082 * weak[i]),
            z[i] * 0.2,
          );
          delta[i] -= move;
          delta[down] += move;
          transfer += move;
        }
      for (let i = 0; i < z.length; i++) {
        z[i] += delta[i];
        soil[i] = Math.max(0, soil[i] + delta[i]);
      }
    }
  }
  return {
    soil,
    eroded,
    exportVolume: lost * dx * dx,
    creepVolume: transfer * dx * dx,
  };
}
