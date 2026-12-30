-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/51-unresolved-sla-report.sql
-- Keep unassigned unresolved tickets visible; unknown SLA is not a breach.
BEGIN;
CREATE TEMP TABLE team(id int PRIMARY KEY, label text NOT NULL);
INSERT INTO team VALUES (1,'desktop'),(2,'network'),(3,'empty');
CREATE TEMP TABLE ticket(id int PRIMARY KEY, team_id int REFERENCES team,
 opened_at timestamptz NOT NULL, resolved_at timestamptz, sla_minutes int CHECK(sla_minutes>0));
INSERT INTO ticket VALUES
 (1,1,'2026-12-30 08:00Z',NULL,60),(2,1,'2026-12-30 09:30Z',NULL,60),
 (3,2,'2026-12-30 09:00Z',NULL,NULL),(4,NULL,'2026-12-30 09:00Z',NULL,60),
 (5,1,'2026-12-30 05:00Z','2026-12-30 06:00Z',30);
CREATE TEMP VIEW report AS
WITH groups AS (SELECT id,label FROM team UNION ALL SELECT NULL,'unassigned'),
 args AS (SELECT timestamptz '2026-12-30 10:00Z' now_at)
SELECT g.label,count(t.id) unresolved,
 count(t.id) FILTER(WHERE t.sla_minutes IS NOT NULL AND t.opened_at+make_interval(mins=>t.sla_minutes)<=a.now_at) breached,
 count(t.id) FILTER(WHERE t.sla_minutes IS NULL) unknown_sla,
 max(extract(epoch FROM (a.now_at-t.opened_at))/60)::int max_age_minutes
FROM groups g CROSS JOIN args a
LEFT JOIN ticket t ON t.team_id IS NOT DISTINCT FROM g.id AND t.resolved_at IS NULL AND t.opened_at<=a.now_at
GROUP BY g.label;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(label,unresolved,breached,unknown_sla,max_age_minutes) ORDER BY label) INTO actual FROM report;
 IF actual IS DISTINCT FROM '[["desktop",2,1,0,120],["empty",0,0,0,null],["network",1,0,1,60],["unassigned",1,1,0,60]]'::jsonb THEN
   RAISE EXCEPTION 'incorrect SLA report: %',actual;
 END IF;
END $$;
ROLLBACK;
