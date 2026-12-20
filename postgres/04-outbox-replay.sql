-- Run in a fresh disposable PostgreSQL session: psql -X -v ON_ERROR_STOP=1 -f postgres/04-outbox-replay.sql
-- One session models relay/consumer steps; no message broker or email is used.
BEGIN;
CREATE TEMP TABLE returned_asset (id integer PRIMARY KEY);
CREATE TEMP TABLE receipt_outbox (
  id integer PRIMARY KEY REFERENCES returned_asset(id), acknowledged boolean NOT NULL DEFAULT false
);
CREATE TEMP TABLE delivery_attempt (id integer);
CREATE TEMP TABLE receipt (event_id integer PRIMARY KEY);
COMMIT;

BEGIN;
INSERT INTO returned_asset VALUES (1);
INSERT INTO receipt_outbox (id) VALUES (1);
ROLLBACK;

BEGIN;
INSERT INTO returned_asset VALUES (2);
INSERT INTO receipt_outbox (id) VALUES (2);
COMMIT;

-- A consumer commits its effect, but the relay never records the first acknowledgment.
BEGIN;
INSERT INTO delivery_attempt SELECT id FROM receipt_outbox WHERE NOT acknowledged;
INSERT INTO receipt SELECT id FROM receipt_outbox WHERE NOT acknowledged
  ON CONFLICT (event_id) DO NOTHING;
COMMIT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM receipt WHERE event_id = 2)
     OR NOT EXISTS (SELECT 1 FROM receipt_outbox WHERE id = 2 AND NOT acknowledged)
     OR EXISTS (SELECT 1 FROM returned_asset WHERE id = 1)
     OR EXISTS (SELECT 1 FROM receipt_outbox WHERE id = 1) THEN
    RAISE EXCEPTION 'unexpected state after failed acknowledgment or rollback';
  END IF;
END $$;

BEGIN;
INSERT INTO delivery_attempt SELECT id FROM receipt_outbox WHERE NOT acknowledged;
INSERT INTO receipt SELECT id FROM receipt_outbox WHERE NOT acknowledged
  ON CONFLICT (event_id) DO NOTHING;
UPDATE receipt_outbox SET acknowledged = true WHERE id = 2;
COMMIT;

DO $$ BEGIN
  IF (SELECT array_agg(id ORDER BY id) FROM delivery_attempt) IS DISTINCT FROM ARRAY[2,2]
     OR (SELECT array_agg(event_id) FROM receipt) IS DISTINCT FROM ARRAY[2]
     OR EXISTS (SELECT 1 FROM receipt_outbox WHERE NOT acknowledged) THEN
    RAISE EXCEPTION 'expected two deliveries and one durable receipt';
  END IF;
END $$;
