-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/35-merge-overlapping-intervals.sql
-- Merge touching maintenance windows per service. Nested intervals require the
-- maximum prior end, not simply lag(end), to avoid a false gap.
BEGIN;
CREATE TEMP TABLE windows (
  id int PRIMARY KEY, service text NOT NULL, starts int NOT NULL,
  ends int NOT NULL CHECK (ends > starts)
);
INSERT INTO windows VALUES
 (1,'A',1,9),(2,'A',2,3),(3,'A',7,10),(4,'A',10,12),(5,'A',15,16),
 (6,'B',3,6),(7,'B',5,9),(8,'B',3,4);
DO $$
DECLARE merged jsonb;
BEGIN
  WITH prior AS (
    SELECT *,max(ends) OVER (
      PARTITION BY service ORDER BY starts,ends,id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING
    ) AS prior_end FROM windows
  ), labelled AS (
    SELECT *,sum(CASE WHEN prior_end IS NULL OR starts>prior_end THEN 1 ELSE 0 END)
      OVER (PARTITION BY service ORDER BY starts,ends,id ROWS UNBOUNDED PRECEDING) AS island
    FROM prior
  ), combined AS (
    SELECT service,min(starts) AS starts,max(ends) AS ends FROM labelled GROUP BY service,island
  )
  SELECT jsonb_agg(jsonb_build_array(service,starts,ends) ORDER BY service,starts) INTO merged
  FROM combined;
  IF merged IS DISTINCT FROM '[["A",1,12],["A",15,16],["B",3,9]]'::jsonb THEN
    RAISE EXCEPTION 'wrong merged windows: %',merged;
  END IF;
END $$;
ROLLBACK;
