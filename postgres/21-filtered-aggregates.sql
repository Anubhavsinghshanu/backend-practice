-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/21-filtered-aggregates.sql
-- Aggregate status counts and successful duration without separate joins.
BEGIN;
CREATE TEMP TABLE jobs (id int PRIMARY KEY, queue text NOT NULL,
    status text NOT NULL, elapsed_ms int);
INSERT INTO jobs VALUES
  (1,'report','done',100),(2,'report','done',300),
  (3,'report','failed',500),(4,'report','waiting',NULL),
  (5,'billing','waiting',NULL);
CREATE TEMP VIEW queue_summary AS
 SELECT queue, count(*) AS total, count(*) FILTER (WHERE status='done') AS done,
 count(*) FILTER (WHERE status='failed') AS failed,
 avg(elapsed_ms) FILTER (WHERE status='done') AS avg_success_ms
 FROM jobs GROUP BY queue;
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM queue_summary WHERE queue='report' AND total=4
      AND done=2 AND failed=1 AND avg_success_ms=200)
 OR NOT EXISTS (SELECT FROM queue_summary WHERE queue='billing' AND total=1
      AND done=0 AND failed=0 AND avg_success_ms IS NULL)
 THEN RAISE EXCEPTION 'status counts or unknown average are wrong'; END IF;
END $$;
ROLLBACK;
