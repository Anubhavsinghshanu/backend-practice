-- Run against disposable PostgreSQL: psql -X -v ON_ERROR_STOP=1 -f postgres/03-one-active-reservation.sql
-- This file only uses temporary tables and rolls back its changes.
BEGIN;
CREATE TEMP TABLE practice_reservations (
  id integer PRIMARY KEY,
  resource_id integer NOT NULL,
  released_at timestamptz
);
CREATE UNIQUE INDEX practice_one_active ON practice_reservations (resource_id)
  WHERE released_at IS NULL;

INSERT INTO practice_reservations VALUES (1, 100, NULL), (2, 200, NULL);
DO $$
DECLARE
  violated_name text;
BEGIN
  BEGIN
    INSERT INTO practice_reservations VALUES (3, 100, NULL);
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS violated_name = CONSTRAINT_NAME;
  END;
  IF violated_name IS DISTINCT FROM 'practice_one_active' THEN
    RAISE EXCEPTION 'expected the active-reservation index, got %', violated_name;
  END IF;

  UPDATE practice_reservations SET released_at = '2026-01-01 10:00+00' WHERE id = 1;
  INSERT INTO practice_reservations VALUES (4, 100, NULL);
  IF (SELECT array_agg(id ORDER BY id) FROM practice_reservations WHERE resource_id = 100)
      IS DISTINCT FROM ARRAY[1, 4] OR NOT EXISTS (
        SELECT 1 FROM practice_reservations WHERE id = 4 AND released_at IS NULL
      ) THEN RAISE EXCEPTION 'release must preserve history and free the active slot'; END IF;
END $$;
ROLLBACK;
