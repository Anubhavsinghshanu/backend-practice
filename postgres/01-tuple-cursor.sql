-- Run against disposable PostgreSQL: psql -X -v ON_ERROR_STOP=1 -f postgres/01-tuple-cursor.sql
-- This file only uses temporary tables and rolls back its changes.
BEGIN;
CREATE TEMP TABLE practice_events (id integer PRIMARY KEY, happened_at timestamptz NOT NULL);
INSERT INTO practice_events VALUES
  (20, '2026-01-01 10:00+00'), (10, '2026-01-01 10:00+00'),
  (30, '2026-01-02 10:00+00'), (40, '2026-01-03 10:00+00');
CREATE INDEX ON practice_events (happened_at, id);

DO $$
DECLARE
  anchor_time timestamptz;
  anchor_id integer;
  page integer[];
BEGIN
  SELECT happened_at, id INTO STRICT anchor_time, anchor_id
    FROM practice_events ORDER BY happened_at, id LIMIT 1;
  IF anchor_id IS DISTINCT FROM 10 THEN RAISE EXCEPTION 'wrong first key'; END IF;
  SELECT array_agg(id ORDER BY happened_at, id) INTO page FROM (
    SELECT id, happened_at FROM practice_events
     WHERE (happened_at, id) > (anchor_time, anchor_id)
     ORDER BY happened_at, id LIMIT 2
  ) AS next_page;
  IF page IS DISTINCT FROM ARRAY[20, 30] THEN RAISE EXCEPTION 'wrong page: %', page; END IF;
END $$;
ROLLBACK;
