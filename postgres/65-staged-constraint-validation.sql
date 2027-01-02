-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/65-staged-constraint-validation.sql
-- NOT VALID permits historical violations while enforcing the check on new
-- writes. Repair old rows, validate, then make the invariant explicit.
BEGIN;
CREATE TEMP TABLE delivery(id int PRIMARY KEY,external_key text);
INSERT INTO delivery VALUES(1,NULL),(2,'d-2');
ALTER TABLE delivery ADD CONSTRAINT external_key_present CHECK(external_key IS NOT NULL) NOT VALID;
DO $$ BEGIN
 BEGIN
  INSERT INTO delivery VALUES(3,NULL);
  RAISE EXCEPTION 'new invalid row accepted';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
 BEGIN
  ALTER TABLE delivery VALIDATE CONSTRAINT external_key_present;
  RAISE EXCEPTION 'dirty legacy data was validated';
 EXCEPTION WHEN check_violation THEN NULL;
 END;
END $$;
UPDATE delivery SET external_key='legacy-1' WHERE id=1 AND external_key IS NULL;
ALTER TABLE delivery VALIDATE CONSTRAINT external_key_present;
ALTER TABLE delivery ALTER COLUMN external_key SET NOT NULL;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='delivery'::regclass AND conname='external_key_present' AND convalidated)
 OR NOT EXISTS(SELECT FROM pg_attribute WHERE attrelid='delivery'::regclass AND attname='external_key' AND attnotnull)
 OR (SELECT count(*) FROM delivery)<>2 THEN RAISE EXCEPTION 'constraint migration incomplete'; END IF;
END $$;
ROLLBACK;
