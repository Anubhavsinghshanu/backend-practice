-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/28-cycle-safe-hierarchy.sql
-- Walk a legacy hierarchy without following cycles indefinitely.
BEGIN;
CREATE TEMP TABLE links (parent_id int, child_id int, PRIMARY KEY(parent_id,child_id));
INSERT INTO links VALUES (1,2),(2,3),(3,1),(2,4),(5,6);
DO $$ DECLARE reachable int[];
BEGIN
  WITH RECURSIVE walk(id,path) AS (
    SELECT 1,ARRAY[1]
    UNION ALL
    SELECT l.child_id,w.path || l.child_id
    FROM walk w JOIN links l ON l.parent_id=w.id
    WHERE NOT l.child_id = ANY(w.path)
  )
  SELECT array_agg(id ORDER BY id) INTO reachable FROM walk;
  IF reachable IS DISTINCT FROM ARRAY[1,2,3,4]
  THEN RAISE EXCEPTION 'unexpected hierarchy expansion: %', reachable; END IF;
END $$;
ROLLBACK;
