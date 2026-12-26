-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/38-latency-percentiles.sql
-- Continuous median interpolates; discrete median returns an observed value.
-- Count actual measurements separately; empty groups must not report zero latency.
BEGIN;
CREATE TEMP TABLE endpoint(id int PRIMARY KEY);
CREATE TEMP TABLE timing(endpoint_id int REFERENCES endpoint, ms int CHECK(ms>=0));
INSERT INTO endpoint VALUES(1),(2),(3);
INSERT INTO timing VALUES(1,10),(1,20),(1,80),(1,100),(1,NULL),(2,7);
CREATE TEMP VIEW summary AS
 SELECT e.id,count(t.ms) AS samples,
   percentile_cont(0.5) WITHIN GROUP (ORDER BY t.ms) AS median_interpolated,
   percentile_disc(0.5) WITHIN GROUP (ORDER BY t.ms) AS median_observed
 FROM endpoint e LEFT JOIN timing t ON e.id=t.endpoint_id GROUP BY e.id;
DO $$
DECLARE result jsonb;
BEGIN
 SELECT jsonb_agg(jsonb_build_array(id,samples,median_interpolated,median_observed) ORDER BY id)
 INTO result FROM summary;
 IF result IS DISTINCT FROM '[[1,4,50,20],[2,1,7,7],[3,0,null,null]]'::jsonb THEN
   RAISE EXCEPTION 'incorrect latency medians: %',result;
 END IF;
END $$;
ROLLBACK;
