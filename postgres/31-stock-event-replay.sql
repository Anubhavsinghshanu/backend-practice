-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/31-stock-event-replay.sql
-- Apply only newly accepted immutable event IDs; producer must not reuse IDs for other payloads.
BEGIN;
CREATE TEMP TABLE stock (sku int PRIMARY KEY, units int NOT NULL CHECK (units >= 0));
CREATE TEMP TABLE applied (event_id int PRIMARY KEY, sku int REFERENCES stock, delta int NOT NULL);
CREATE TEMP TABLE incoming (event_id int PRIMARY KEY, sku int NOT NULL, delta int NOT NULL);
INSERT INTO stock VALUES (1,10),(2,8);
INSERT INTO incoming VALUES (10,1,-2),(11,1,-3),(12,2,4);
DO $$ BEGIN
  FOR pass IN 1..2 LOOP
    WITH accepted AS (
      INSERT INTO applied(event_id,sku,delta) SELECT event_id,sku,delta FROM incoming
      ON CONFLICT(event_id) DO NOTHING RETURNING sku,delta
    ), totals AS (
      SELECT sku,sum(delta) AS delta FROM accepted GROUP BY sku
    )
    UPDATE stock s SET units=s.units+t.delta FROM totals t WHERE s.sku=t.sku;
    IF (SELECT array_agg(units ORDER BY sku) FROM stock) IS DISTINCT FROM ARRAY[5,12] THEN
      RAISE EXCEPTION 'stock double-applied on pass %',pass;
    END IF;
  END LOOP;
  BEGIN
    WITH accepted AS (
      INSERT INTO applied VALUES (13,1,-99) RETURNING sku,delta
    )
    UPDATE stock s SET units=s.units+a.delta FROM accepted a WHERE s.sku=a.sku;
    RAISE EXCEPTION 'invalid stock accepted';
  EXCEPTION WHEN check_violation THEN NULL;
  END;
  IF EXISTS (SELECT FROM applied WHERE event_id=13) OR (SELECT count(*) FROM applied) <> 3 THEN
    RAISE EXCEPTION 'rejected movement recorded as applied';
  END IF;
END $$;
ROLLBACK;
