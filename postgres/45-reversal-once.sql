-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/45-reversal-once.sql
-- Append one compensating ledger entry per original entry; retry is harmless.
BEGIN;
CREATE TEMP TABLE charge(id int PRIMARY KEY, cents int NOT NULL CHECK(cents>0));
CREATE TEMP TABLE reversal(charge_id int PRIMARY KEY REFERENCES charge, cents int NOT NULL CHECK(cents<0));
INSERT INTO charge VALUES(1,1200),(2,700);
INSERT INTO reversal SELECT id,-cents FROM charge WHERE id=1 ON CONFLICT(charge_id) DO NOTHING;
-- Duplicate request for the same original charge must not offset it twice.
INSERT INTO reversal SELECT id,-cents FROM charge WHERE id=1 ON CONFLICT(charge_id) DO NOTHING;
DO $$
DECLARE balance int; reversals int;
BEGIN
 SELECT sum(cents) INTO balance FROM (SELECT cents FROM charge UNION ALL SELECT cents FROM reversal) entries;
 SELECT count(*) INTO reversals FROM reversal;
 IF balance IS DISTINCT FROM 700 OR reversals IS DISTINCT FROM 1 THEN
   RAISE EXCEPTION 'incorrect reversal balance %, count %',balance,reversals;
 END IF;
END $$;
ROLLBACK;
