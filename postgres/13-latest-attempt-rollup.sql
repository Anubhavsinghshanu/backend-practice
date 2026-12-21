-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/13-latest-attempt-rollup.sql
BEGIN;
CREATE TEMP TABLE attempts (
  job_id integer, attempt_no integer, ended_at timestamptz NOT NULL, outcome text NOT NULL,
  PRIMARY KEY (job_id, attempt_no)
);
INSERT INTO attempts VALUES
  (1, 2, '2026-03-01T10:00Z', 'success'),
  (1, 1, '2026-03-01T10:00Z', 'failed'),
  (2, 1, '2026-03-01T10:01Z', 'failed'),
  (3, 1, '2026-03-01T10:02Z', 'success'),
  (4, 1, '2026-03-01T10:04Z', 'failed'),
  (4, 2, '2026-03-01T10:03Z', 'success'); -- timestamps may arrive out of order
DO $$
DECLARE report jsonb;
BEGIN
  WITH stats AS (
    SELECT job_id, outcome,
      row_number() OVER (PARTITION BY job_id ORDER BY attempt_no DESC) AS rank,
      count(*) OVER (PARTITION BY job_id) AS attempt_count,
      count(*) FILTER (WHERE outcome = 'failed') OVER (PARTITION BY job_id) AS failures
    FROM attempts
  )
  SELECT jsonb_object_agg(job_id, jsonb_build_array(outcome, attempt_count, failures))
    INTO report FROM stats WHERE rank = 1;
  IF report IS DISTINCT FROM '{"1":["success",2,1],"2":["failed",1,1],"3":["success",1,0],"4":["success",2,1]}'::jsonb
  THEN RAISE EXCEPTION 'incorrect latest status or attempt counts: %', report; END IF;
END $$;
ROLLBACK;
