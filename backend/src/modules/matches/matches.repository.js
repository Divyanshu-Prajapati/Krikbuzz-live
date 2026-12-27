import { one, rows, pool, tx } from '../../db/pool.js'
import { fail } from '../../utils/errors.js'
export async function match(c, id, lock = false) {
  const row = await one(
    c,
    'SELECT id,state,seq,last_tick,home,away,event_no FROM matches WHERE id=$1' +
      (lock ? ' FOR UPDATE' : ''),
    [id]
  )
  if (!row) fail(404, 'Match not found', 'NO_MATCH')
  return row
}
export async function roster(c, m) {
  const list = await rows(
    c,
    `SELECT t.id,t.name,json_agg(json_build_object('id',p.id,'name',p.name) ORDER BY position) players
 FROM teams t JOIN players p ON p.team_id=t.id WHERE t.id IN ($1,$2) GROUP BY t.id`,
    [m.home, m.away]
  )
  return [m.home, m.away].map((id) => list.find((t) => t.id === id))
}
export const history = async (c, id, since, head, limit = null) =>
  (
    await rows(
      c,
      'SELECT ball FROM deliveries WHERE match_id=$1 AND seq>$2 AND seq<=$3 ORDER BY seq LIMIT $4',
      [id, since, head, limit]
    )
  ).map((row) => row.ball)
export async function snapshot(id, full = true) {
  return tx(async (c) => {
    const m = await match(c, id),
      card = m.state.cards.at(-1)
    const base = {
      id,
      teams: await roster(c, m),
      status: 'live',
      lastSeq: +m.seq,
      version: +m.event_no,
      updatedAt: m.last_tick,
      gameNo: m.state.gameNo,
      innings: m.state.innings,
      score: { runs: card.runs, wickets: card.wickets, overs: card.overs, runRate: card.runRate },
      nextPrediction: m.state.nextPrediction,
      result: m.state.result,
    }
    if (!full) return base
    return {
      ...base,
      state: m.state,
      balls: await history(c, id, Math.max(0, m.seq - 36), m.seq),
      summaries: await rows(
        c,
        'SELECT game_no AS "gameNo",innings,summary FROM innings WHERE match_id=$1 AND summary IS NOT NULL ORDER BY game_no DESC,innings DESC LIMIT 4',
        [id]
      ),
    }
  }, 'ISOLATION LEVEL REPEATABLE READ READ ONLY')
}
export const list = async () =>
  Promise.all(
    (await rows(pool, 'SELECT id FROM matches ORDER BY id')).map((m) => snapshot(m.id, false))
  )
export const archive = (id, game) =>
  rows(
    pool,
    'SELECT innings,card,summary FROM innings WHERE match_id=$1 AND game_no=$2 ORDER BY innings',
    [id, game]
  )
