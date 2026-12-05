# Bank Churn Intelligence

**Customer churn prediction for a 10,000-customer retail bank: SQL feature engineering in DuckDB, a cross-validated K-nearest-neighbours model, and an interactive Next.js analytics dashboard.**

![Overview](docs/overview.png)

## Results

Measured on a **held-out test set of 1,999 customers** that was never used for training, feature selection or tuning:

| Model | ROC-AUC | PR-AUC | Accuracy | Precision | Recall | F1 |
|---|---|---|---|---|---|---|
| Majority class (always "no churn") | 0.500 | – | 79.6% | – | 0% | – |
| Logistic regression (L2), same features | 0.821 | – | 79.4% | 49.5% | 65.4% | 0.564 |
| **KNN, k = 75, distance-weighted** | **0.840** | **0.641** | **81.4%** | **53.7%** | **62.6%** | **0.578** |

Cross-validated ROC-AUC on the training split: **0.862 ± 0.007** (stratified 5-fold).

**What it means for a retention team**

- Contacting the **riskiest 20%** of customers reaches **58% of all churners**, a 2.9× lift over random outreach.
- In the riskiest decile, **78%** of customers actually churn (3.8× the base rate).
- **874** customers are flagged high-risk, holding **€76.6M** in balances.

## Key findings (from the SQL segmentation)

- **Product count is the strongest driver.** Customers with 3–4 products churn at 86%, against 7.6% for 2 products. Over-selling, not under-selling, predicts exit.
- **Age 50–59 churns at 56%**, 2.8× the 20.4% average. In Germany that cohort reaches 70%.
- **Germany churns 2× more than France** (32.4% vs 16.2%).
- **Inactive members churn 1.9× more** than active ones. The single riskiest segment is inactive customers holding 3 products (88% churn).
- **Credit score and tenure barely matter**, and both were removed during feature selection.

## How it works

```mermaid
flowchart LR
    A[Churn_Modelling.csv<br/>10,000 rows] --> B[01 Staging<br/>typed table + data-quality report]
    B --> C[02 Split<br/>stratified, hash-based 80/20]
    C --> D[03 Features<br/>encoding, domain features,<br/>train-only z-scoring]
    B --> S[04 Segments<br/>drivers, heatmaps, GROUP BY CUBE]
    D --> E[Feature selection<br/>backward elimination in CV]
    E --> F[Tune k × weighting<br/>5-fold stratified CV]
    F --> G[Held-out evaluation<br/>ROC/PR, calibration, lift, importance]
    G --> H[JSON artifacts]
    S --> H
    H --> I[Next.js dashboard<br/>+ live scoring API]
```

1. **SQL feature preparation (DuckDB)** in [`sql/`](sql):
   - Typed staging and a data-quality report (0 duplicates, 0 nulls).
   - A deterministic stratified split.
   - Feature engineering: one-hot geography and gender, zero-balance flag, balance-to-salary ratio, 3+ products, age 50+ and inactive.
   - Z-score scaling with **training-only** statistics, done generically with `UNPIVOT`.
   - Business segmentation, including `GROUP BY CUBE` to find the riskiest attribute combinations.
2. **Model selection.** Greedy backward feature elimination inside cross-validation cut 15 candidate features to 10, which raised CV ROC-AUC from 0.844 to 0.861. Then k ∈ {3…129} × {uniform, 1/distance} was swept with stratified 5-fold CV. The decision threshold (0.29) was tuned for F1 on out-of-fold predictions.
3. **Evaluation.** The model is scored once on the untouched test set. The dashboard reports the confusion matrix, ROC and PR curves, calibration, cumulative gains, lift by decile and permutation feature importance, compared against two baselines.
4. **Serving.** The pipeline writes JSON artifacts. A Next.js API route runs **live KNN scoring** for single customers (with nearest-neighbour explanations and what-if scenarios) and for batch CSV uploads.

KNN, metrics and the logistic baseline are implemented from scratch in TypeScript ([`src/lib/knn.ts`](src/lib/knn.ts), [`pipeline/metrics.ts`](pipeline/metrics.ts)), so every number is traceable.

## Dashboard

| Page | What's on it |
|---|---|
| **Overview** | KPIs (churn rate, balance lost, high-risk book, targeting efficiency), auto-generated findings, churn by driver, score distribution, riskiest segments |
| **Model performance** | Metric tiles, baseline comparison, confusion matrix, ROC, PR, k-tuning curve, gains, lift, calibration, permutation importance, feature-selection log |
| **Segments** | Geography × age heatmap, value × engagement matrix, top risk segments with the SQL behind them |
| **Risk register** | All 10,000 customers ranked by out-of-sample risk, with search, filters, sorting and pagination |
| **Customer detail** | Risk gauge, profile, risk factors, and the nearest neighbours that drove the score |
| **Predict** | Real-time scoring with sliders, retention what-ifs, and batch CSV scoring with download |
| **Methodology** | Pipeline, modelling decisions, leakage controls, limitations and the full SQL |

<p>
  <img src="docs/model.png" width="49%" alt="Model performance" />
  <img src="docs/predict.png" width="49%" alt="Live prediction" />
</p>
<p>
  <img src="docs/segments.png" width="49%" alt="Segments" />
  <img src="docs/customer.png" width="49%" alt="Customer detail with nearest neighbours" />
</p>

## Run it

```bash
npm install
npm run pipeline   # SQL → feature selection → CV → test evaluation → src/data/*.json (~2 min)
npm run dev        # http://localhost:3000
```

The generated artifacts are committed, so `npm run dev` works without re-running the pipeline. Node 22+.

### Live scoring API

```bash
curl -X POST http://localhost:3000/api/predict -H 'content-type: application/json' -d '{
  "customer": { "geography": "Germany", "gender": "Female", "age": 54, "creditScore": 640, "tenure": 3,
                "balance": 128000, "numProducts": 1, "hasCrCard": true, "isActive": false, "estimatedSalary": 98000 },
  "whatIf": true }'
# → probability 0.896, High risk, 10 nearest neighbours, retention scenarios
```

Batch: `{ "customers": [ ... ] }` (up to 5,000 per request).

## Project structure

```
sql/                 DuckDB SQL: staging, split, features, segments
pipeline/train.ts    feature selection, CV, test evaluation, artifacts
pipeline/metrics.ts  ROC/PR-AUC, calibration, gains, from first principles
src/lib/knn.ts       shared featurisation + KNN (training and serving)
src/data/            generated artifacts (metrics, segments, scores, model)
src/app/             Next.js App Router pages + /api/predict
```

## Limitations

- **Single snapshot.** The data has no timestamps, so the model predicts churn status, not time-to-churn. A production version would train on rolling windows.
- **Correlation, not causation.** What-if scenarios show how the score responds; measuring a retention action's real effect needs an experiment.
- **Currency.** Balances are shown in euros because customers are in France, Germany and Spain; the source data does not state a currency.

## Data

Bank Customer Churn (`Churn_Modelling.csv`): 10,000 customers of a European retail bank, a widely used public benchmark for churn modelling.

## Stack

DuckDB (SQL) · TypeScript · KNN from scratch · Next.js 16 (App Router) · React 19 · Recharts · Tailwind CSS · Vercel
