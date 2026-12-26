-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/36-optimistic-document-edit.sql
-- Two editors read a version; the first successful compare-and-update advances
-- it. This demonstrates the SQL predicate, not a concurrent connection test.
BEGIN;
CREATE TEMP TABLE document (
  id int PRIMARY KEY, body text NOT NULL, version int NOT NULL CHECK(version>0)
);
INSERT INTO document VALUES(1,'original',1);
DO $$
DECLARE new_version int; saved text; affected int;
BEGIN
  UPDATE document SET body='editor A',version=version+1 WHERE id=1 AND version=1
  RETURNING version INTO new_version;
  IF new_version IS DISTINCT FROM 2 THEN RAISE EXCEPTION 'first edit failed'; END IF;

  UPDATE document SET body='stale editor B',version=version+1 WHERE id=1 AND version=1;
  GET DIAGNOSTICS affected = ROW_COUNT;
  SELECT body INTO saved FROM document WHERE id=1;
  IF affected<>0 OR saved IS DISTINCT FROM 'editor A' THEN
    RAISE EXCEPTION 'stale edit overwrote newer data';
  END IF;

  UPDATE document SET body='reviewed edit B',version=version+1 WHERE id=1 AND version=2
  RETURNING version INTO new_version;
  IF new_version IS DISTINCT FROM 3 THEN RAISE EXCEPTION 'refreshed edit failed'; END IF;
END $$;
ROLLBACK;
