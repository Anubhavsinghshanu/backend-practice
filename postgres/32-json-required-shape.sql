-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/32-json-required-shape.sql
-- CHECK accepts UNKNOWN; IS TRUE makes a required JSON shape reject missing keys.
BEGIN;
CREATE TEMP TABLE job_specs (
  id int PRIMARY KEY, payload jsonb NOT NULL,
  CHECK ((jsonb_typeof(payload)='object' AND jsonb_typeof(payload->'kind')='string'
       AND length(payload->>'kind')>0 AND jsonb_typeof(payload->'args')='object') IS TRUE)
);
INSERT INTO job_specs VALUES (1,'{"kind":"render","args":{}}');
DO $$
DECLARE candidate jsonb;
BEGIN
  FOREACH candidate IN ARRAY ARRAY['{}','{"kind":"render"}','{"kind":null,"args":{}}',
    '{"kind":"","args":{}}','{"kind":7,"args":{}}','{"kind":"render","args":[]}','[]','null']::jsonb[]
  LOOP
    BEGIN
      INSERT INTO job_specs VALUES (2,candidate);
      RAISE EXCEPTION 'invalid shape passed: %',candidate;
    EXCEPTION WHEN check_violation THEN NULL;
    END;
  END LOOP;
  IF (SELECT count(*) FROM job_specs) <> 1 THEN RAISE EXCEPTION 'invalid row stored'; END IF;
END $$;
ROLLBACK;
