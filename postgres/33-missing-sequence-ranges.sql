-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/33-missing-sequence-ranges.sql
-- Report gaps BETWEEN observed per-stream positions, not missing prefixes or unknown tails.
BEGIN;
CREATE TEMP TABLE received (stream_id int, seq int CHECK (seq > 0), PRIMARY KEY(stream_id,seq));
INSERT INTO received VALUES (1,1),(2,5),(1,7),(1,2),(2,8),(1,9),(2,9),(3,1);
DO $$
DECLARE gaps jsonb;
BEGIN
  WITH ordered AS (
    SELECT stream_id,seq,lag(seq) OVER (PARTITION BY stream_id ORDER BY seq) AS previous
    FROM received
  )
  SELECT jsonb_agg(jsonb_build_array(stream_id,previous+1,seq-1) ORDER BY stream_id,previous)
  INTO gaps FROM ordered WHERE seq::bigint-previous > 1;
  IF gaps IS DISTINCT FROM '[[1,3,6],[1,8,8],[2,6,7]]'::jsonb THEN
    RAISE EXCEPTION 'incorrect missing ranges: %',gaps;
  END IF;
END $$;
ROLLBACK;
