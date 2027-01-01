-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/59-behavior-segment.sql
-- Select recipients with two distinct recent product views and no purchase
-- after the first qualifying view; events outside the supplied instant do not count.
BEGIN;
CREATE TEMP TABLE recipient(id int PRIMARY KEY);
CREATE TEMP TABLE event(id text PRIMARY KEY,recipient int REFERENCES recipient,kind text,product int,at_time timestamptz);
INSERT INTO recipient VALUES(1),(2),(3),(4),(5);
INSERT INTO event VALUES
 ('a',1,'view',11,'2026-12-25 00:00Z'),('b',1,'view',12,'2026-12-31 00:00Z'),
 ('c',2,'view',11,'2026-12-28 00:00Z'),('d',2,'view',11,'2026-12-29 00:00Z'),
 ('e',3,'view',11,'2026-12-29 00:00Z'),('f',3,'view',12,'2026-12-30 00:00Z'),('g',3,'purchase',11,'2026-12-31 00:00Z'),
 ('h',4,'view',11,'2026-12-24 23:59Z'),('i',4,'view',12,'2026-12-31 00:00Z'),
 ('j',5,'purchase',11,'2026-12-24 00:00Z'),('k',5,'view',11,'2026-12-30 00:00Z'),
 ('l',5,'view',12,'2026-12-31 00:00Z'),('m',5,'purchase',12,'2027-01-01 00:01Z');
CREATE FUNCTION pg_temp.segment(p_now timestamptz) RETURNS TABLE(id int) LANGUAGE SQL AS $$
 WITH views AS (
   SELECT recipient,min(at_time) first_view FROM event
   WHERE kind='view' AND at_time>=p_now-interval '7 days' AND at_time<p_now
   GROUP BY recipient HAVING count(DISTINCT product)>=2
 )
 SELECT v.recipient FROM views v WHERE NOT EXISTS(
   SELECT FROM event e WHERE e.recipient=v.recipient AND e.kind='purchase' AND e.at_time>=v.first_view AND e.at_time<p_now)
 ORDER BY v.recipient;
$$;
DO $$ BEGIN
 IF (SELECT array_agg(id ORDER BY id) FROM pg_temp.segment('2027-01-01 00:00Z')) IS DISTINCT FROM ARRAY[1,5] THEN
   RAISE EXCEPTION 'wrong distinct-view or purchase exclusion';
 END IF;
END $$;
ROLLBACK;
