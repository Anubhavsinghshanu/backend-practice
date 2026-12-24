-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/24-json-patch-presence.sql
-- A missing patch key means unchanged; an explicit JSON null clears a nullable column.
BEGIN;
CREATE TEMP TABLE profiles (id int PRIMARY KEY, display_name text NOT NULL, nickname text);
INSERT INTO profiles VALUES (1,'Casey','C'),(2,'Taylor','T');
CREATE TEMP TABLE patches (id int PRIMARY KEY, payload jsonb NOT NULL);
INSERT INTO patches VALUES (1,'{"display_name":"Casey A"}'),(2,'{"nickname":null}');
UPDATE profiles p SET
  display_name = CASE WHEN s.payload ? 'display_name' THEN s.payload->>'display_name' ELSE p.display_name END,
  nickname = CASE WHEN s.payload ? 'nickname' THEN s.payload->>'nickname' ELSE p.nickname END
FROM patches s WHERE p.id=s.id;
DO $$ BEGIN
  IF (SELECT jsonb_agg(to_jsonb(p) ORDER BY id) FROM profiles p)
     IS DISTINCT FROM '[{"id":1,"display_name":"Casey A","nickname":"C"},{"id":2,"display_name":"Taylor","nickname":null}]'::jsonb
  THEN RAISE EXCEPTION 'patch confused omitted and null fields'; END IF;
END $$;
ROLLBACK;
