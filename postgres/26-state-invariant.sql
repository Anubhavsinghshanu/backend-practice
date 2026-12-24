-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/26-state-invariant.sql
-- Enforce a state/timestamp invariant regardless of the application write path.
BEGIN;
CREATE TEMP TABLE work_items (
  id int PRIMARY KEY, state text NOT NULL CHECK (state IN ('pending','done')),
  finished_at timestamptz,
  CHECK ((state = 'done') = (finished_at IS NOT NULL))
);
INSERT INTO work_items VALUES (1,'pending',NULL);
DO $$ DECLARE rejected boolean := false;
BEGIN
  BEGIN
    UPDATE work_items SET state='done' WHERE id=1;
  EXCEPTION WHEN check_violation THEN rejected := true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'done without finished_at accepted'; END IF;
  rejected := false;
  BEGIN
    INSERT INTO work_items VALUES (2,'pending','2026-01-01 00:00Z');
  EXCEPTION WHEN check_violation THEN rejected := true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'pending with finished_at accepted'; END IF;
  UPDATE work_items SET state='done',finished_at='2026-01-01 00:00Z' WHERE id=1;
  IF NOT EXISTS (SELECT FROM work_items WHERE id=1 AND state='done' AND finished_at IS NOT NULL)
  THEN RAISE EXCEPTION 'valid atomic transition failed'; END IF;
END $$;
ROLLBACK;
