-- Run in a fresh disposable PostgreSQL session: psql -X -v ON_ERROR_STOP=1 -f postgres/07-deferred-reference.sql
BEGIN;
CREATE TEMP TABLE batch_parent (id integer PRIMARY KEY);
CREATE TEMP TABLE batch_child (
  id integer PRIMARY KEY,
  parent_id integer CONSTRAINT batch_parent_fk REFERENCES batch_parent(id) DEFERRABLE INITIALLY DEFERRED
);
INSERT INTO batch_child VALUES (1, 7);
INSERT INTO batch_parent VALUES (7);
SET CONSTRAINTS batch_parent_fk IMMEDIATE;

DO $$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    SET CONSTRAINTS batch_parent_fk DEFERRED;
    INSERT INTO batch_child VALUES (2, 999);
    SET CONSTRAINTS batch_parent_fk IMMEDIATE;
  EXCEPTION WHEN foreign_key_violation THEN
    rejected := true;
  END;
  IF NOT rejected OR EXISTS (SELECT 1 FROM batch_child WHERE id = 2)
     OR NOT EXISTS (SELECT 1 FROM batch_child WHERE id = 1 AND parent_id = 7) THEN
    RAISE EXCEPTION 'deferred validation accepted an orphan or lost a valid row';
  END IF;
END $$;
ROLLBACK;
