-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/57-outbox-partition-head.sql
-- Choose only the earliest unacknowledged message per transaction.
-- A delayed or leased head blocks its followers, but not unrelated
-- transactions. This is a selection exercise, not a concurrent claim.
BEGIN;
CREATE TEMP TABLE outbox(deal int,seq int,ready_at timestamptz NOT NULL,
 acknowledged boolean NOT NULL DEFAULT false,lease_until timestamptz,PRIMARY KEY(deal,seq));
INSERT INTO outbox VALUES
 (1,1,'2026-12-31 09:00Z',false,NULL),(1,2,'2026-12-31 08:00Z',false,NULL),
 (2,1,'2026-12-31 08:00Z',false,'2026-12-31 10:00Z'),(2,2,'2026-12-31 08:00Z',false,NULL),
 (3,1,'2026-12-31 08:00Z',true,NULL),(3,2,'2026-12-31 08:00Z',false,NULL),
 (4,1,'2026-12-31 11:00Z',false,NULL),(4,2,'2026-12-31 08:00Z',false,NULL);
CREATE FUNCTION pg_temp.ready(p_now timestamptz) RETURNS TABLE(deal int,seq int) LANGUAGE SQL AS $$
 SELECT o.deal,o.seq FROM outbox o WHERE NOT o.acknowledged
 AND o.ready_at<=p_now AND (o.lease_until IS NULL OR o.lease_until<=p_now)
 AND NOT EXISTS(SELECT FROM outbox x WHERE x.deal=o.deal AND x.seq<o.seq AND NOT x.acknowledged)
 ORDER BY o.deal,o.seq;
$$;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(deal,seq) ORDER BY deal,seq) INTO actual FROM pg_temp.ready('2026-12-31 10:00Z');
 IF actual IS DISTINCT FROM '[[1,1],[2,1],[3,2]]'::jsonb THEN RAISE EXCEPTION 'wrong heads: %',actual; END IF;
 UPDATE outbox SET acknowledged=true WHERE deal=1 AND seq=1;
 SELECT jsonb_agg(jsonb_build_array(deal,seq) ORDER BY deal,seq) INTO actual FROM pg_temp.ready('2026-12-31 10:00Z');
 IF actual IS DISTINCT FROM '[[1,2],[2,1],[3,2]]'::jsonb THEN RAISE EXCEPTION 'wrong advanced heads: %',actual; END IF;
END $$;
ROLLBACK;
