-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/40-conditional-upsert.sql
-- Identical repeated imports must not create new revisions; NULL is a real value.
BEGIN;
CREATE TEMP TABLE setting(id int PRIMARY KEY, value text, revision int NOT NULL DEFAULT 1);
INSERT INTO setting(id,value) VALUES(1,'old'),(2,NULL);
DO $$
DECLARE n int; actual jsonb;
BEGIN
 INSERT INTO setting AS s(id,value) VALUES (1,'old'),(2,NULL),(3,'new')
 ON CONFLICT(id) DO UPDATE SET value=EXCLUDED.value, revision=s.revision+1
 WHERE s.value IS DISTINCT FROM EXCLUDED.value;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>1 THEN RAISE EXCEPTION 'identical replay should only insert new row'; END IF;
 INSERT INTO setting AS s(id,value) VALUES (1,NULL),(2,'new'),(3,'new')
 ON CONFLICT(id) DO UPDATE SET value=EXCLUDED.value, revision=s.revision+1
 WHERE s.value IS DISTINCT FROM EXCLUDED.value;
 GET DIAGNOSTICS n=ROW_COUNT;
 IF n<>2 THEN RAISE EXCEPTION 'only two settings changed'; END IF;
 SELECT jsonb_agg(jsonb_build_array(id,value,revision) ORDER BY id) INTO actual FROM setting;
 IF actual IS DISTINCT FROM '[[1,null,2],[2,"new",2],[3,"new",1]]'::jsonb THEN
   RAISE EXCEPTION 'incorrect revisions: %', actual;
 END IF;
END $$;
ROLLBACK;
