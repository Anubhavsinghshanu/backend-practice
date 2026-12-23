-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/19-null-equal-unique.sql
-- PostgreSQL 15+: one default (NULL region) and one override per named region.
BEGIN;
CREATE TEMP TABLE routing_rules (
  service text NOT NULL,
  region text,
  endpoint text NOT NULL,
  CONSTRAINT one_region_rule UNIQUE NULLS NOT DISTINCT (service, region)
);
INSERT INTO routing_rules VALUES ('report', NULL, 'default'), ('report','west','west-1'),
  ('billing',NULL,'billing-default');
DO $$ DECLARE violated text;
BEGIN
  BEGIN
    INSERT INTO routing_rules VALUES ('report',NULL,'duplicate');
  EXCEPTION WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
  END;
  IF violated IS DISTINCT FROM 'one_region_rule' THEN RAISE EXCEPTION 'duplicate default accepted'; END IF;
  INSERT INTO routing_rules VALUES ('report',NULL,'new-default')
  ON CONFLICT ON CONSTRAINT one_region_rule DO UPDATE SET endpoint = excluded.endpoint;
  IF (SELECT count(*) FROM routing_rules) <> 3 OR
     (SELECT endpoint FROM routing_rules WHERE service='report' AND region IS NULL)
       IS DISTINCT FROM 'new-default'
     OR (SELECT endpoint FROM routing_rules WHERE service='report' AND region='west')
       IS DISTINCT FROM 'west-1'
  THEN RAISE EXCEPTION 'upsert must replace only default'; END IF;
END $$;
ROLLBACK;
