-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/34-zero-filled-time-buckets.sql
-- Fixed UTC buckets over a half-open report window; missing hours count as zero.
BEGIN;
CREATE TEMP TABLE request_log(at timestamptz NOT NULL);
INSERT INTO request_log VALUES
 ('2027-01-01 00:00+00'),('2027-01-01 00:59:59+00'),
 ('2027-01-01 02:00+00'),('2027-01-01 03:00+00'),('2026-12-31 23:59+00');
DO $$
DECLARE counts bigint[];
BEGIN
  WITH bounds AS (
    SELECT '2027-01-01 00:00+00'::timestamptz AS start_at,
           '2027-01-01 03:00+00'::timestamptz AS end_at
  ), buckets AS (
    SELECT generate_series(start_at,end_at-interval '1 hour',interval '1 hour') AS bucket
    FROM bounds
  ), observed AS (
    SELECT date_bin(interval '1 hour',at,start_at) AS bucket,count(*) AS n
    FROM request_log CROSS JOIN bounds
    WHERE at>=start_at AND at<end_at GROUP BY 1
  )
  SELECT array_agg(coalesce(n,0) ORDER BY b.bucket) INTO counts
  FROM buckets b LEFT JOIN observed o USING(bucket);
  IF counts IS DISTINCT FROM ARRAY[2,0,1]::bigint[] THEN
    RAISE EXCEPTION 'wrong bucket counts: %',counts;
  END IF;
END $$;
ROLLBACK;
