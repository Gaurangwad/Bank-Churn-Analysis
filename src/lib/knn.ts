// K-nearest-neighbours churn model.
//
// Shared by the offline training pipeline (pipeline/train.ts) and the live
// prediction API, so a customer is featurised and scored exactly the same way
// in both places. Feature definitions mirror sql/03_features.sql.

export const FEATURES = [
  "age",
  "credit_score",
  "tenure",
  "balance_k",
  "salary_k",
  "num_products",
  "is_active",
  "has_cr_card",
  "is_female",
  "geo_germany",
  "geo_spain",
  "zero_balance",
  "balance_to_salary",
  "products_3plus",
  "senior_inactive",
] as const;
export type Feature = (typeof FEATURES)[number];

export const FEATURE_LABELS: Record<Feature, string> = {
  age: "Age",
  credit_score: "Credit score",
  tenure: "Tenure (years)",
  balance_k: "Balance",
  salary_k: "Estimated salary",
  num_products: "Products held",
  is_active: "Active member",
  has_cr_card: "Has credit card",
  is_female: "Gender (female)",
  geo_germany: "Geography: Germany",
  geo_spain: "Geography: Spain",
  zero_balance: "Zero balance",
  balance_to_salary: "Balance-to-salary ratio",
  products_3plus: "3+ products",
  senior_inactive: "Age 50+ and inactive",
};

/** A customer in the original dataset's terms. */
export interface CustomerInput {
  creditScore: number;
  geography: "France" | "Germany" | "Spain";
  gender: "Male" | "Female";
  age: number;
  tenure: number;
  balance: number;
  numProducts: number;
  hasCrCard: boolean;
  isActive: boolean;
  estimatedSalary: number;
}

/** Same engineered features as sql/03_features.sql (before scaling). */
export function rawFeatures(c: CustomerInput): number[] {
  const f: Record<Feature, number> = {
    age: c.age,
    credit_score: c.creditScore,
    tenure: c.tenure,
    balance_k: c.balance / 1000,
    salary_k: c.estimatedSalary / 1000,
    num_products: c.numProducts,
    is_active: c.isActive ? 1 : 0,
    has_cr_card: c.hasCrCard ? 1 : 0,
    is_female: c.gender === "Female" ? 1 : 0,
    geo_germany: c.geography === "Germany" ? 1 : 0,
    geo_spain: c.geography === "Spain" ? 1 : 0,
    zero_balance: c.balance === 0 ? 1 : 0,
    balance_to_salary: c.estimatedSalary > 0 ? Math.min(c.balance / c.estimatedSalary, 5) : 0,
    products_3plus: c.numProducts >= 3 ? 1 : 0,
    senior_inactive: c.age >= 50 && !c.isActive ? 1 : 0,
  };
  return FEATURES.map((k) => f[k]);
}

/** Select the model's features from the full raw vector, then z-score them. */
export function toModelSpace(raw: number[], model: Pick<KnnModel, "features" | "mean" | "std">): number[] {
  return model.features.map((f, i) => {
    const v = raw[FEATURES.indexOf(f as Feature)];
    return model.std[i] ? (v - model.mean[i]) / model.std[i] : 0;
  });
}

export interface Neighbour {
  index: number;
  distance: number;
}

/** Indices of the `k` nearest rows of X (row-major, d columns) to q, nearest first. */
export function nearest(X: ArrayLike<number>, n: number, d: number, q: ArrayLike<number>, k: number): Neighbour[] {
  // Keep a small sorted buffer instead of sorting all n distances.
  const bestIdx = new Int32Array(k).fill(-1);
  const bestDist = new Float64Array(k).fill(Infinity);
  for (let i = 0; i < n; i++) {
    let s = 0;
    const o = i * d;
    for (let j = 0; j < d; j++) {
      const t = X[o + j] - q[j];
      s += t * t;
    }
    if (s >= bestDist[k - 1]) continue;
    let p = k - 1;
    while (p > 0 && bestDist[p - 1] > s) {
      bestDist[p] = bestDist[p - 1];
      bestIdx[p] = bestIdx[p - 1];
      p--;
    }
    bestDist[p] = s;
    bestIdx[p] = i;
  }
  const out: Neighbour[] = [];
  for (let i = 0; i < k; i++) if (bestIdx[i] >= 0) out.push({ index: bestIdx[i], distance: Math.sqrt(bestDist[i]) });
  return out;
}

/** Churn probability from the first k neighbours (uniform or 1/distance weighted). */
export function vote(neighbours: Neighbour[], y: ArrayLike<number>, k: number, weighting: "uniform" | "distance"): number {
  let num = 0;
  let den = 0;
  for (let i = 0; i < Math.min(k, neighbours.length); i++) {
    const w = weighting === "distance" ? 1 / (neighbours[i].distance + 1e-6) : 1;
    num += w * y[neighbours[i].index];
    den += w;
  }
  return den ? num / den : 0;
}

/** Serialized model consumed by the prediction API. */
export interface KnnModel {
  features: readonly string[];
  mean: number[];
  std: number[];
  k: number;
  weighting: "uniform" | "distance";
  threshold: number;
  n: number;
  d: number;
  X: number[]; // row-major scaled training matrix
  y: number[];
  ids: number[];
}
