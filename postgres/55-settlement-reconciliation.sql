-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/55-settlement-reconciliation.sql
-- Compare one settlement line per payment and currency; surface missing rows
-- on either side, and never add amounts across currencies.
BEGIN;
CREATE TEMP TABLE expected(payment text,currency text,amount bigint NOT NULL,PRIMARY KEY(payment,currency));
CREATE TEMP TABLE statement(payment text,currency text,amount bigint NOT NULL,PRIMARY KEY(payment,currency));
INSERT INTO expected VALUES('a','INR',1200),('b','INR',500),('c','USD',100),('d','INR',300),('f','INR',0);
INSERT INTO statement VALUES('a','INR',1200),('b','INR',490),('c','INR',100),('e','INR',200);
CREATE TEMP VIEW exceptions AS
SELECT coalesce(e.payment,s.payment) payment,coalesce(e.currency,s.currency) currency,
 CASE WHEN e.payment IS NULL THEN 'unexpected' WHEN s.payment IS NULL THEN 'missing' ELSE 'amount-mismatch' END issue,
 e.amount expected_amount,s.amount statement_amount
FROM expected e FULL JOIN statement s USING(payment,currency)
WHERE e.payment IS NULL OR s.payment IS NULL OR e.amount<>s.amount;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(payment,currency,issue,expected_amount,statement_amount) ORDER BY payment,currency)
 INTO actual FROM exceptions;
 IF actual IS DISTINCT FROM '[["b","INR","amount-mismatch",500,490],["c","INR","unexpected",null,100],["c","USD","missing",100,null],["d","INR","missing",300,null],["e","INR","unexpected",null,200],["f","INR","missing",0,null]]'::jsonb THEN
  RAISE EXCEPTION 'settlement exceptions incorrect: %',actual;
 END IF;
END $$;
ROLLBACK;
