-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/58-campaign-consent-gate.sql
-- A queued marketing eligibility snapshot is not permission to dispatch.
-- Serialize decisions with consent updates on the same existing row; a local
-- transaction cannot make an external send atomic. No message is sent.
BEGIN;
CREATE TEMP TABLE permission(recipient int,channel text,purpose text,allowed boolean NOT NULL,
 PRIMARY KEY(recipient,channel,purpose));
CREATE TEMP TABLE queued(id int PRIMARY KEY,recipient int,channel text,purpose text);
CREATE TEMP TABLE decision(job int PRIMARY KEY REFERENCES queued,status text NOT NULL CHECK(status IN('eligible','suppressed')));
INSERT INTO permission VALUES(1,'email','marketing',true),(1,'email','service',true),(2,'email','marketing',true);
INSERT INTO queued VALUES(10,1,'email','marketing'),(20,2,'email','marketing'),(30,2,'sms','marketing'),(40,1,'email','service');
-- Withdrawal happens after enqueue but before a worker obtains the lock.
UPDATE permission SET allowed=false WHERE recipient=1 AND channel='email' AND purpose='marketing';
CREATE FUNCTION pg_temp.decide(p_job int) RETURNS text LANGUAGE plpgsql AS $$
DECLARE q queued%ROWTYPE; ok boolean; result text;
BEGIN
 SELECT * INTO STRICT q FROM queued WHERE id=p_job FOR UPDATE;
 SELECT status INTO result FROM decision WHERE job=p_job;
 -- Suppression is terminal for this campaign job, even on redelivery.
 IF result='suppressed' THEN RETURN result; END IF;
 SELECT allowed INTO ok FROM permission WHERE recipient=q.recipient AND channel=q.channel AND purpose=q.purpose FOR UPDATE;
 result:=CASE WHEN ok IS TRUE THEN 'eligible' ELSE 'suppressed' END;
 INSERT INTO decision VALUES(p_job,result) ON CONFLICT(job) DO UPDATE SET status=excluded.status;
 RETURN result;
END $$;
DO $$ BEGIN
 IF pg_temp.decide(10)<>'suppressed' OR pg_temp.decide(20)<>'eligible' OR
    pg_temp.decide(30)<>'suppressed' OR pg_temp.decide(40)<>'eligible' THEN
   RAISE EXCEPTION 'consent not scoped to current channel and purpose';
 END IF;
 UPDATE permission SET allowed=false WHERE recipient=2 AND channel='email' AND purpose='marketing';
 IF pg_temp.decide(20)<>'suppressed' THEN RAISE EXCEPTION 'stale positive decision'; END IF;
 UPDATE permission SET allowed=true WHERE recipient=1 AND channel='email' AND purpose='marketing';
 IF pg_temp.decide(10)<>'suppressed' OR (SELECT count(*) FROM decision)<>4 THEN
  RAISE EXCEPTION 'suppressed job was resurrected';
 END IF;
END $$;
ROLLBACK;
