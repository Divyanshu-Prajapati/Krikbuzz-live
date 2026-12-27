import { rows } from '../../db/pool.js'
export const ranks = (c, id) =>
  rows(
    c,
    `SELECT user_id AS "userId",name,sum(points)::int points,
 count(*) FILTER(WHERE points=10)::int correct,count(*)::int settled,
 (row_number() OVER(ORDER BY sum(points) DESC,count(*) FILTER(WHERE points=10) DESC,user_id))::int rank
 FROM predictions JOIN users ON user_id=id WHERE match_id=$1 AND points IS NOT NULL GROUP BY user_id,name ORDER BY rank`,
    [id]
  )
