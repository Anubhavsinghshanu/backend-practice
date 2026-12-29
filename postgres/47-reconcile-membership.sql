-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/47-reconcile-membership.sql
-- Reconcile a tenant's membership against a desired set without touching others.
BEGIN;
CREATE TEMP TABLE membership(tenant int, member int, PRIMARY KEY(tenant,member));
CREATE TEMP TABLE desired(member int PRIMARY KEY);
INSERT INTO membership VALUES(1,10),(1,20),(2,10),(2,40);
INSERT INTO desired VALUES(20),(30);
-- In production, serialize concurrent replacements for the same tenant.
DELETE FROM membership m WHERE m.tenant=1 AND NOT EXISTS(SELECT 1 FROM desired d WHERE d.member=m.member);
INSERT INTO membership SELECT 1,member FROM desired ON CONFLICT DO NOTHING;
-- A retry remains idempotent.
DELETE FROM membership m WHERE m.tenant=1 AND NOT EXISTS(SELECT 1 FROM desired d WHERE d.member=m.member);
INSERT INTO membership SELECT 1,member FROM desired ON CONFLICT DO NOTHING;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(tenant,member) ORDER BY tenant,member) INTO actual FROM membership;
 IF actual IS DISTINCT FROM '[[1,20],[1,30],[2,10],[2,40]]'::jsonb THEN
   RAISE EXCEPTION 'incorrect tenant membership: %',actual;
 END IF;
END $$;
ROLLBACK;
