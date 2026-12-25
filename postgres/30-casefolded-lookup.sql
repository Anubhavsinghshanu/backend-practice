-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/30-casefolded-lookup.sql
-- ASCII identifier policy; not a Unicode normalization or email identity policy.
BEGIN;
CREATE TEMP TABLE aliases (id int PRIMARY KEY, alias text NOT NULL CHECK (alias ~ '^[A-Za-z0-9_-]+$'));
CREATE UNIQUE INDEX aliases_folded ON aliases (lower(alias COLLATE "C"));
INSERT INTO aliases VALUES (1,'Queue_Admin'),(2,'ReadOnly');
DO $$ BEGIN
  BEGIN
    INSERT INTO aliases VALUES (3,'QUEUE_ADMIN');
    RAISE EXCEPTION 'case-insensitive collision accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  IF (SELECT id FROM aliases WHERE lower(alias COLLATE "C") = lower('queue_ADMIN' COLLATE "C"))
    IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'lookup and uniqueness use different normalization';
  END IF;
  IF (SELECT alias FROM aliases WHERE id=1) IS DISTINCT FROM 'Queue_Admin' THEN
    RAISE EXCEPTION 'display spelling lost';
  END IF;
END $$;
ROLLBACK;
