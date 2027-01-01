-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/60-frequency-reservation.sql
-- Reserve at most two dispatch slots per recipient, UTC day and channel.
-- Pending reservations count toward the cap; this does not prove any delivery.
BEGIN;
CREATE TEMP TABLE budget(recipient int,day date,channel text,used int NOT NULL CHECK(used BETWEEN 0 AND 2),
 PRIMARY KEY(recipient,day,channel));
CREATE TEMP TABLE slot(id text PRIMARY KEY,recipient int,day date,channel text);
CREATE FUNCTION pg_temp.reserve(k text,r int,d date,c text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO slot VALUES(k,r,d,c) ON CONFLICT(id) DO NOTHING;
 IF NOT FOUND THEN
  IF NOT EXISTS(SELECT FROM slot WHERE id=k AND recipient=r AND day=d AND channel=c) THEN
    RAISE EXCEPTION 'slot key collision';
  END IF;
  RETURN 'duplicate';
 END IF;
 INSERT INTO budget VALUES(r,d,c,1)
 ON CONFLICT(recipient,day,channel) DO UPDATE SET used=budget.used+1 WHERE budget.used<2;
 IF NOT FOUND THEN DELETE FROM slot WHERE id=k;RETURN 'capped'; END IF;
 RETURN 'reserved';
END $$;
DO $$ BEGIN
 IF pg_temp.reserve('a',1,'2027-01-01','email')<>'reserved'
 OR pg_temp.reserve('a',1,'2027-01-01','email')<>'duplicate'
 OR pg_temp.reserve('b',1,'2027-01-01','email')<>'reserved'
 OR pg_temp.reserve('c',1,'2027-01-01','email')<>'capped'
 OR pg_temp.reserve('d',1,'2027-01-01','sms')<>'reserved'
 OR pg_temp.reserve('e',1,'2027-01-02','email')<>'reserved' THEN RAISE EXCEPTION 'wrong cap decisions'; END IF;
 IF (SELECT count(*) FROM slot)<>4 OR (SELECT sum(used) FROM budget)<>4 THEN
  RAISE EXCEPTION 'reservation and budget disagree';
 END IF;
END $$;
ROLLBACK;
