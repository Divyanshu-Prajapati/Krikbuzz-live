import { rows, pool } from '../../db/pool.js'
export const history = (id, uid) =>
  rows(
    pool,
    `SELECT game_no AS "gameNo",innings,over_no AS "over",bucket,points,actual,void FROM predictions WHERE match_id=$1 AND user_id=$2 ORDER BY created_at DESC LIMIT 100`,
    [id, uid]
  )
export const insert = (c, id, uid, t, bucket) =>
  c.query(
    'INSERT INTO predictions(match_id,user_id,game_no,innings,over_no,bucket) VALUES($1,$2,$3,$4,$5,$6)',
    [id, uid, t.gameNo, t.innings, t.over, bucket]
  )
export async function settle(c, id, b, awards) {
  const args = [id, b.gameNo, b.innings, b.over]
  const result = await c.query(
    `UPDATE predictions SET actual=$5, points=CASE bucket WHEN '0-5' THEN $6::int WHEN '6-10' THEN $7::int ELSE $8::int END
 WHERE match_id=$1 AND game_no=$2 AND innings=$3 AND over_no=$4 AND points IS NULL AND NOT void`,
    [...args, b.card.overRuns, ...awards]
  )
  if (b.card.ended)
    await c.query(
      'UPDATE predictions SET void=true WHERE match_id=$1 AND game_no=$2 AND innings=$3 AND over_no>$4 AND points IS NULL',
      args
    )
  return result.rowCount
}
