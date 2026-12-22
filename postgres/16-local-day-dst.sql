-- Run: psql -v ON_ERROR_STOP=1 -f postgres/16-local-day-dst.sql
-- Compute each local midnight separately rather than adding 24 hours to a UTC instant.
BEGIN;
SET LOCAL TIME ZONE 'UTC';
CREATE TEMP TABLE practice_day_case (
  day date PRIMARY KEY, expected_hours int
);
INSERT INTO practice_day_case VALUES ('2025-03-09', 23), ('2025-11-02', 25), ('2025-11-03', 24);
CREATE TEMP VIEW practice_day_window AS
SELECT day, expected_hours,
       day::timestamp AT TIME ZONE 'America/New_York' AS starts,
       (day + 1)::timestamp AT TIME ZONE 'America/New_York' AS ends
FROM practice_day_case;

DO $$
BEGIN
  IF EXISTS (SELECT FROM practice_day_window WHERE ends - starts <> expected_hours * interval '1 hour') THEN
    RAISE EXCEPTION 'incorrect duration across a daylight-saving transition';
  END IF;
  -- The boundary is exclusive in the old window, inclusive in the next.
  IF (SELECT count(*) FROM practice_day_window
      WHERE starts <= timestamptz '2025-11-03 05:00+00'
        AND timestamptz '2025-11-03 05:00+00' < ends) <> 1
    OR NOT EXISTS (SELECT FROM practice_day_window WHERE day = '2025-11-03'
      AND starts = timestamptz '2025-11-03 05:00+00') THEN
    RAISE EXCEPTION 'midnight is missing or counted twice';
  END IF;
END $$;
ROLLBACK;
