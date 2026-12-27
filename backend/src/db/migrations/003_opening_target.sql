-- Repair a previously saved last-over state without changing the visible game.
-- The future games row exists solely for the prediction foreign key until kickoff.
WITH updated AS (
 UPDATE matches
 SET state=jsonb_set(state,'{nextPrediction}',jsonb_build_object(
     'gameNo',(state->>'gameNo')::int+1,'innings',1,'over',1))
 WHERE state->>'innings'='2' AND state->>'nextPrediction' IS NULL
 RETURNING id,seq,state
), prepared AS (
 INSERT INTO games(match_id,game_no)
 SELECT id,(state->>'gameNo')::int+1 FROM updated ON CONFLICT DO NOTHING
)
UPDATE deliveries d SET ball=jsonb_set(d.ball,'{nextPrediction}',u.state->'nextPrediction')
 FROM updated u WHERE d.match_id=u.id AND d.seq=u.seq;
