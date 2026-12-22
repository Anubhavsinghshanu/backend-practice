-- Run: psql -v ON_ERROR_STOP=1 -f postgres/14-savepoint-import.sql
-- Recover from an application-level rejected row without rolling back the import.
BEGIN;
CREATE TEMP TABLE practice_import (id int PRIMARY KEY, label text NOT NULL);
INSERT INTO practice_import VALUES (1, 'first');
SAVEPOINT candidate;
INSERT INTO practice_import VALUES (2, 'draft');
-- The application decides the draft should not be imported.
ROLLBACK TO SAVEPOINT candidate;
RELEASE SAVEPOINT candidate;
INSERT INTO practice_import VALUES (2, 'accepted'), (3, 'last');
COMMIT;

DO $$
BEGIN
  IF (SELECT array_agg(label ORDER BY id) FROM practice_import)
    IS DISTINCT FROM ARRAY['first', 'accepted', 'last'] THEN
    RAISE EXCEPTION 'savepoint did not preserve the expected rows';
  END IF;
END $$;
DROP TABLE practice_import;
