-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/52-incident-representative.sql
-- Rank member tickets before joining evidence so evidence multiplicity does
-- not inflate ticket counts or change the deterministic representative.
BEGIN;
CREATE TEMP TABLE incident(id int PRIMARY KEY);
CREATE TEMP TABLE ticket(id int PRIMARY KEY, incident_id int REFERENCES incident, severity int NOT NULL,
 opened_at timestamptz NOT NULL);
CREATE TEMP TABLE evidence(id int PRIMARY KEY, ticket_id int REFERENCES ticket);
INSERT INTO incident VALUES(1),(2),(3);
INSERT INTO ticket VALUES(10,1,3,'2026-12-30 09:00Z'),(11,1,3,'2026-12-30 09:00Z'),
 (12,1,2,'2026-12-30 08:00Z'),(20,2,1,'2026-12-30 10:00Z');
INSERT INTO evidence VALUES(1,11),(2,11),(3,10),(4,20);
CREATE TEMP VIEW summary AS
WITH per_ticket AS (
 SELECT t.*, (SELECT count(*) FROM evidence e WHERE e.ticket_id=t.id) AS evidence_count FROM ticket t
), ranked AS (
 SELECT *, row_number() OVER(PARTITION BY incident_id ORDER BY severity DESC,opened_at,id) AS pos,
 count(*) OVER(PARTITION BY incident_id) AS tickets, sum(evidence_count) OVER(PARTITION BY incident_id) AS evidence_total
 FROM per_ticket
)
SELECT i.id,r.id AS representative,coalesce(r.tickets,0) AS tickets,coalesce(r.evidence_total,0) AS evidence_total
FROM incident i LEFT JOIN ranked r ON r.incident_id=i.id AND r.pos=1;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(id,representative,tickets,evidence_total) ORDER BY id) INTO actual FROM summary;
 IF actual IS DISTINCT FROM '[[1,10,3,3],[2,20,1,1],[3,null,0,0]]'::jsonb THEN
   RAISE EXCEPTION 'incorrect incident grouping: %',actual;
 END IF;
END $$;
ROLLBACK;
