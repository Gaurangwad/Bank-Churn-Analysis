export interface ScoredCustomer {
  id: number;
  surname: string;
  geography: string;
  gender: string;
  age: number;
  creditScore: number;
  tenure: number;
  balance: number;
  numProducts: number;
  hasCrCard: boolean;
  isActive: boolean;
  salary: number;
  churned: boolean;
  split: "train" | "test";
  ageBand: string;
  balanceTier: string;
  prob: number;
  risk: "High" | "Medium" | "Low";
}

export interface Metrics {
  generatedAt: string;
  dataset: { name: string; rows: number; duplicateIds: number; rowsWithNulls: number; churnRate: number; train: number; test: number; features: number };
  featureSelection: {
    candidates: number;
    selected: { feature: string; label: string }[];
    dropped: { feature: string; label: string }[];
    log: { removed: string; cvAuc: number }[];
  };
  model: { algorithm: string; k: number; weighting: string; distance: string; threshold: number; cvAuc: number; cvAucStd: number; folds: number };
  test: {
    tp: number; fp: number; tn: number; fn: number;
    accuracy: number; precision: number; recall: number; specificity: number; f1: number; balancedAccuracy: number;
    rocAuc: number; prAuc: number; logLoss: number; brier: number;
  };
  baselines: { name: string; rocAuc: number; accuracy: number; f1: number; recall: number; precision: number }[];
  cvCurve: { k: number; uniform: number; distance: number }[];
  roc: { fpr: number; tpr: number }[];
  pr: { recall: number; precision: number }[];
  gains: { decile: number; population: number; captured: number; lift: number; rate: number }[];
  calibration: { bin: string; predicted: number; observed: number; n: number }[];
  importance: { feature: string; label: string; drop: number; std: number }[];
  business: {
    customers: number; churnRate: number; churned: number; totalBalance: number; churnedBalance: number;
    expectedBalanceAtRisk: number; highRiskCount: number; highRiskBalance: number; mediumRiskCount: number;
    top20Capture: number; top20Lift: number; top10Precision: number;
  };
}

export interface Segments {
  drivers: { dimension: string; segment: string; customers: number; churned: number; churn_rate: number }[];
  geoAge: { geography: string; age_band: string; customers: number; churn_rate: number }[];
  valueEngagement: { balance_tier: string; activity: string; customers: number; churn_rate: number; total_balance: number; churned_balance: number | null }[];
  topRisk: { segment: string; customers: number; churn_rate: number; lift: number; total_balance: number }[];
}
