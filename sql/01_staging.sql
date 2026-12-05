-- 01 · Staging
-- Load the raw CSV with explicit types and snake_case names. Every downstream
-- step reads from this clean, typed table, never from the raw file.
CREATE OR REPLACE TABLE customers AS
SELECT
    CAST(CustomerId      AS BIGINT)  AS customer_id,
    Surname                          AS surname,
    CAST(CreditScore     AS INTEGER) AS credit_score,
    Geography                        AS geography,
    Gender                           AS gender,
    CAST(Age             AS INTEGER) AS age,
    CAST(Tenure          AS INTEGER) AS tenure,
    CAST(Balance         AS DOUBLE)  AS balance,
    CAST(NumOfProducts   AS INTEGER) AS num_products,
    CAST(HasCrCard       AS INTEGER) AS has_cr_card,
    CAST(IsActiveMember  AS INTEGER) AS is_active,
    CAST(EstimatedSalary AS DOUBLE)  AS est_salary,
    CAST(Exited          AS INTEGER) AS churned
FROM read_csv_auto('data/raw/Churn_Modelling.csv', header = true);

-- Data-quality report: row count, duplicate keys, missing values, class balance.
CREATE OR REPLACE TABLE data_quality AS
SELECT
    COUNT(*)                                             AS rows,
    COUNT(*) - COUNT(DISTINCT customer_id)               AS duplicate_ids,
    COUNT(*) FILTER (WHERE credit_score IS NULL OR age IS NULL OR balance IS NULL
                        OR geography IS NULL OR gender IS NULL OR churned IS NULL) AS rows_with_nulls,
    SUM(churned)                                         AS churned,
    ROUND(AVG(churned), 4)                               AS churn_rate,
    MIN(age) AS min_age, MAX(age) AS max_age,
    MIN(credit_score) AS min_credit, MAX(credit_score) AS max_credit
FROM customers;
