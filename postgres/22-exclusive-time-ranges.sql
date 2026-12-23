-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/22-exclusive-time-ranges.sql
-- One synthetic resource: enforce non-overlapping [start,end) reservations.
BEGIN;
CREATE TEMP TABLE reservations (
  id int PRIMARY KEY,
  slot tstzrange NOT NULL CONSTRAINT finite_half_open CHECK (
    NOT isempty(slot) AND NOT lower_inf(slot) AND NOT upper_inf(slot)
    AND lower_inc(slot) AND NOT upper_inc(slot)),
  CONSTRAINT no_overlap EXCLUDE USING gist (slot WITH &&)
);
INSERT INTO reservations VALUES
  (1,tstzrange('2026-01-01 09:00+00','2026-01-01 10:00+00','[)')),
  (2,tstzrange('2026-01-01 10:00+00','2026-01-01 11:00+00','[)'));
DO $$ DECLARE violated text;
BEGIN
  BEGIN
    INSERT INTO reservations VALUES
      (3,tstzrange('2026-01-01 09:30+00','2026-01-01 10:30+00','[)'));
  EXCEPTION WHEN exclusion_violation THEN
    GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
  END;
  IF violated IS DISTINCT FROM 'no_overlap' THEN RAISE EXCEPTION 'overlap allowed'; END IF;
  violated := NULL;
  BEGIN
    INSERT INTO reservations VALUES
      (5,tstzrange('2026-01-01 12:00+00','2026-01-01 13:00+00','[]'));
  EXCEPTION WHEN check_violation THEN
    GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
  END;
  IF violated IS DISTINCT FROM 'finite_half_open' THEN RAISE EXCEPTION 'non-half-open slot allowed'; END IF;
  DELETE FROM reservations WHERE id=1;
  INSERT INTO reservations VALUES
    (4,tstzrange('2026-01-01 09:00+00','2026-01-01 10:00+00','[)'));
  IF (SELECT array_agg(id ORDER BY id) FROM reservations) IS DISTINCT FROM ARRAY[2,4]
  THEN RAISE EXCEPTION 'boundary reuse failed'; END IF;
END $$;
ROLLBACK;
