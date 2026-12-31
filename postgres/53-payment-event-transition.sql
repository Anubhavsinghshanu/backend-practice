-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/53-payment-event-transition.sql
-- Synthetic payment lifecycle: delivery ID deduplication is separate from
-- business-state transition rules. No provider sequence number is assumed.
BEGIN;
CREATE TEMP TABLE payment(id int PRIMARY KEY, state text NOT NULL CHECK(state IN ('pending','authorized','captured')));
CREATE TEMP TABLE delivery(id text PRIMARY KEY, payment_id int REFERENCES payment, kind text NOT NULL);
CREATE TEMP TABLE audit(event_id text PRIMARY KEY REFERENCES delivery, old_state text NOT NULL, new_state text NOT NULL);
CREATE TEMP TABLE notify(event_id text PRIMARY KEY REFERENCES audit);
INSERT INTO payment VALUES(1,'pending'),(2,'pending');
CREATE FUNCTION pg_temp.ingest(e text,p int,k text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE old text;
BEGIN
 IF k IS NULL OR k NOT IN ('authorized','captured') THEN RAISE EXCEPTION 'invalid event type'; END IF;
 SELECT state INTO STRICT old FROM payment WHERE id=p FOR UPDATE;
 INSERT INTO delivery VALUES(e,p,k) ON CONFLICT(id) DO NOTHING;
 IF NOT FOUND THEN
   IF NOT EXISTS(SELECT FROM delivery WHERE id=e AND payment_id=p AND kind=k) THEN
     RAISE EXCEPTION 'event ID collision';
   END IF;
   RETURN 'duplicate';
 END IF;
 IF NOT ((old='pending' AND k IN ('authorized','captured')) OR (old='authorized' AND k='captured')) THEN
   RETURN 'ignored';
 END IF;
 UPDATE payment SET state=k WHERE id=p;
 INSERT INTO audit VALUES(e,old,k);
 INSERT INTO notify VALUES(e);
 RETURN 'changed';
END $$;
DO $$
BEGIN
 IF pg_temp.ingest('capture-1',1,'captured')<>'changed' OR
    pg_temp.ingest('capture-1',1,'captured')<>'duplicate' OR
    pg_temp.ingest('auth-1',1,'authorized')<>'ignored' THEN RAISE EXCEPTION 'wrong event result'; END IF;
 IF (SELECT state FROM payment WHERE id=1)<>'captured' OR (SELECT count(*) FROM delivery)<>2
   OR (SELECT count(*) FROM audit)<>1 OR (SELECT count(*) FROM notify)<>1 THEN
   RAISE EXCEPTION 'payment did not converge';
 END IF;
 -- An exception after ingestion rolls back delivery, payment, audit and outbox together.
 BEGIN
   PERFORM pg_temp.ingest('capture-2',2,'captured');
   RAISE EXCEPTION USING ERRCODE='P0002',MESSAGE='simulated transaction failure';
 EXCEPTION WHEN no_data_found THEN NULL;
 END;
 IF (SELECT state FROM payment WHERE id=2)<>'pending' OR EXISTS(SELECT FROM delivery WHERE id='capture-2')
    OR EXISTS(SELECT FROM audit WHERE event_id='capture-2') OR EXISTS(SELECT FROM notify WHERE event_id='capture-2') THEN
    RAISE EXCEPTION 'partially committed event';
 END IF;
 IF pg_temp.ingest('capture-2',2,'captured')<>'changed' THEN RAISE EXCEPTION 'retry was lost'; END IF;
 BEGIN
   PERFORM pg_temp.ingest('capture-1',2,'captured');
   RAISE EXCEPTION 'expected collision' USING ERRCODE='P0003';
 EXCEPTION WHEN raise_exception THEN
   IF SQLERRM<>'event ID collision' THEN RAISE; END IF;
 END;
END $$;
ROLLBACK;
