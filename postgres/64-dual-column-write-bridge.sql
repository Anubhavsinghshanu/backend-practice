-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/64-dual-column-write-bridge.sql
-- A temporary bridge for two application versions writing equivalent fields.
-- Reject conflicting dual writes; preserve the old reader until cutover.
BEGIN;
CREATE TEMP TABLE profile(id int PRIMARY KEY,old_label text,new_label text,
 CHECK(old_label IS NOT DISTINCT FROM new_label));
CREATE FUNCTION pg_temp.bridge() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.old_label IS NULL THEN NEW.old_label:=NEW.new_label;
   ELSIF NEW.new_label IS NULL THEN NEW.new_label:=NEW.old_label;
   END IF;
 ELSE
   IF NEW.old_label IS DISTINCT FROM OLD.old_label AND NEW.new_label IS NOT DISTINCT FROM OLD.new_label THEN
     NEW.new_label:=NEW.old_label;
   ELSIF NEW.new_label IS DISTINCT FROM OLD.new_label AND NEW.old_label IS NOT DISTINCT FROM OLD.old_label THEN
     NEW.old_label:=NEW.new_label;
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER bridge BEFORE INSERT OR UPDATE ON profile FOR EACH ROW EXECUTE FUNCTION pg_temp.bridge();
DO $$ BEGIN
 INSERT INTO profile(id,old_label) VALUES(1,'old client');
 INSERT INTO profile(id,new_label) VALUES(2,'new client');
 UPDATE profile SET old_label='old update' WHERE id=2;
 UPDATE profile SET new_label='new update' WHERE id=1;
 IF (SELECT array_agg(old_label ORDER BY id) FROM profile) IS DISTINCT FROM ARRAY['new update','old update'] THEN
  RAISE EXCEPTION 'bridge dropped an old or new client write';
 END IF;
 UPDATE profile SET new_label=NULL WHERE id=1;
 IF EXISTS(SELECT FROM profile WHERE id=1 AND (old_label IS NOT NULL OR new_label IS NOT NULL)) THEN
  RAISE EXCEPTION 'explicit clear did not propagate';
 END IF;
 BEGIN
  UPDATE profile SET old_label='one',new_label='two' WHERE id=2;
  RAISE EXCEPTION 'conflicting dual write accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 IF (SELECT new_label FROM profile WHERE id=2)<>'old update' THEN RAISE EXCEPTION 'conflict mutated row'; END IF;
END $$;
ROLLBACK;
