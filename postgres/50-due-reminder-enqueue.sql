-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/50-due-reminder-enqueue.sql
-- Enqueue a due-date reminder once per assignment and due date. This models
-- durable enqueue deduplication, not exactly-once delivery to a mail provider.
BEGIN;
CREATE TEMP TABLE loan(id int PRIMARY KEY, due_at timestamptz NOT NULL, returned_at timestamptz);
CREATE TEMP TABLE reminder(loan_id int REFERENCES loan, due_at timestamptz, enqueued_at timestamptz NOT NULL,
 PRIMARY KEY(loan_id,due_at));
INSERT INTO loan VALUES (1,'2026-12-31 11:00Z',NULL),(2,'2027-01-02 00:00Z',NULL),
 (3,'2026-12-31 09:00Z','2026-12-29 09:00Z'),(4,'2026-12-30 12:00Z',NULL),(5,'2026-12-29 12:00Z',NULL);
INSERT INTO reminder VALUES (4,'2026-12-30 12:00Z','2026-12-29 12:00Z');
DO $$
DECLARE now_at timestamptz := '2026-12-30 11:00Z'; inserted int;
BEGIN
 FOR step IN 1..2 LOOP
   INSERT INTO reminder(loan_id,due_at,enqueued_at)
   SELECT id,due_at,now_at FROM loan
   WHERE returned_at IS NULL AND due_at>=now_at AND due_at<=now_at+interval '24 hours'
   ON CONFLICT(loan_id,due_at) DO NOTHING;
   GET DIAGNOSTICS inserted=ROW_COUNT;
   IF inserted <> (CASE WHEN step=1 THEN 1 ELSE 0 END) THEN
     RAISE EXCEPTION 'wrong enqueue count on run %: %',step,inserted;
   END IF;
 END LOOP;
 IF (SELECT array_agg(loan_id ORDER BY loan_id) FROM reminder) IS DISTINCT FROM ARRAY[1,4] THEN
   RAISE EXCEPTION 'returned, overdue, future or duplicate loan was enqueued';
 END IF;
END $$;
ROLLBACK;
