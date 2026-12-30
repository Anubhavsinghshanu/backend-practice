-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/48-business-day-return.sql
-- Calculate the nth working day AFTER checkout in a bounded office calendar.
BEGIN;
CREATE TEMP TABLE holiday(day date PRIMARY KEY);
INSERT INTO holiday VALUES ('2026-12-25'),('2027-01-01');
CREATE TEMP TABLE office_day(day date PRIMARY KEY);
INSERT INTO office_day SELECT date '2026-12-21' + n FROM generate_series(0, 17) n;
CREATE TEMP TABLE checkout(id int PRIMARY KEY, checked_out date NOT NULL, business_days int NOT NULL CHECK(business_days > 0));
INSERT INTO checkout VALUES (1,'2026-12-24',1),(2,'2026-12-30',2),(3,'2026-12-26',1),(4,'2027-01-07',2);
CREATE TEMP VIEW due AS
SELECT c.id, d.day AS due_day FROM checkout c LEFT JOIN LATERAL
 (SELECT cal.day FROM office_day cal
  WHERE cal.day > c.checked_out AND extract(isodow FROM cal.day) < 6
    AND NOT EXISTS (SELECT FROM holiday h WHERE h.day=cal.day)
  ORDER BY cal.day OFFSET (c.business_days-1) LIMIT 1) d ON true;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(id,due_day) ORDER BY id) INTO actual FROM due;
 IF actual IS DISTINCT FROM '[[1,"2026-12-28"],[2,"2027-01-04"],[3,"2026-12-28"],[4,null]]'::jsonb THEN
   RAISE EXCEPTION 'wrong due dates or missing-calendar behavior: %', actual;
 END IF;
END $$;
ROLLBACK;
