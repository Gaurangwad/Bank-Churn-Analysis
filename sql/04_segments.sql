-- 04 · Segmentation
-- Business-facing views over the clean table: churn by every driver, a
-- geography × age heatmap, value × engagement tiers, and the riskiest
-- two-attribute segments found with GROUP BY CUBE.
CREATE OR REPLACE TABLE customers_labeled AS
SELECT *,
    CASE WHEN age < 30 THEN '18-29' WHEN age < 40 THEN '30-39' WHEN age < 50 THEN '40-49'
         WHEN age < 60 THEN '50-59' ELSE '60+' END                      AS age_band,
    CASE WHEN tenure <= 2 THEN '0-2 yrs' WHEN tenure <= 5 THEN '3-5 yrs'
         WHEN tenure <= 8 THEN '6-8 yrs' ELSE '9-10 yrs' END            AS tenure_band,
    CASE WHEN balance = 0 THEN 'Zero' WHEN balance < 50000 THEN '< 50k'
         WHEN balance < 100000 THEN '50k-100k' WHEN balance < 150000 THEN '100k-150k'
         ELSE '150k+' END                                              AS balance_tier,
    CASE WHEN credit_score < 580 THEN 'Poor (<580)' WHEN credit_score < 670 THEN 'Fair (580-669)'
         WHEN credit_score < 740 THEN 'Good (670-739)' ELSE 'Excellent (740+)' END AS credit_band,
    CASE WHEN is_active = 1 THEN 'Active' ELSE 'Inactive' END           AS activity,
    num_products || CASE WHEN num_products = 1 THEN ' product' ELSE ' products' END AS products_label
FROM customers;

-- Churn by a single driver (one table, `dimension` says which).
CREATE OR REPLACE TABLE churn_by_driver AS
SELECT 'Geography' AS dimension, geography AS segment, COUNT(*) AS customers, SUM(churned) AS churned, AVG(churned) AS churn_rate FROM customers_labeled GROUP BY ALL
UNION ALL SELECT 'Gender', gender, COUNT(*), SUM(churned), AVG(churned) FROM customers_labeled GROUP BY ALL
UNION ALL SELECT 'Age band', age_band, COUNT(*), SUM(churned), AVG(churned) FROM customers_labeled GROUP BY ALL
UNION ALL SELECT 'Products held', products_label, COUNT(*), SUM(churned), AVG(churned) FROM customers_labeled GROUP BY ALL
UNION ALL SELECT 'Activity', activity, COUNT(*), SUM(churned), AVG(churned) FROM customers_labeled GROUP BY ALL
UNION ALL SELECT 'Tenure', tenure_band, COUNT(*), SUM(churned), AVG(churned) FROM customers_labeled GROUP BY ALL
UNION ALL SELECT 'Balance tier', balance_tier, COUNT(*), SUM(churned), AVG(churned) FROM customers_labeled GROUP BY ALL
UNION ALL SELECT 'Credit band', credit_band, COUNT(*), SUM(churned), AVG(churned) FROM customers_labeled GROUP BY ALL;

-- Geography × age band heatmap.
CREATE OR REPLACE TABLE churn_geo_age AS
SELECT geography, age_band, COUNT(*) AS customers, AVG(churned) AS churn_rate
FROM customers_labeled
GROUP BY ALL;

-- Value × engagement: who holds the money, and how much of it walks out.
CREATE OR REPLACE TABLE value_engagement AS
SELECT balance_tier, activity,
       COUNT(*)                                   AS customers,
       AVG(churned)                               AS churn_rate,
       SUM(balance)                               AS total_balance,
       SUM(balance) FILTER (WHERE churned = 1)    AS churned_balance
FROM customers_labeled
GROUP BY ALL;

-- Riskiest two-attribute segments (min. 150 customers), ranked by lift over
-- the overall churn rate.
CREATE OR REPLACE TABLE top_risk_segments AS
WITH overall AS (SELECT AVG(churned) AS rate FROM customers_labeled),
cube AS (
    SELECT geography, age_band, activity, products_label, gender,
           COUNT(*) AS customers, AVG(churned) AS churn_rate, SUM(balance) AS total_balance
    FROM customers_labeled
    GROUP BY CUBE (geography, age_band, activity, products_label, gender)
)
SELECT
    concat_ws(' · ', geography, age_band, activity, products_label, gender) AS segment,
    customers, churn_rate, churn_rate / overall.rate AS lift, total_balance
FROM cube, overall
WHERE ((geography IS NOT NULL)::INT + (age_band IS NOT NULL)::INT + (activity IS NOT NULL)::INT
       + (products_label IS NOT NULL)::INT + (gender IS NOT NULL)::INT) = 2
  AND customers >= 150
ORDER BY churn_rate DESC
LIMIT 10;
