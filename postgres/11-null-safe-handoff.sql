-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/11-null-safe-handoff.sql
BEGIN;
CREATE TEMP TABLE tickets (id integer PRIMARY KEY, team text);
CREATE TEMP TABLE handoffs (
  seq bigint GENERATED ALWAYS AS IDENTITY, ticket_id integer, previous text, current_team text
);
INSERT INTO tickets VALUES (1, NULL);

CREATE FUNCTION pg_temp.handoff(p_id integer, expected text, target text)
RETURNS integer LANGUAGE sql AS $$
  WITH changed AS (
    UPDATE tickets SET team = target
    WHERE id = p_id AND team IS NOT DISTINCT FROM expected AND team IS DISTINCT FROM target
    RETURNING id, team
  ), recorded AS (
    INSERT INTO handoffs (ticket_id, previous, current_team)
    SELECT id, expected, team FROM changed RETURNING ticket_id
  ) SELECT count(*)::integer FROM recorded;
$$;
DO $$ BEGIN
  IF pg_temp.handoff(1, NULL, NULL) <> 0 THEN RAISE EXCEPTION 'no-op recorded'; END IF;
  IF pg_temp.handoff(1, NULL, 'triage') <> 1 THEN RAISE EXCEPTION 'unassigned ticket not claimable'; END IF;
  IF pg_temp.handoff(1, NULL, 'billing') <> 0 THEN RAISE EXCEPTION 'stale null matched'; END IF;
  IF pg_temp.handoff(1, 'triage', NULL) <> 1 THEN RAISE EXCEPTION 'release did not apply'; END IF;
  IF (SELECT team FROM tickets WHERE id = 1) IS NOT NULL
     OR (SELECT jsonb_agg(jsonb_build_array(previous, current_team) ORDER BY seq) FROM handoffs)
          IS DISTINCT FROM '[[null,"triage"],["triage",null]]'::jsonb
  THEN RAISE EXCEPTION 'state and audit history disagree'; END IF;
END $$;
ROLLBACK;
