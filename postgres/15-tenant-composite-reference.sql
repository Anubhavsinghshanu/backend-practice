-- Run: psql -v ON_ERROR_STOP=1 -f postgres/15-tenant-composite-reference.sql
-- An item that exists for one tenant is not a valid reference for another.
BEGIN;
CREATE TEMP TABLE practice_item (
  tenant_id int, item_id int, PRIMARY KEY (tenant_id, item_id)
);
CREATE TEMP TABLE practice_line (
  tenant_id int NOT NULL, item_id int NOT NULL,
  FOREIGN KEY (tenant_id, item_id) REFERENCES practice_item
);
INSERT INTO practice_item VALUES (1, 10), (2, 20);
INSERT INTO practice_line VALUES (2, 20);

DO $$
BEGIN
  BEGIN
    INSERT INTO practice_line VALUES (2, 10);
    RAISE EXCEPTION 'cross-tenant reference was accepted';
  EXCEPTION WHEN foreign_key_violation THEN
    NULL;
  END;
  IF (SELECT count(*) FROM practice_line) <> 1 THEN
    RAISE EXCEPTION 'valid reference was not preserved';
  END IF;
END $$;
ROLLBACK;
