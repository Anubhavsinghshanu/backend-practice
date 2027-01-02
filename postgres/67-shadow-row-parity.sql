-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/67-shadow-row-parity.sql
-- Compare old/new representations before read cutover, separating null from
-- a missing row and not letting aggregate equality hide swapped values.
BEGIN;
CREATE TEMP TABLE original(id int PRIMARY KEY,label text,active boolean);
CREATE TEMP TABLE migrated(id int PRIMARY KEY,label text,active boolean);
INSERT INTO original VALUES(1,'alpha',true),(2,'beta',false),(3,NULL,true),(4,'delta',true),(5,'same',false);
INSERT INTO migrated VALUES(1,'beta',true),(2,'alpha',false),(3,NULL,true),(5,'same',NULL),(6,'extra',true);
CREATE TEMP VIEW discrepancies AS
SELECT coalesce(o.id,m.id) id,
 CASE WHEN o.id IS NULL THEN 'extra' WHEN m.id IS NULL THEN 'missing' ELSE 'different' END issue
FROM original o FULL JOIN migrated m USING(id)
WHERE o.id IS NULL OR m.id IS NULL OR ROW(o.label,o.active) IS DISTINCT FROM ROW(m.label,m.active);
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(id,issue) ORDER BY id) INTO actual FROM discrepancies;
 IF actual IS DISTINCT FROM '[[1,"different"],[2,"different"],[4,"missing"],[5,"different"],[6,"extra"]]'::jsonb THEN
  RAISE EXCEPTION 'parity check missed discrepancy: %',actual;
 END IF;
 DELETE FROM migrated;INSERT INTO migrated SELECT * FROM original;
 IF EXISTS(SELECT FROM discrepancies) THEN RAISE EXCEPTION 'identical rows disagree'; END IF;
END $$;
ROLLBACK;
