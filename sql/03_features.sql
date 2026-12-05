-- 03 · Feature engineering
-- Encode categoricals, add domain features, then z-score every feature using
-- statistics from the TRAINING split only (no test-set leakage). KNN is
-- distance-based, so putting features on one scale is essential.
CREATE OR REPLACE TABLE features_raw AS
SELECT
    c.customer_id,
    s.split,
    c.churned,
    -- numeric
    c.age::DOUBLE                                  AS age,
    c.credit_score::DOUBLE                         AS credit_score,
    c.tenure::DOUBLE                               AS tenure,
    c.balance / 1000.0                             AS balance_k,
    c.est_salary / 1000.0                          AS salary_k,
    c.num_products::DOUBLE                         AS num_products,
    -- binary / one-hot (France is the reference geography)
    c.is_active::DOUBLE                            AS is_active,
    c.has_cr_card::DOUBLE                          AS has_cr_card,
    (c.gender = 'Female')::INTEGER::DOUBLE         AS is_female,
    (c.geography = 'Germany')::INTEGER::DOUBLE     AS geo_germany,
    (c.geography = 'Spain')::INTEGER::DOUBLE       AS geo_spain,
    -- engineered
    (c.balance = 0)::INTEGER::DOUBLE               AS zero_balance,
    LEAST(c.balance / NULLIF(c.est_salary, 0), 5)  AS balance_to_salary,
    (c.num_products >= 3)::INTEGER::DOUBLE         AS products_3plus,
    (c.age >= 50 AND c.is_active = 0)::INTEGER::DOUBLE AS senior_inactive
FROM customers c
JOIN split s USING (customer_id);

-- Long format makes the scaling generic: one mean/std per feature.
CREATE OR REPLACE TABLE features_long AS
UNPIVOT features_raw
ON COLUMNS(* EXCLUDE (customer_id, split, churned))
INTO NAME feature VALUE value;

CREATE OR REPLACE TABLE feature_stats AS
SELECT feature,
       AVG(value)         AS mean,
       STDDEV_SAMP(value) AS std
FROM features_long
WHERE split = 'train'
GROUP BY feature;

CREATE OR REPLACE TABLE features_scaled AS
SELECT l.customer_id, l.split, l.churned, l.feature,
       (l.value - s.mean) / NULLIF(s.std, 0) AS z
FROM features_long l
JOIN feature_stats s USING (feature);
