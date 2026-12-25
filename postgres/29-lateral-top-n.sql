-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/29-lateral-top-n.sql
-- A lateral limit applies separately to each parent, including parents with no jobs.
BEGIN;
CREATE TEMP TABLE teams (id int PRIMARY KEY);
CREATE TEMP TABLE jobs (id int PRIMARY KEY, team_id int REFERENCES teams, created_at timestamptz NOT NULL);
INSERT INTO teams VALUES (1),(2),(3);
INSERT INTO jobs VALUES (11,1,'2026-01-01Z'),(12,1,'2026-01-02Z'),(13,1,'2026-01-02Z'),
 (21,2,'2026-01-01Z');
DO $$
DECLARE result jsonb;
BEGIN
  SELECT jsonb_agg(jsonb_build_array(t.id,j.id) ORDER BY t.id, j.created_at DESC, j.id DESC)
  INTO result FROM teams t
  LEFT JOIN LATERAL (
    SELECT id, created_at FROM jobs WHERE team_id = t.id
    ORDER BY created_at DESC,id DESC LIMIT 2
  ) j ON true;
  IF result IS DISTINCT FROM '[[1,13],[1,12],[2,21],[3,null]]'::jsonb THEN
    RAISE EXCEPTION 'wrong per-team limit: %',result;
  END IF;
END $$;
ROLLBACK;
