-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/41-reconcile-source-totals.sql
-- Aggregate each feed before joining; otherwise repeated entries multiply amounts.
-- Keep missing groups on either side distinct from zero-value matched groups.
BEGIN;
CREATE TEMP TABLE billed(ref text NOT NULL, cents int NOT NULL);
CREATE TEMP TABLE paid(ref text NOT NULL, cents int NOT NULL);
INSERT INTO billed VALUES('a',200),('a',300),('b',100),('d',0),('e',100);
INSERT INTO paid VALUES('a',100),('a',400),('c',70),('d',0),('e',90);
CREATE TEMP VIEW reconciliation AS
 WITH b AS (SELECT ref,sum(cents) AS total FROM billed GROUP BY ref),
      p AS (SELECT ref,sum(cents) AS total FROM paid GROUP BY ref)
 SELECT coalesce(b.ref,p.ref) AS ref,b.total AS invoice,p.total AS payment,
   CASE WHEN b.ref IS NULL THEN 'payment_only'
        WHEN p.ref IS NULL THEN 'invoice_only'
        WHEN b.total=p.total THEN 'matched'
        ELSE 'amount_mismatch' END AS state
 FROM b FULL OUTER JOIN p USING(ref);
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(ref,invoice,payment,state) ORDER BY ref)
 INTO actual FROM reconciliation;
 IF actual IS DISTINCT FROM '[["a",500,500,"matched"],["b",100,null,"invoice_only"],["c",null,70,"payment_only"],["d",0,0,"matched"],["e",100,90,"amount_mismatch"]]'::jsonb THEN
   RAISE EXCEPTION 'incorrect reconciliation: %',actual;
 END IF;
END $$;
ROLLBACK;
