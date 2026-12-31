-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/54-partial-refund-budget.sql
-- The guarded update prevents refunds exceeding the captured amount.
-- Synthetic minor units, one currency per payment; no provider calls.
BEGIN;
CREATE TEMP TABLE payment(id int PRIMARY KEY,captured bigint NOT NULL CHECK(captured>=0),
 refunded bigint NOT NULL DEFAULT 0 CHECK(refunded>=0 AND refunded<=captured));
CREATE TEMP TABLE refund(id text PRIMARY KEY,payment_id int REFERENCES payment,amount bigint NOT NULL CHECK(amount>0));
INSERT INTO payment VALUES(1,1000,0);
CREATE FUNCTION pg_temp.refund_once(k text,p int,a bigint) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
 IF a IS NULL OR a<=0 THEN RAISE EXCEPTION 'invalid amount'; END IF;
 INSERT INTO refund VALUES(k,p,a) ON CONFLICT(id) DO NOTHING;
 IF NOT FOUND THEN
   IF NOT EXISTS(SELECT FROM refund WHERE id=k AND payment_id=p AND amount=a) THEN
     RAISE EXCEPTION 'refund ID collision';
   END IF;
   RETURN 'duplicate';
 END IF;
 UPDATE payment SET refunded=refunded+a WHERE id=p AND a<=captured-refunded;
 IF NOT FOUND THEN
   DELETE FROM refund WHERE id=k;
   RETURN 'over-budget';
 END IF;
 RETURN 'accepted';
END $$;
DO $$ BEGIN
 IF pg_temp.refund_once('r1',1,700)<>'accepted' OR pg_temp.refund_once('r1',1,700)<>'duplicate'
   OR pg_temp.refund_once('r2',1,301)<>'over-budget' OR pg_temp.refund_once('r3',1,300)<>'accepted' THEN
   RAISE EXCEPTION 'refund decisions incorrect';
 END IF;
 IF (SELECT refunded FROM payment WHERE id=1)<>1000 OR (SELECT sum(amount) FROM refund)<>1000
   OR EXISTS(SELECT FROM refund WHERE id='r2') THEN RAISE EXCEPTION 'budget or record inconsistency'; END IF;
END $$;
ROLLBACK;
