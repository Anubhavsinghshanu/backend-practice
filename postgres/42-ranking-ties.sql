-- Run: psql -X -v ON_ERROR_STOP=1 -f postgres/42-ranking-ties.sql
-- Rank skips positions after a tie; dense_rank counts distinct scores.
-- A deterministic display order is separate from the peer definition.
BEGIN;
CREATE TEMP TABLE score(team text, agent int, points int NOT NULL, PRIMARY KEY(team,agent));
INSERT INTO score VALUES('a',1,80),('a',2,80),('a',3,70),('a',4,60),('b',1,90),('b',2,50);
CREATE TEMP VIEW standing AS
 SELECT team,agent,rank() OVER(PARTITION BY team ORDER BY points DESC) AS competition_rank,
 dense_rank() OVER(PARTITION BY team ORDER BY points DESC) AS score_band
 FROM score;
DO $$
DECLARE actual jsonb; selected int[];
BEGIN
 SELECT jsonb_agg(jsonb_build_array(team,agent,competition_rank,score_band) ORDER BY team,competition_rank,agent)
 INTO actual FROM standing;
 IF actual IS DISTINCT FROM '[["a",1,1,1],["a",2,1,1],["a",3,3,2],["a",4,4,3],["b",1,1,1],["b",2,2,2]]'::jsonb THEN
   RAISE EXCEPTION 'incorrect ranks: %',actual;
 END IF;
 SELECT array_agg(agent ORDER BY agent) INTO selected FROM standing WHERE team='a' AND score_band<=2;
 IF selected IS DISTINCT FROM ARRAY[1,2,3] THEN RAISE EXCEPTION 'incorrect top two score bands'; END IF;
END $$;
ROLLBACK;
