-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/10-bounded-job-retention.sql
-- Exercises retention selection, not concurrent cleanup.
BEGIN;
CREATE TEMP TABLE jobs (id integer PRIMARY KEY, state text NOT NULL, finished_at timestamptz);
INSERT INTO jobs VALUES
  (3, 'done', '2026-03-01T00:00:00Z'), (2, 'done', '2026-03-01T00:00:00Z'),
  (1, 'done', '2026-02-28T00:00:00Z'), (4, 'done', '2026-03-02T00:00:00Z'),
  (5, 'dead_letter', '2026-02-28T00:00:00Z'), (6, 'running', NULL), (7, 'queued', NULL);

CREATE FUNCTION pg_temp.prune(cutoff timestamptz, batch_size integer)
RETURNS integer[] LANGUAGE sql AS $$
  WITH candidates AS (
    SELECT id FROM jobs WHERE state = 'done' AND finished_at < cutoff
    ORDER BY finished_at, id LIMIT batch_size
  ), removed AS (
    DELETE FROM jobs USING candidates WHERE jobs.id = candidates.id RETURNING jobs.id
  )
  SELECT COALESCE(array_agg(id ORDER BY id), ARRAY[]::integer[]) FROM removed;
$$;

DO $$ BEGIN
  IF pg_temp.prune('2026-03-02T00:00:00Z', 2) IS DISTINCT FROM ARRAY[1,2]
  THEN RAISE EXCEPTION 'expected the oldest two jobs'; END IF;
  IF pg_temp.prune('2026-03-02T00:00:00Z', 2) IS DISTINCT FROM ARRAY[3]
  THEN RAISE EXCEPTION 'expected one remaining expired job'; END IF;
  IF pg_temp.prune('2026-03-02T00:00:00Z', 2) IS DISTINCT FROM ARRAY[]::integer[]
  THEN RAISE EXCEPTION 'cleanup should now be a no-op'; END IF;
  IF (SELECT array_agg(id ORDER BY id) FROM jobs) IS DISTINCT FROM ARRAY[4,5,6,7]
  THEN RAISE EXCEPTION 'retention deleted a protected job'; END IF;
END $$;
ROLLBACK;
