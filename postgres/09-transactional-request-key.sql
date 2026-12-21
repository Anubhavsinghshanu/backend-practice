-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/09-transactional-request-key.sql
-- Sequential lab: the durable reservation and its report job roll back together.
BEGIN;
CREATE TEMP TABLE reports (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id integer NOT NULL, request_key text NOT NULL, payload jsonb NOT NULL,
  UNIQUE (account_id, request_key)
);
CREATE TEMP TABLE report_queue (report_id bigint PRIMARY KEY REFERENCES reports(id));
CREATE FUNCTION pg_temp.enqueue_report(acct integer, key text, body jsonb)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE existing reports%ROWTYPE;
BEGIN
  INSERT INTO reports (account_id, request_key, payload) VALUES (acct, key, body)
    ON CONFLICT (account_id, request_key) DO NOTHING RETURNING * INTO existing;
  IF FOUND THEN
    INSERT INTO report_queue VALUES (existing.id);
  ELSE
    SELECT * INTO STRICT existing FROM reports WHERE account_id = acct AND request_key = key;
    IF existing.payload IS DISTINCT FROM body THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'request key payload mismatch';
    END IF;
  END IF;
  RETURN existing.id;
END $$;
DO $$
DECLARE first_id bigint;
BEGIN
  BEGIN
    PERFORM pg_temp.enqueue_report(1, 'r1', '{"format":"text"}');
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'synthetic rollback';
  EXCEPTION WHEN no_data_found THEN NULL;
  END;
  IF EXISTS (SELECT FROM reports) OR EXISTS (SELECT FROM report_queue) THEN
    RAISE EXCEPTION 'rollback left a report or queued job';
  END IF;
  first_id := pg_temp.enqueue_report(1, 'r1', '{"format":"csv","limit":2}');
  IF pg_temp.enqueue_report(1, 'r1', '{"limit":2,"format":"csv"}') <> first_id THEN
    RAISE EXCEPTION 'equivalent payload did not replay';
  END IF;
  BEGIN
    PERFORM pg_temp.enqueue_report(1, 'r1', '{"format":"pdf"}');
    RAISE EXCEPTION 'different payload must be rejected';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;
  IF pg_temp.enqueue_report(2, 'r1', '{"format":"pdf"}') = first_id THEN
    RAISE EXCEPTION 'request keys from two tenants collided';
  END IF;
  IF (SELECT count(*) FROM reports) <> 2
     OR (SELECT count(*) FROM report_queue) <> 2 THEN
    RAISE EXCEPTION 'tenant isolation or one-job-per-request invariant failed';
  END IF;
END $$;
ROLLBACK;
