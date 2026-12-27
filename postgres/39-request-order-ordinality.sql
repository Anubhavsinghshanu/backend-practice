-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/39-request-order-ordinality.sql
-- A batch fetch returns one result per input position, even missing/duplicate IDs.
BEGIN;
CREATE TEMP TABLE product(id int PRIMARY KEY, title text NOT NULL);
INSERT INTO product VALUES (4,'pen'),(7,'notebook');
CREATE TEMP VIEW batch_result AS
 SELECT wanted.ordinality AS slot, wanted.id AS requested_id, p.title
 FROM unnest(ARRAY[7,4,7,99,NULL]::int[]) WITH ORDINALITY AS wanted(id,ordinality)
 LEFT JOIN product p ON p.id=wanted.id;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(slot,requested_id,title) ORDER BY slot)
 INTO actual FROM batch_result;
 IF actual IS DISTINCT FROM '[[1,7,"notebook"],[2,4,"pen"],[3,7,"notebook"],[4,99,null],[5,null,null]]'::jsonb THEN
   RAISE EXCEPTION 'incorrect batch response: %',actual;
 END IF;
END $$;
ROLLBACK;
