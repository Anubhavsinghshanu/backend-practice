-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/12-schedule-occurrence-window.sql
-- A caller supplies half-open UTC windows aligned to whole minutes.
BEGIN;
CREATE TEMP TABLE scheduled_runs (
  task_id text NOT NULL, due_at timestamptz NOT NULL, PRIMARY KEY (task_id, due_at)
);
CREATE FUNCTION pg_temp.backfill(task text, range_start timestamptz, range_end timestamptz)
RETURNS integer LANGUAGE sql AS $$
  WITH inserted AS (
    INSERT INTO scheduled_runs (task_id, due_at)
    SELECT task, tick FROM generate_series(range_start, range_end, interval '1 minute') AS series(tick)
    WHERE tick < range_end ON CONFLICT DO NOTHING RETURNING due_at
  ) SELECT count(*)::integer FROM inserted;
$$;
DO $$ BEGIN
  IF pg_temp.backfill('report', '2026-03-01T10:00Z', '2026-03-01T10:03Z') <> 3
  THEN RAISE EXCEPTION 'first window should contain exactly three instants'; END IF;
  IF pg_temp.backfill('report', '2026-03-01T10:02Z', '2026-03-01T10:04Z') <> 1
  THEN RAISE EXCEPTION 'overlap should insert only the missing instant'; END IF;
  IF pg_temp.backfill('report', '2026-03-01T15:30+05:30', '2026-03-01T15:34+05:30') <> 0
  THEN RAISE EXCEPTION 'same instants in a different offset should be a replay'; END IF;
  IF pg_temp.backfill('cleanup', '2026-03-01T10:03Z', '2026-03-01T10:04Z') <> 1
  THEN RAISE EXCEPTION 'second task did not get its own occurrence'; END IF;
  IF pg_temp.backfill('cleanup', '2026-03-01T10:04Z', '2026-03-01T10:04Z') <> 0
     OR (SELECT count(*) FROM scheduled_runs) <> 5
  THEN RAISE EXCEPTION 'half-open boundary failed'; END IF;
END $$;
ROLLBACK;
