-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/43-ordered-child-json.sql
-- Construct nested API responses with stable ordered child arrays.
-- Filter the placeholder LEFT JOIN row, not real children with nullable fields.
BEGIN;
CREATE TEMP TABLE ticket(id int PRIMARY KEY);
CREATE TEMP TABLE note(id int PRIMARY KEY, ticket_id int NOT NULL REFERENCES ticket, seq int NOT NULL, body text);
INSERT INTO ticket VALUES(1),(2),(3);
INSERT INTO note VALUES(12,1,1,'later ID'),(11,1,1,NULL),(10,1,2,'second'),(13,3,1,'single');
CREATE TEMP VIEW ticket_response AS
 SELECT t.id,coalesce(
   jsonb_agg(jsonb_build_object('id',n.id,'body',n.body) ORDER BY n.seq,n.id)
   FILTER (WHERE n.id IS NOT NULL),'[]'::jsonb) AS notes
 FROM ticket t LEFT JOIN note n ON n.ticket_id=t.id GROUP BY t.id;
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_object('id',id,'notes',notes) ORDER BY id)
 INTO actual FROM ticket_response;
 IF actual IS DISTINCT FROM '[{"id":1,"notes":[{"id":11,"body":null},{"id":12,"body":"later ID"},{"id":10,"body":"second"}]},{"id":2,"notes":[]},{"id":3,"notes":[{"id":13,"body":"single"}]}]'::jsonb THEN
   RAISE EXCEPTION 'incorrect nested response: %',actual;
 END IF;
END $$;
ROLLBACK;
