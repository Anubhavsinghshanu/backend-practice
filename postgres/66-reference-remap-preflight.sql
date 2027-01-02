-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/66-reference-remap-preflight.sql
-- Before replacing legacy references, report missing and ambiguous mappings
-- rather than letting an UPDATE FROM choose an arbitrary matching row.
BEGIN;
CREATE TEMP TABLE target(id int PRIMARY KEY);
CREATE TEMP TABLE candidate(legacy_code text,target_id int REFERENCES target,PRIMARY KEY(legacy_code,target_id));
CREATE TEMP TABLE source(id int PRIMARY KEY,legacy_code text,target_id int REFERENCES target);
INSERT INTO target VALUES(10),(20),(30);
INSERT INTO candidate VALUES('alpha',10),('beta',20),('beta',30);
INSERT INTO source VALUES(1,'alpha',NULL),(2,'beta',NULL),(3,'missing',NULL),(4,'alpha',30);
CREATE TEMP VIEW mapping AS
SELECT s.id,s.target_id AS current_target,count(c.target_id) matches,min(c.target_id) candidate_target
FROM source s LEFT JOIN candidate c USING(legacy_code) GROUP BY s.id,s.target_id;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(id,matches) ORDER BY id) INTO actual FROM mapping WHERE current_target IS NULL;
 IF actual IS DISTINCT FROM '[[1,1],[2,2],[3,0]]'::jsonb THEN RAISE EXCEPTION 'preflight lost ambiguity: %',actual; END IF;
 UPDATE source s SET target_id=m.candidate_target FROM mapping m WHERE s.id=m.id AND s.target_id IS NULL AND m.matches=1;
 SELECT jsonb_agg(jsonb_build_array(id,target_id) ORDER BY id) INTO actual FROM source;
 IF actual IS DISTINCT FROM '[[1,10],[2,null],[3,null],[4,30]]'::jsonb THEN RAISE EXCEPTION 'unsafe remap: %',actual; END IF;
END $$;
ROLLBACK;
