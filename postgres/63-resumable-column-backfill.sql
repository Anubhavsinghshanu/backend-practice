-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/63-resumable-column-backfill.sql
-- Expand/backfill contract: new column is nullable during migration. Each
-- bounded batch revisits only outstanding rows and preserves newer values.
BEGIN;
CREATE TEMP TABLE account(id int PRIMARY KEY, legacy_label text NOT NULL, label_v2 text);
INSERT INTO account VALUES(1,'old one',NULL),(2,'old two',NULL),(3,'old three',NULL),(4,'old four','new four');
CREATE FUNCTION pg_temp.backfill(p_limit int) RETURNS int LANGUAGE plpgsql AS $$
DECLARE n int;
BEGIN
 IF p_limit IS NULL OR p_limit<1 THEN RAISE EXCEPTION 'invalid batch size'; END IF;
 WITH batch AS (
   SELECT id FROM account WHERE label_v2 IS NULL ORDER BY id LIMIT p_limit FOR UPDATE
 )
 UPDATE account a SET label_v2=a.legacy_label FROM batch b
 WHERE a.id=b.id AND a.label_v2 IS NULL;
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;
DO $$ BEGIN
 IF pg_temp.backfill(2)<>2 THEN RAISE EXCEPTION 'wrong first batch'; END IF;
 UPDATE account SET label_v2='new three' WHERE id=3;
 INSERT INTO account VALUES(5,'old five',NULL);
 IF pg_temp.backfill(2)<>1 OR pg_temp.backfill(2)<>0 THEN RAISE EXCEPTION 'not resumable'; END IF;
 IF (SELECT array_agg(label_v2 ORDER BY id) FROM account) IS DISTINCT FROM
   ARRAY['old one','old two','new three','new four','old five'] THEN
  RAISE EXCEPTION 'backfill overwrote a more recent value or missed a row';
 END IF;
END $$;
ROLLBACK;
