-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/37-match-all-required-tags.sql
-- A worker is eligible only if it has every requested capability. Extra tags
-- are allowed; an empty requirement set matches every worker.
BEGIN;
CREATE TEMP TABLE worker(id int PRIMARY KEY);
CREATE TEMP TABLE capability(worker_id int REFERENCES worker, tag text, PRIMARY KEY(worker_id,tag));
CREATE TEMP TABLE required(tag text PRIMARY KEY);
INSERT INTO worker VALUES(1),(2),(3),(4);
INSERT INTO capability VALUES(1,'sql'),(1,'http'),(2,'sql'),(3,'http'),(3,'sql'),(3,'queue');
INSERT INTO required VALUES('sql'),('http');
CREATE TEMP VIEW eligible AS
 SELECT w.id FROM worker w WHERE NOT EXISTS (
   SELECT 1 FROM required r WHERE NOT EXISTS (
     SELECT 1 FROM capability c WHERE c.worker_id=w.id AND c.tag=r.tag
   )
 );
DO $$
DECLARE matched int[];
BEGIN
 SELECT array_agg(id ORDER BY id) INTO matched FROM eligible;
 IF matched IS DISTINCT FROM ARRAY[1,3] THEN RAISE EXCEPTION 'wrong all-tag matches: %',matched; END IF;
 INSERT INTO required VALUES('unavailable');
 IF EXISTS(SELECT 1 FROM eligible) THEN RAISE EXCEPTION 'missing capability allowed'; END IF;
 DELETE FROM required;
 SELECT array_agg(id ORDER BY id) INTO matched FROM eligible;
 IF matched IS DISTINCT FROM ARRAY[1,2,3,4] THEN RAISE EXCEPTION 'empty requirement mismatch'; END IF;
END $$;
ROLLBACK;
