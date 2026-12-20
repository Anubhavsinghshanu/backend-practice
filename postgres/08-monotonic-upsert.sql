-- Run in a fresh disposable PostgreSQL session: psql -X -v ON_ERROR_STOP=1 -f postgres/08-monotonic-upsert.sql
BEGIN;
CREATE TEMP TABLE device_state (id integer PRIMARY KEY, version integer NOT NULL, reading text NOT NULL);
CREATE FUNCTION pg_temp.ingest(p_id integer, p_version integer, p_reading text)
RETURNS void LANGUAGE SQL AS $$
  INSERT INTO device_state AS current (id, version, reading) VALUES (p_id, p_version, p_reading)
    ON CONFLICT (id) DO UPDATE SET version = excluded.version, reading = excluded.reading
    WHERE excluded.version > current.version;
$$;
DO $$ BEGIN
  PERFORM pg_temp.ingest(1, 10, 'first');
  PERFORM pg_temp.ingest(1, 12, 'current');
  PERFORM pg_temp.ingest(1, 11, 'stale');
  PERFORM pg_temp.ingest(1, 12, 'same-version replay');
  PERFORM pg_temp.ingest(2, 1, 'independent');
  IF (SELECT jsonb_object_agg(id, jsonb_build_array(version, reading)) FROM device_state)
    IS DISTINCT FROM '{"1":[12,"current"],"2":[1,"independent"]}'::jsonb THEN
    RAISE EXCEPTION 'an older or equal version changed the snapshot';
  END IF;
END $$;
ROLLBACK;
