-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/49-asset-availability-as-of.sql
-- An assignment is active on [checkout, return); a null return stays active.
BEGIN;
CREATE TEMP TABLE asset(id int PRIMARY KEY);
INSERT INTO asset VALUES (1),(2),(3);
CREATE TEMP TABLE assignment(asset_id int REFERENCES asset, starts timestamptz NOT NULL, ends timestamptz,
 CHECK(ends IS NULL OR ends>starts));
INSERT INTO assignment VALUES
 (1,'2026-12-26 09:00Z','2026-12-26 11:00Z'),
 (1,'2026-12-26 12:00Z',NULL),(2,'2026-12-26 11:00Z','2026-12-26 14:00Z');
CREATE TEMP TABLE snapshots(id int PRIMARY KEY, at_time timestamptz NOT NULL);
INSERT INTO snapshots VALUES (1,'2026-12-26 08:59Z'),(2,'2026-12-26 09:00Z'),
 (3,'2026-12-26 11:00Z'),(4,'2026-12-26 12:00Z'),(5,'2026-12-26 14:00Z');
CREATE TEMP VIEW available AS SELECT s.id AS snapshot, a.id AS asset_id
 FROM snapshots s CROSS JOIN asset a
 WHERE NOT EXISTS(SELECT FROM assignment x WHERE x.asset_id=a.id AND x.starts<=s.at_time
                   AND (x.ends IS NULL OR s.at_time<x.ends));
DO $$
DECLARE actual jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(snapshot,ids) ORDER BY snapshot) INTO actual
 FROM (SELECT snapshot,array_agg(asset_id ORDER BY asset_id) ids FROM available GROUP BY snapshot) q;
 IF actual IS DISTINCT FROM '[[1,[1,2,3]],[2,[2,3]],[3,[1,3]],[4,[3]],[5,[2,3]]]'::jsonb THEN
   RAISE EXCEPTION 'unexpected historical availability: %',actual;
 END IF;
END $$;
ROLLBACK;
