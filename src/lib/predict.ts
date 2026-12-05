import "server-only";
import { getModel } from "./data";
import { nearest, rawFeatures, toModelSpace, vote, type CustomerInput } from "./knn";

export interface Prediction {
  probability: number;
  predictedChurn: boolean;
  risk: "High" | "Medium" | "Low";
  threshold: number;
  k: number;
  neighbours: { id: number; distance: number; churned: boolean }[];
  neighbourChurnRate: number;
}

export function predict(c: CustomerInput, excludeId?: number): Prediction {
  const m = getModel();
  const q = toModelSpace(rawFeatures(c), m);
  let nb = nearest(m.X, m.n, m.d, q, m.k + 1);
  // When explaining a customer who is in the training set, don't let them be
  // their own neighbour.
  nb = nb.filter((x) => m.ids[x.index] !== excludeId).slice(0, m.k);
  const p = vote(nb, m.y, m.k, m.weighting);
  return {
    probability: p,
    predictedChurn: p >= m.threshold,
    risk: p >= 0.6 ? "High" : p >= m.threshold ? "Medium" : "Low",
    threshold: m.threshold,
    k: m.k,
    neighbours: nb.slice(0, 10).map((x) => ({ id: m.ids[x.index], distance: x.distance, churned: m.y[x.index] === 1 })),
    neighbourChurnRate: nb.reduce((s, x) => s + m.y[x.index], 0) / nb.length,
  };
}
