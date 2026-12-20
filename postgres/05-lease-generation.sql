-- Run in a fresh disposable PostgreSQL session: psql -X -v ON_ERROR_STOP=1 -f postgres/05-lease-generation.sql
-- Sequential proof of a compare-and-set invariant, not a concurrent claim test.
BEGIN;
CREATE TEMP TABLE work_item (
  id integer PRIMARY KEY, generation integer NOT NULL, lease_until integer NOT NULL,
  state text NOT NULL CHECK (state IN ('leased', 'done'))
);
INSERT INTO work_item VALUES (7, 1, 10, 'leased');
DO $$
DECLARE affected integer;
BEGIN
  -- A replacement worker claims at tick 10, the first tick outside the old lease.
  UPDATE work_item SET generation = generation + 1, lease_until = 20
    WHERE id = 7 AND state = 'leased' AND lease_until <= 10;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'replacement claim failed'; END IF;

  UPDATE work_item SET state = 'done'
    WHERE id = 7 AND generation = 1 AND state = 'leased' AND lease_until > 11;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 0 THEN RAISE EXCEPTION 'stale generation completed the job'; END IF;

  UPDATE work_item SET state = 'done'
    WHERE id = 7 AND generation = 2 AND state = 'leased' AND lease_until > 11;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected <> 1 THEN RAISE EXCEPTION 'current generation could not complete'; END IF;
END $$;
ROLLBACK;
