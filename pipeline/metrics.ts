// Classification metrics, implemented from first principles so the numbers on
// the dashboard are fully traceable.

export function rocAuc(y: number[], p: number[]): number {
  // Mann–Whitney U with average ranks for ties.
  const idx = p.map((v, i) => i).sort((a, b) => p[a] - p[b]);
  const ranks = new Array<number>(p.length);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && p[idx[j + 1]] === p[idx[i]]) j++;
    const r = (i + j) / 2 + 1;
    for (let t = i; t <= j; t++) ranks[idx[t]] = r;
    i = j + 1;
  }
  let pos = 0;
  let sumPos = 0;
  y.forEach((v, i) => {
    if (v === 1) {
      pos++;
      sumPos += ranks[i];
    }
  });
  const neg = y.length - pos;
  return (sumPos - (pos * (pos + 1)) / 2) / (pos * neg);
}

export function rocCurve(y: number[], p: number[], points = 60) {
  const pos = y.filter((v) => v === 1).length;
  const neg = y.length - pos;
  const out: { fpr: number; tpr: number; threshold: number }[] = [];
  for (let i = 0; i <= points; i++) {
    const t = 1 - i / points;
    let tp = 0;
    let fp = 0;
    p.forEach((v, j) => {
      if (v >= t) y[j] === 1 ? tp++ : fp++;
    });
    out.push({ fpr: fp / neg, tpr: tp / pos, threshold: t });
  }
  return out;
}

export function averagePrecision(y: number[], p: number[]): number {
  const order = p.map((v, i) => i).sort((a, b) => p[b] - p[a]);
  const pos = y.filter((v) => v === 1).length;
  let tp = 0;
  let ap = 0;
  order.forEach((i, rank) => {
    if (y[i] === 1) {
      tp++;
      ap += tp / (rank + 1);
    }
  });
  return ap / pos;
}

export function prCurve(y: number[], p: number[], points = 60) {
  const out: { recall: number; precision: number; threshold: number }[] = [];
  const pos = y.filter((v) => v === 1).length;
  for (let i = 1; i <= points; i++) {
    const t = 1 - i / points;
    let tp = 0;
    let fp = 0;
    p.forEach((v, j) => {
      if (v >= t) y[j] === 1 ? tp++ : fp++;
    });
    if (tp + fp > 0) out.push({ recall: tp / pos, precision: tp / (tp + fp), threshold: t });
  }
  return out;
}

export function confusion(y: number[], p: number[], t: number) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  p.forEach((v, i) => {
    const pred = v >= t ? 1 : 0;
    if (pred === 1 && y[i] === 1) tp++;
    else if (pred === 1) fp++;
    else if (y[i] === 1) fn++;
    else tn++;
  });
  const precision = tp / (tp + fp || 1);
  const recall = tp / (tp + fn || 1);
  const specificity = tn / (tn + fp || 1);
  return {
    tp, fp, tn, fn,
    accuracy: (tp + tn) / y.length,
    precision,
    recall,
    specificity,
    f1: (2 * precision * recall) / (precision + recall || 1),
    balancedAccuracy: (recall + specificity) / 2,
  };
}

export function logLoss(y: number[], p: number[]): number {
  const e = 1e-6;
  return -y.reduce((s, v, i) => s + (v ? Math.log(Math.max(p[i], e)) : Math.log(Math.max(1 - p[i], e))), 0) / y.length;
}

export function brier(y: number[], p: number[]): number {
  return y.reduce((s, v, i) => s + (p[i] - v) ** 2, 0) / y.length;
}

/** Best F1 threshold over a grid (used on out-of-fold predictions only). */
export function bestF1Threshold(y: number[], p: number[]): number {
  let best = 0.5;
  let bestF1 = -1;
  for (let t = 0.05; t <= 0.9; t += 0.01) {
    const f1 = confusion(y, p, t).f1;
    if (f1 > bestF1) {
      bestF1 = f1;
      best = Math.round(t * 100) / 100;
    }
  }
  return best;
}

/** Cumulative gains + lift by decile of predicted risk. */
export function gains(y: number[], p: number[]) {
  const order = p.map((v, i) => i).sort((a, b) => p[b] - p[a]);
  const pos = y.filter((v) => v === 1).length;
  const base = pos / y.length;
  const out: { decile: number; population: number; captured: number; lift: number; rate: number }[] = [];
  for (let d = 1; d <= 10; d++) {
    const n = Math.round((y.length * d) / 10);
    const prev = Math.round((y.length * (d - 1)) / 10);
    let cum = 0;
    let inDecile = 0;
    for (let i = 0; i < n; i++) {
      if (y[order[i]] === 1) {
        cum++;
        if (i >= prev) inDecile++;
      }
    }
    out.push({ decile: d, population: d / 10, captured: cum / pos, lift: cum / pos / (d / 10), rate: inDecile / (n - prev) / base });
  }
  return out;
}

/** Reliability diagram: mean predicted vs observed churn in 10 probability bins. */
export function calibration(y: number[], p: number[]) {
  const bins = Array.from({ length: 10 }, () => ({ n: 0, sumP: 0, sumY: 0 }));
  p.forEach((v, i) => {
    const b = Math.min(9, Math.floor(v * 10));
    bins[b].n++;
    bins[b].sumP += v;
    bins[b].sumY += y[i];
  });
  return bins
    .map((b, i) => ({ bin: `${i * 10}-${i * 10 + 10}%`, predicted: b.n ? b.sumP / b.n : 0, observed: b.n ? b.sumY / b.n : 0, n: b.n }))
    .filter((b) => b.n > 0);
}

/** Seeded PRNG so every pipeline run produces identical results. */
export function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
