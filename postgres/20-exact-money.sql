-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/20-exact-money.sql
-- A sample invoice policy: round each line to cents, then sum the rounded lines.
-- Taxes and currency rules vary; this illustrates why the rounding policy matters.
BEGIN;
CREATE TEMP TABLE invoice_lines (
  id int PRIMARY KEY,
  quantity int NOT NULL CHECK (quantity > 0),
  unit_price numeric(10,3) NOT NULL CHECK (unit_price >= 0)
);
INSERT INTO invoice_lines VALUES (1,1,1.005),(2,1,1.005),(3,3,0.110);
DO $$ DECLARE line_total numeric; invoice_total numeric;
BEGIN
  SELECT sum(round(quantity * unit_price, 2)), round(sum(quantity * unit_price), 2)
  INTO line_total, invoice_total FROM invoice_lines;
  IF line_total IS DISTINCT FROM 2.35::numeric OR invoice_total IS DISTINCT FROM 2.34::numeric THEN
    RAISE EXCEPTION 'unexpected line vs invoice rounding: %, %', line_total, invoice_total;
  END IF;
END $$;
ROLLBACK;
