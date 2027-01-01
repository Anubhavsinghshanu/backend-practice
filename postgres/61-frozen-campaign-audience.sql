-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/61-frozen-campaign-audience.sql
-- Freeze the candidate set once per campaign revision for repeatable jobs.
-- Current dispatch permission MUST still be checked separately (exercise 58).
BEGIN;
CREATE TEMP TABLE eligible(recipient int PRIMARY KEY);
CREATE TEMP TABLE campaign_revision(campaign int,revision int,PRIMARY KEY(campaign,revision));
CREATE TEMP TABLE audience(campaign int,revision int,recipient int,
 PRIMARY KEY(campaign,revision,recipient),FOREIGN KEY(campaign,revision) REFERENCES campaign_revision);
INSERT INTO eligible VALUES(1),(2);
CREATE FUNCTION pg_temp.freeze(c int,v int) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO campaign_revision VALUES(c,v) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN false; END IF;
 INSERT INTO audience SELECT c,v,recipient FROM eligible;
 RETURN true;
END $$;
DO $$ BEGIN
 IF NOT pg_temp.freeze(1,1) THEN RAISE EXCEPTION 'first capture failed'; END IF;
 DELETE FROM eligible WHERE recipient=1; INSERT INTO eligible VALUES(3);
 IF pg_temp.freeze(1,1) OR NOT pg_temp.freeze(1,2) THEN RAISE EXCEPTION 'unexpected capture outcome'; END IF;
 IF (SELECT array_agg(recipient ORDER BY recipient) FROM audience WHERE campaign=1 AND revision=1)
   IS DISTINCT FROM ARRAY[1,2] OR
    (SELECT array_agg(recipient ORDER BY recipient) FROM audience WHERE campaign=1 AND revision=2)
   IS DISTINCT FROM ARRAY[2,3] THEN RAISE EXCEPTION 'candidate set drifted'; END IF;
 DELETE FROM eligible;
 IF NOT pg_temp.freeze(2,1) THEN RAISE EXCEPTION 'empty set must be recorded'; END IF;
 INSERT INTO eligible VALUES(4);
 IF pg_temp.freeze(2,1) OR EXISTS(SELECT FROM audience WHERE campaign=2) THEN
  RAISE EXCEPTION 'empty audience was recaptured';
 END IF;
END $$;
ROLLBACK;
