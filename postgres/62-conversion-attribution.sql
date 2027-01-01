-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/62-conversion-attribution.sql
-- Synthetic last-touch attribution, not proof of causality. Each conversion
-- has at most one qualifying prior touch in a bounded lookback.
BEGIN;
CREATE TEMP TABLE touch(id int PRIMARY KEY,recipient int,campaign int,at_time timestamptz);
CREATE TEMP TABLE conversion(id int PRIMARY KEY,recipient int,at_time timestamptz,value_minor int);
INSERT INTO touch VALUES(1,1,10,'2026-12-25 00:00Z'),(2,1,11,'2026-12-31 09:00Z'),
 (3,1,12,'2026-12-31 09:00Z'),(4,1,13,'2026-12-31 10:00Z'),(5,2,10,'2026-12-24 23:59Z');
INSERT INTO conversion VALUES(101,1,'2026-12-31 10:00Z',100),(102,2,'2027-01-01 00:00Z',200),
 (103,1,'2027-01-01 00:00Z',300),(104,3,'2027-01-01 00:00Z',400);
CREATE TEMP VIEW attributed AS
SELECT c.id,c.value_minor,t.campaign FROM conversion c
LEFT JOIN LATERAL (SELECT campaign FROM touch t
 WHERE t.recipient=c.recipient AND t.at_time>=c.at_time-interval '7 days' AND t.at_time<c.at_time
 ORDER BY t.at_time DESC,t.id DESC LIMIT 1) t ON true;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(id,campaign) ORDER BY id) INTO actual FROM attributed;
 IF actual IS DISTINCT FROM '[[101,12],[102,null],[103,13],[104,null]]'::jsonb
 OR (SELECT sum(value_minor) FROM attributed)<>1000 THEN RAISE EXCEPTION 'incorrect attribution: %',actual; END IF;
END $$;
ROLLBACK;
