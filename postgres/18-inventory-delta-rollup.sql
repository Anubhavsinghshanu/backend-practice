-- Run: psql -v ON_ERROR_STOP=1 -f postgres/18-inventory-delta-rollup.sql
-- Aggregate a staged batch to one source row per target before UPDATE FROM.
BEGIN;
CREATE TEMP TABLE practice_inventory (sku int PRIMARY KEY, available int NOT NULL CHECK (available >= 0));
CREATE TEMP TABLE practice_delta (sku int NOT NULL REFERENCES practice_inventory, quantity int NOT NULL);
INSERT INTO practice_inventory VALUES (1, 10), (2, 4), (3, 8);
INSERT INTO practice_delta VALUES (1, -4), (1, 3), (1, -2), (2, 1), (2, -1);

WITH totals AS (
  SELECT sku, sum(quantity) AS net
  FROM practice_delta
  GROUP BY sku
  HAVING sum(quantity) <> 0
)
UPDATE practice_inventory AS i SET available = i.available + totals.net
FROM totals WHERE i.sku = totals.sku;

DO $$
BEGIN
  IF (SELECT array_agg(available ORDER BY sku) FROM practice_inventory)
    IS DISTINCT FROM ARRAY[7, 4, 8] THEN
    RAISE EXCEPTION 'staged deltas were not applied exactly once per SKU';
  END IF;
END $$;
ROLLBACK;
-- This is a single batch application, not a replay-safe batch ingestion protocol.
