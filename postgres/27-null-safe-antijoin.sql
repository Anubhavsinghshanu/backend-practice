-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/27-null-safe-antijoin.sql
-- Nullable historical references must not hide eligible unassigned inventory.
BEGIN;
CREATE TEMP TABLE assets (id int PRIMARY KEY);
CREATE TEMP TABLE assignments (asset_id int REFERENCES assets, returned_at timestamptz);
INSERT INTO assets VALUES (1),(2),(3);
INSERT INTO assignments VALUES (1,NULL),(2,'2026-01-01 00:00Z'),(NULL,NULL);
DO $$ DECLARE eligible int[];
BEGIN
  SELECT array_agg(a.id ORDER BY a.id) INTO eligible FROM assets a
  WHERE NOT EXISTS (SELECT FROM assignments s
    WHERE s.asset_id=a.id AND s.returned_at IS NULL);
  IF eligible IS DISTINCT FROM ARRAY[2,3] THEN
    RAISE EXCEPTION 'unexpected eligible assets: %', eligible;
  END IF;
  -- Show the counterexample: NULL makes NOT IN unknown for unmatched values.
  IF EXISTS (SELECT FROM assets WHERE id NOT IN
    (SELECT asset_id FROM assignments WHERE returned_at IS NULL)) THEN
    RAISE EXCEPTION 'fixture no longer demonstrates NOT IN null behavior';
  END IF;
END $$;
ROLLBACK;
