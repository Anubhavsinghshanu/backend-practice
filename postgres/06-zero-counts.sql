-- Run in a fresh disposable PostgreSQL session: psql -X -v ON_ERROR_STOP=1 -f postgres/06-zero-counts.sql
BEGIN;
CREATE TEMP TABLE team (id integer PRIMARY KEY);
CREATE TEMP TABLE work (id integer PRIMARY KEY, team_id integer REFERENCES team(id), state text);
INSERT INTO team VALUES (1), (2), (3);
INSERT INTO work VALUES (1,1,'done'), (2,1,'open'), (3,2,'open');

DO $$
DECLARE report jsonb;
BEGIN
  SELECT jsonb_object_agg(id, completed) INTO report
  FROM (
    SELECT t.id, count(w.id) FILTER (WHERE w.state = 'done') AS completed
    FROM team t LEFT JOIN work w ON w.team_id = t.id
    GROUP BY t.id
  ) counts;
  IF report IS DISTINCT FROM '{"1":1,"2":0,"3":0}'::jsonb THEN
    RAISE EXCEPTION 'expected teams with only open or no tasks: %', report;
  END IF;
END $$;
ROLLBACK;
