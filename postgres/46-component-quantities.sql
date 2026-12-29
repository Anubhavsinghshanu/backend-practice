-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/46-component-quantities.sql
-- Multiply component quantities along each path, then sum across shared leaves.
-- The fixture is an acyclic bill of materials; production writes must enforce that.
BEGIN;
CREATE TEMP TABLE part_edge(parent text, child text, qty int NOT NULL CHECK(qty>0), PRIMARY KEY(parent,child));
INSERT INTO part_edge VALUES('kit','case',2),('kit','board',1),('case','screw',4),('board','screw',3),('board','chip',2);
CREATE TEMP VIEW requirements AS
WITH RECURSIVE walk(part,qty) AS (
  SELECT 'kit'::text,1::bigint
  UNION ALL SELECT e.child,w.qty*e.qty FROM walk w JOIN part_edge e ON e.parent=w.part
)
SELECT w.part,sum(w.qty) AS qty FROM walk w
WHERE NOT EXISTS(SELECT 1 FROM part_edge e WHERE e.parent=w.part)
GROUP BY w.part;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_object_agg(part,qty) INTO actual FROM requirements;
 IF actual IS DISTINCT FROM '{"chip":2,"screw":11}'::jsonb THEN
   RAISE EXCEPTION 'incorrect leaf requirements: %',actual;
 END IF;
END $$;
ROLLBACK;
