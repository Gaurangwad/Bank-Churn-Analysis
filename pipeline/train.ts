// Training pipeline: SQL feature preparation (DuckDB) → KNN model selection
// with stratified 5-fold cross-validation → held-out test evaluation →
// JSON artifacts consumed by the Next.js dashboard.
//
//   npm run pipeline
//
// Deterministic: the split is hash-based and every random step is seeded.
import { DuckDBInstance } from "@duckdb/node-api";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { FEATURES, FEATURE_LABELS, nearest, vote, type KnnModel } from "../src/lib/knn";
import {
  rocAuc, rocCurve, averagePrecision, prCurve, confusion, logLoss, brier,
  bestF1Threshold, gains, calibration, rng,
} from "./metrics";

const OUT = "src/data";
const K_GRID = Array.from({ length: 64 }, (_, i) => 3 + i * 2); // 3..129
const FOLDS = 5;
const t0 = Date.now();
const log = (m: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`);

type Row = Record<string, unknown>;
const num = (v: unknown) => (typeof v === "bigint" ? Number(v) : Number(v));

async function main() {
  mkdirSync(OUT, { recursive: true });
  const db = await DuckDBInstance.create(":memory:");
  const con = await db.connect();
  const q = async (sql: string): Promise<Row[]> => (await con.runAndReadAll(sql)).getRowObjects() as Row[];

  // ── 1. SQL feature preparation ─────────────────────────────────
  for (const file of ["01_staging", "02_split", "03_features", "04_segments"]) {
    const sql = readFileSync(`sql/${file}.sql`, "utf8");
    for (const stmt of sql.split(/;\s*(?:\n|$)/).map((s) => s.replace(/^\s*--.*$/gm, "").trim()).filter(Boolean)) {
      await con.run(stmt);
    }
    log(`ran sql/${file}.sql`);
  }

  const quality = (await q("SELECT * FROM data_quality"))[0];
  const stats = await q("SELECT feature, mean, std FROM feature_stats");
  const statMap = new Map(stats.map((r) => [String(r.feature), { mean: num(r.mean), std: num(r.std) }]));
  const mean = FEATURES.map((f) => statMap.get(f)!.mean);
  const std = FEATURES.map((f) => statMap.get(f)!.std);

  // Wide scaled matrix in a fixed feature order.
  const pivotCols = FEATURES.map((f) => `MAX(z) FILTER (WHERE feature = '${f}') AS "${f}"`).join(", ");
  const scaled = await q(`
    SELECT customer_id, split, churned, ${pivotCols}
    FROM features_scaled GROUP BY customer_id, split, churned ORDER BY customer_id`);
  const D = FEATURES.length;
  const toSet = (s: string) => {
    const rows = scaled.filter((r) => r.split === s);
    return {
      ids: rows.map((r) => num(r.customer_id)),
      y: rows.map((r) => num(r.churned)),
      X: Float64Array.from(rows.flatMap((r) => FEATURES.map((f) => num(r[f])))),
      n: rows.length,
    };
  };
  const trainAll = toSet("train");
  const testAll = toSet("test");
  log(`train ${trainAll.n} rows · test ${testAll.n} rows · ${D} candidate features`);

  // ── 2. Model selection: stratified 5-fold CV over k × weighting ──
  const r = rng(42);
  const foldOf = new Int32Array(trainAll.n);
  for (const cls of [0, 1]) {
    const idx = trainAll.y.map((v, i) => (v === cls ? i : -1)).filter((i) => i >= 0);
    for (let i = idx.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    idx.forEach((i, t) => (foldOf[i] = t % FOLDS));
  }
  // Project a set onto a subset of feature columns.
  const project = (set: typeof trainAll, cols: number[]) => {
    const X = new Float64Array(set.n * cols.length);
    for (let i = 0; i < set.n; i++) cols.forEach((c, j) => (X[i * cols.length + j] = set.X[i * D + c]));
    return { ...set, X };
  };

  // Quick CV score for a feature subset (coarse k grid, distance weighting).
  const quickCv = (cols: number[]) => {
    const ks = [21, 41, 61];
    const set = project(trainAll, cols);
    const dd = cols.length;
    const p: Record<number, number[]> = Object.fromEntries(ks.map((k) => [k, new Array(set.n).fill(0)]));
    for (let f = 0; f < FOLDS; f++) {
      const trIdx: number[] = [];
      const vaIdx: number[] = [];
      for (let i = 0; i < set.n; i++) (foldOf[i] === f ? vaIdx : trIdx).push(i);
      const Xtr = new Float64Array(trIdx.length * dd);
      trIdx.forEach((i, t) => Xtr.set(set.X.subarray(i * dd, i * dd + dd), t * dd));
      const ytr = trIdx.map((i) => set.y[i]);
      for (const i of vaIdx) {
        const nb = nearest(Xtr, trIdx.length, dd, set.X.subarray(i * dd, i * dd + dd), 61);
        for (const k of ks) p[k][i] = vote(nb, ytr, k, "distance");
      }
    }
    return Math.max(...ks.map((k) => rocAuc(set.y, p[k])));
  };

  // Greedy backward elimination inside cross-validation (never sees test).
  let selected = FEATURES.map((_, i) => i);
  let current = quickCv(selected);
  const selectionLog: { removed: string; cvAuc: number }[] = [{ removed: "(all features)", cvAuc: current }];
  for (;;) {
    let bestDrop = -1;
    let bestScore = -1;
    for (const c of selected) {
      const s2 = quickCv(selected.filter((x) => x !== c));
      if (s2 > bestScore) { bestScore = s2; bestDrop = c; }
    }
    if (bestScore < current + 0.0005 || selected.length <= 4) break;
    selected = selected.filter((x) => x !== bestDrop);
    current = bestScore;
    selectionLog.push({ removed: FEATURES[bestDrop], cvAuc: current });
    log(`removed ${FEATURES[bestDrop]} → CV AUC ${current.toFixed(4)}`);
  }
  const SEL = selected.map((i) => FEATURES[i]);
  const dropped = FEATURES.filter((_, i) => !selected.includes(i));
  log(`selected ${SEL.length} features: ${SEL.join(", ")}`);
  const train = project(trainAll, selected);
  const test = project(testAll, selected);
  const d = selected.length;

  const kMax = K_GRID[K_GRID.length - 1];
  const weightings = ["uniform", "distance"] as const;
  // oof[w][k] = out-of-fold probabilities for every training row
  const oof: Record<string, Record<number, number[]>> = { uniform: {}, distance: {} };
  const foldAuc: Record<string, Record<number, number[]>> = { uniform: {}, distance: {} };
  for (const w of weightings) for (const k of K_GRID) { oof[w][k] = new Array(train.n).fill(0); foldAuc[w][k] = []; }

  for (let f = 0; f < FOLDS; f++) {
    const trIdx: number[] = [];
    const vaIdx: number[] = [];
    for (let i = 0; i < train.n; i++) (foldOf[i] === f ? vaIdx : trIdx).push(i);
    const Xtr = new Float64Array(trIdx.length * d);
    trIdx.forEach((i, t) => Xtr.set(train.X.subarray(i * d, i * d + d), t * d));
    const ytr = trIdx.map((i) => train.y[i]);
    const probs: Record<string, Record<number, number[]>> = { uniform: {}, distance: {} };
    for (const w of weightings) for (const k of K_GRID) probs[w][k] = [];
    for (const i of vaIdx) {
      const nb = nearest(Xtr, trIdx.length, d, train.X.subarray(i * d, i * d + d), kMax);
      for (const w of weightings) for (const k of K_GRID) {
        const p = vote(nb, ytr, k, w);
        probs[w][k].push(p);
        oof[w][k][i] = p;
      }
    }
    const yva = vaIdx.map((i) => train.y[i]);
    for (const w of weightings) for (const k of K_GRID) foldAuc[w][k].push(rocAuc(yva, probs[w][k]));
    log(`CV fold ${f + 1}/${FOLDS} done`);
  }

  const meanStd = (a: number[]) => {
    const m = a.reduce((s, v) => s + v, 0) / a.length;
    return { mean: m, std: Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)) };
  };
  const cvCurve = K_GRID.map((k) => ({
    k,
    uniform: meanStd(foldAuc.uniform[k]).mean,
    distance: meanStd(foldAuc.distance[k]).mean,
    uniformStd: meanStd(foldAuc.uniform[k]).std,
    distanceStd: meanStd(foldAuc.distance[k]).std,
  }));
  let best = { k: 0, weighting: "uniform" as (typeof weightings)[number], auc: -1, std: 0 };
  for (const row of cvCurve) for (const w of weightings) {
    if (row[w] > best.auc) best = { k: row.k, weighting: w, auc: row[w], std: w === "uniform" ? row.uniformStd : row.distanceStd };
  }
  const oofBest = oof[best.weighting][best.k];
  const threshold = bestF1Threshold(train.y, oofBest);
  log(`best k=${best.k} (${best.weighting}) · CV ROC-AUC ${best.auc.toFixed(4)} ± ${best.std.toFixed(4)} · F1 threshold ${threshold}`);

  // ── 3. Final model on the full training set → held-out test ─────
  const score = (X: Float64Array, n: number, k: number, w: (typeof weightings)[number]) => {
    const out: number[] = [];
    for (let i = 0; i < n; i++) out.push(vote(nearest(train.X, train.n, d, X.subarray(i * d, i * d + d), k), train.y, k, w));
    return out;
  };
  const pTest = score(test.X, test.n, best.k, best.weighting);
  const cm = confusion(test.y, pTest, threshold);
  const testAuc = rocAuc(test.y, pTest);

  // Baselines: majority class and an L2 logistic regression on the same features.
  const majority = confusion(test.y, test.y.map(() => 0), 0.5);
  const lr = trainLogistic(train.X, train.y, train.n, d);
  const pLr = Array.from({ length: test.n }, (_, i) => sigmoid(lr.b + dot(lr.w, test.X.subarray(i * d, i * d + d))));
  const lrThr = bestF1Threshold(train.y, Array.from({ length: train.n }, (_, i) => sigmoid(lr.b + dot(lr.w, train.X.subarray(i * d, i * d + d)))));
  const lrCm = confusion(test.y, pLr, lrThr);
  log(`test ROC-AUC ${testAuc.toFixed(4)} · F1 ${cm.f1.toFixed(4)} · LR baseline AUC ${rocAuc(test.y, pLr).toFixed(4)}`);

  // ── 4. Permutation importance (drop in test ROC-AUC) ────────────
  const pr = rng(7);
  const importance: { feature: string; label: string; drop: number; std: number }[] = [];
  for (let j = 0; j < d; j++) {
    const drops: number[] = [];
    for (let rep = 0; rep < 3; rep++) {
      const Xp = Float64Array.from(test.X);
      const col = Array.from({ length: test.n }, (_, i) => test.X[i * d + j]);
      for (let i = col.length - 1; i > 0; i--) {
        const t = Math.floor(pr() * (i + 1));
        [col[i], col[t]] = [col[t], col[i]];
      }
      col.forEach((v, i) => (Xp[i * d + j] = v));
      drops.push(testAuc - rocAuc(test.y, score(Xp, test.n, best.k, best.weighting)));
    }
    const ms = meanStd(drops);
    importance.push({ feature: SEL[j], label: FEATURE_LABELS[SEL[j]], drop: ms.mean, std: ms.std });
  }
  importance.sort((a, b) => b.drop - a.drop);
  log("permutation importance done");

  // ── 5. Out-of-sample score for every customer ───────────────────
  // Test customers: final model. Train customers: out-of-fold CV prediction.
  const probOf = new Map<number, number>();
  train.ids.forEach((id, i) => probOf.set(id, oofBest[i]));
  test.ids.forEach((id, i) => probOf.set(id, pTest[i]));
  const customers = await q(`
    SELECT c.*, s.split, l.age_band, l.balance_tier, l.tenure_band, l.credit_band
    FROM customers c JOIN split s USING (customer_id) JOIN customers_labeled l USING (customer_id)
    ORDER BY customer_id`);
  const band = (p: number) => (p >= 0.6 ? "High" : p >= threshold ? "Medium" : "Low");
  const scores = customers.map((c) => {
    const p = probOf.get(num(c.customer_id))!;
    return {
      id: num(c.customer_id),
      surname: String(c.surname),
      geography: String(c.geography),
      gender: String(c.gender),
      age: num(c.age),
      creditScore: num(c.credit_score),
      tenure: num(c.tenure),
      balance: num(c.balance),
      numProducts: num(c.num_products),
      hasCrCard: num(c.has_cr_card) === 1,
      isActive: num(c.is_active) === 1,
      salary: num(c.est_salary),
      churned: num(c.churned) === 1,
      split: String(c.split),
      ageBand: String(c.age_band),
      balanceTier: String(c.balance_tier),
      prob: Math.round(p * 1000) / 1000,
      risk: band(p),
    };
  });

  // ── 6. Business metrics ──────────────────────────────────────────
  const g = gains(test.y, pTest);
  const expectedBalanceAtRisk = scores.reduce((s, c) => s + c.prob * c.balance, 0);
  const highRisk = scores.filter((c) => c.risk === "High");
  const business = {
    customers: scores.length,
    churnRate: num(quality.churn_rate),
    churned: num(quality.churned),
    totalBalance: scores.reduce((s, c) => s + c.balance, 0),
    churnedBalance: scores.filter((c) => c.churned).reduce((s, c) => s + c.balance, 0),
    expectedBalanceAtRisk,
    highRiskCount: highRisk.length,
    highRiskBalance: highRisk.reduce((s, c) => s + c.balance, 0),
    mediumRiskCount: scores.filter((c) => c.risk === "Medium").length,
    top20Capture: g[1].captured,
    top20Lift: g[1].lift,
    top10Precision: g[0].rate * (test.y.filter((v) => v).length / test.n),
  };

  // ── 7. Segments (straight from SQL) ─────────────────────────────
  const clean = (rows: Row[]) => rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "bigint" || (typeof v === "object" && v !== null) ? num(v) : v])));
  const segments = {
    drivers: clean(await q("SELECT * FROM churn_by_driver")),
    geoAge: clean(await q("SELECT * FROM churn_geo_age ORDER BY geography, age_band")),
    valueEngagement: clean(await q("SELECT * FROM value_engagement")),
    topRisk: clean(await q("SELECT * FROM top_risk_segments")),
  };

  // ── 8. Write artifacts ───────────────────────────────────────────
  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  const metrics = {
    generatedAt: new Date().toISOString(),
    dataset: { name: "Bank Customer Churn (Churn_Modelling.csv)", rows: num(quality.rows), duplicateIds: num(quality.duplicate_ids), rowsWithNulls: num(quality.rows_with_nulls), churnRate: num(quality.churn_rate), train: train.n, test: test.n, features: d },
    featureSelection: { candidates: FEATURES.length, selected: SEL.map((f) => ({ feature: f, label: FEATURE_LABELS[f] })), dropped: dropped.map((f) => ({ feature: f, label: FEATURE_LABELS[f] })), log: selectionLog.map((s) => ({ removed: s.removed === "(all features)" ? s.removed : FEATURE_LABELS[s.removed as keyof typeof FEATURE_LABELS], cvAuc: r4(s.cvAuc) })) },
    model: { algorithm: "k-nearest neighbours", k: best.k, weighting: best.weighting, distance: "Euclidean on z-scored features", threshold, cvAuc: r4(best.auc), cvAucStd: r4(best.std), folds: FOLDS },
    test: { ...Object.fromEntries(Object.entries(cm).map(([k, v]) => [k, typeof v === "number" && !Number.isInteger(v) ? r4(v) : v])), rocAuc: r4(testAuc), prAuc: r4(averagePrecision(test.y, pTest)), logLoss: r4(logLoss(test.y, pTest)), brier: r4(brier(test.y, pTest)) },
    baselines: [
      { name: "Majority class (predict no churn)", rocAuc: 0.5, accuracy: r4(majority.accuracy), f1: 0, recall: 0, precision: 0 },
      { name: "Logistic regression (L2)", rocAuc: r4(rocAuc(test.y, pLr)), accuracy: r4(lrCm.accuracy), f1: r4(lrCm.f1), recall: r4(lrCm.recall), precision: r4(lrCm.precision) },
      { name: `KNN (k=${best.k}, ${best.weighting})`, rocAuc: r4(testAuc), accuracy: r4(cm.accuracy), f1: r4(cm.f1), recall: r4(cm.recall), precision: r4(cm.precision) },
    ],
    cvCurve: cvCurve.map((c) => ({ k: c.k, uniform: r4(c.uniform), distance: r4(c.distance) })),
    roc: rocCurve(test.y, pTest).map((p) => ({ fpr: r4(p.fpr), tpr: r4(p.tpr) })),
    pr: prCurve(test.y, pTest).map((p) => ({ recall: r4(p.recall), precision: r4(p.precision) })),
    gains: g.map((x) => ({ ...x, captured: r4(x.captured), lift: r4(x.lift), rate: r4(x.rate) })),
    calibration: calibration(test.y, pTest).map((b) => ({ ...b, predicted: r4(b.predicted), observed: r4(b.observed) })),
    importance: importance.map((x) => ({ ...x, drop: r4(x.drop), std: r4(x.std) })),
    business,
  };
  writeFileSync(`${OUT}/metrics.json`, JSON.stringify(metrics, null, 1));
  writeFileSync(`${OUT}/segments.json`, JSON.stringify(segments, null, 1));
  writeFileSync(`${OUT}/scores.json`, JSON.stringify(scores));
  const model: KnnModel = {
    features: SEL, mean: selected.map((i) => mean[i]), std: selected.map((i) => std[i]), k: best.k, weighting: best.weighting, threshold,
    n: train.n, d, X: Array.from(train.X, (v) => Math.round(v * 10000) / 10000), y: train.y, ids: train.ids,
  };
  writeFileSync(`${OUT}/model.json`, JSON.stringify(model));
  log(`wrote ${OUT}/{metrics,segments,scores,model}.json`);
}

// ── Logistic regression baseline (batch gradient descent, L2) ─────
function sigmoid(z: number) { return 1 / (1 + Math.exp(-z)); }
function dot(w: number[], x: ArrayLike<number>) { let s = 0; for (let i = 0; i < w.length; i++) s += w[i] * x[i]; return s; }
function trainLogistic(X: Float64Array, y: number[], n: number, d: number, iters = 1500, lr = 0.3, l2 = 1e-3) {
  const w = new Array(d).fill(0);
  let b = 0;
  for (let it = 0; it < iters; it++) {
    const gw = new Array(d).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      const xi = X.subarray(i * d, i * d + d);
      const e = sigmoid(b + dot(w, xi)) - y[i];
      for (let j = 0; j < d; j++) gw[j] += e * xi[j];
      gb += e;
    }
    for (let j = 0; j < d; j++) w[j] -= lr * (gw[j] / n + l2 * w[j]);
    b -= lr * (gb / n);
  }
  return { w, b };
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
