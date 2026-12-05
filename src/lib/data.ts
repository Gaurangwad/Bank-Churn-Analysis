import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import metricsJson from "@/data/metrics.json";
import segmentsJson from "@/data/segments.json";
import type { Metrics, ScoredCustomer, Segments } from "./types";
import type { KnnModel } from "./knn";

export const metrics = metricsJson as unknown as Metrics;
export const segments = segmentsJson as unknown as Segments;

// Large artifacts are read lazily from disk (and cached per server instance)
// instead of being bundled into every page.
let scoresCache: ScoredCustomer[] | null = null;
export function getScores(): ScoredCustomer[] {
  scoresCache ??= JSON.parse(readFileSync(join(process.cwd(), "src/data/scores.json"), "utf8"));
  return scoresCache!;
}

let modelCache: KnnModel | null = null;
export function getModel(): KnnModel {
  modelCache ??= JSON.parse(readFileSync(join(process.cwd(), "src/data/model.json"), "utf8"));
  return modelCache!;
}

/** Ordered category values for consistent chart axes. */
export const ORDER: Record<string, string[]> = {
  "Age band": ["18-29", "30-39", "40-49", "50-59", "60+"],
  "Products held": ["1 product", "2 products", "3 products", "4 products"],
  Tenure: ["0-2 yrs", "3-5 yrs", "6-8 yrs", "9-10 yrs"],
  "Balance tier": ["Zero", "< 50k", "50k-100k", "100k-150k", "150k+"],
  "Credit band": ["Poor (<580)", "Fair (580-669)", "Good (670-739)", "Excellent (740+)"],
  Geography: ["France", "Germany", "Spain"],
  Gender: ["Female", "Male"],
  Activity: ["Active", "Inactive"],
};

export function driver(dimension: string) {
  const rows = segments.drivers.filter((r) => r.dimension === dimension);
  const order = ORDER[dimension];
  return order ? order.map((o) => rows.find((r) => r.segment === o)!).filter(Boolean) : rows;
}
