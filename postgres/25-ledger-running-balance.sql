-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/25-ledger-running-balance.sql
-- A deterministic row-wise running total needs both a tie-breaker and a ROWS frame.
BEGIN;
CREATE TEMP TABLE ledger (account_id int, entry_id int PRIMARY KEY, booked_at timestamptz, cents bigint);
INSERT INTO ledger VALUES
  (1,2,'2026-01-01 10:00Z',-30),(1,1,'2026-01-01 10:00Z',100),
  (1,3,'2026-01-01 11:00Z',-20),(2,4,'2026-01-01 10:00Z',80);
DO $$ DECLARE actual jsonb;
BEGIN
  WITH balances AS (
    SELECT account_id,entry_id,sum(cents) OVER (
      PARTITION BY account_id ORDER BY booked_at,entry_id
      ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    ) AS balance FROM ledger
  )
  SELECT jsonb_object_agg(entry_id,balance) INTO actual FROM balances;
  IF actual IS DISTINCT FROM '{"1":100,"2":70,"3":50,"4":80}'::jsonb
  THEN RAISE EXCEPTION 'incorrect running balances: %', actual; END IF;
END $$;
ROLLBACK;
