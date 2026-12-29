-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/44-as-of-price.sql
-- Price a historical purchase using the latest price effective at purchase time.
BEGIN;
CREATE TEMP TABLE price(product int, effective_at timestamptz, cents int CHECK(cents>=0), PRIMARY KEY(product,effective_at));
CREATE TEMP TABLE purchase(id int PRIMARY KEY, product int, placed_at timestamptz);
INSERT INTO price VALUES(1,'2026-01-01 00:00Z',100),(1,'2026-01-03 00:00Z',140),(2,'2026-01-02 00:00Z',250);
INSERT INTO purchase VALUES(1,1,'2026-01-02 00:00Z'),(2,1,'2026-01-03 00:00Z'),(3,2,'2026-01-01 00:00Z'),(4,9,'2026-01-05 00:00Z');
CREATE TEMP VIEW purchase_price AS
  SELECT p.id, v.cents FROM purchase p LEFT JOIN LATERAL
    (SELECT cents FROM price WHERE product=p.product AND effective_at<=p.placed_at
     ORDER BY effective_at DESC LIMIT 1) v ON true;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(id,cents) ORDER BY id) INTO actual FROM purchase_price;
 IF actual IS DISTINCT FROM '[[1,100],[2,140],[3,null],[4,null]]'::jsonb THEN
   RAISE EXCEPTION 'incorrect as-of lookup: %',actual;
 END IF;
END $$;
ROLLBACK;
