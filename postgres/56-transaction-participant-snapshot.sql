-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/56-transaction-participant-snapshot.sql
-- A refresh after reconnect must reauthorize a transaction, not trust
-- client-provided room names or a previously subscribed socket.
BEGIN;
CREATE TEMP TABLE deal(id int PRIMARY KEY,state text NOT NULL);
CREATE TEMP TABLE participant(deal_id int REFERENCES deal,actor int,role text NOT NULL CHECK(role IN('buyer','seller')),
 revoked_at timestamptz,PRIMARY KEY(deal_id,actor));
INSERT INTO deal VALUES(1,'captured'),(2,'pending');
INSERT INTO participant VALUES(1,101,'buyer',NULL),(1,102,'seller',NULL),(1,103,'buyer','2026-12-30 00:00Z'),(2,104,'buyer',NULL);
CREATE FUNCTION pg_temp.snapshot(p_actor int,p_deal int)
 RETURNS TABLE(id int,state text,role text) LANGUAGE SQL AS $$
 SELECT d.id,d.state,p.role FROM deal d JOIN participant p ON p.deal_id=d.id
 WHERE d.id=p_deal AND p.actor=p_actor AND p.revoked_at IS NULL;
$$;
DO $$ BEGIN
 IF (SELECT state FROM pg_temp.snapshot(101,1)) IS DISTINCT FROM 'captured'
 OR (SELECT role FROM pg_temp.snapshot(102,1)) IS DISTINCT FROM 'seller'
 OR EXISTS(SELECT FROM pg_temp.snapshot(103,1)) OR EXISTS(SELECT FROM pg_temp.snapshot(104,1))
 OR EXISTS(SELECT FROM pg_temp.snapshot(101,2)) THEN RAISE EXCEPTION 'wrong authorized snapshot'; END IF;
 UPDATE participant SET revoked_at='2026-12-31 00:00Z' WHERE actor=101 AND deal_id=1;
 IF EXISTS(SELECT FROM pg_temp.snapshot(101,1)) THEN RAISE EXCEPTION 'revocation not enforced'; END IF;
END $$;
ROLLBACK;
