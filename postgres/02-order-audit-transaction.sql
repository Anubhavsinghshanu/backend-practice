-- Run against disposable PostgreSQL: psql -X -v ON_ERROR_STOP=1 -f postgres/02-order-audit-transaction.sql
-- This file only uses temporary tables and rolls back its changes.
BEGIN;
CREATE TEMP TABLE practice_orders (id integer PRIMARY KEY);
CREATE TEMP TABLE practice_audit (
  order_id integer REFERENCES practice_orders(id),
  action text NOT NULL CHECK (action = 'created')
);

DO $$
DECLARE
  rejected boolean := false;
BEGIN
  -- A PL/pgSQL exception block rolls back its own changes before the handler.
  BEGIN
    INSERT INTO practice_orders VALUES (101);
    INSERT INTO practice_audit VALUES (101, 'invalid');
  EXCEPTION WHEN check_violation THEN
    rejected := true;
  END;
  IF NOT rejected OR EXISTS (SELECT 1 FROM practice_orders WHERE id = 101)
                  OR EXISTS (SELECT 1 FROM practice_audit WHERE order_id = 101) THEN
    RAISE EXCEPTION 'failed audit write must leave neither record';
  END IF;

  INSERT INTO practice_orders VALUES (102);
  INSERT INTO practice_audit VALUES (102, 'created');
  IF NOT EXISTS (
    SELECT 1 FROM practice_orders o JOIN practice_audit a ON o.id = a.order_id
    WHERE o.id = 102 AND a.action = 'created'
  ) THEN RAISE EXCEPTION 'successful write must leave both records'; END IF;
END $$;
ROLLBACK;
