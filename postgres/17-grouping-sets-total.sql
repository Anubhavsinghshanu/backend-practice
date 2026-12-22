-- Run: psql -v ON_ERROR_STOP=1 -f postgres/17-grouping-sets-total.sql
-- GROUPING differentiates a real NULL (unrouted) from the grand total.
BEGIN;
CREATE TEMP TABLE practice_delivery (route text, units int NOT NULL);
INSERT INTO practice_delivery VALUES ('night', 2), ('night', 3), (NULL, 7);
CREATE TEMP VIEW practice_route_report AS
SELECT route, grouping(route) AS total_flag, sum(units) AS units
FROM practice_delivery
GROUP BY GROUPING SETS ((route), ());

DO $$
BEGIN
  IF (SELECT count(*) FROM practice_route_report) <> 3
     OR (SELECT units FROM practice_route_report WHERE route IS NULL AND total_flag = 0) IS DISTINCT FROM 7
     OR (SELECT units FROM practice_route_report WHERE route IS NULL AND total_flag = 1) IS DISTINCT FROM 12
     OR (SELECT units FROM practice_route_report WHERE route = 'night' AND total_flag = 0) IS DISTINCT FROM 5 THEN
    RAISE EXCEPTION 'report conflated an unrouted group and the grand total';
  END IF;
END $$;
ROLLBACK;
