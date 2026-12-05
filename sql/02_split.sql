-- 02 · Stratified train/test split (80/20)
-- Within each class, customers are ordered by a hash of their id and every
-- 5th one goes to the test set. This is deterministic (reproducible on every
-- run) and keeps the churn rate identical in train and test.
CREATE OR REPLACE TABLE split AS
SELECT
    customer_id,
    CASE WHEN ROW_NUMBER() OVER (PARTITION BY churned ORDER BY hash(customer_id)) % 5 = 0
         THEN 'test' ELSE 'train' END AS split
FROM customers;
