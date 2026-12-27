import { deliver } from './scoring.js'
import { match, roster } from '../modules/matches/matches.repository.js'
import { scorePicks } from '../modules/predictions/predictions.service.js'
import { ranks } from '../modules/leaderboard/leaderboard.repository.js'
import { env, pushReady } from '../config/env.js'
import { write, emit } from '../realtime/outbox.js'
import { one } from '../db/pool.js'
export async function step(id, { scheduled = false, input } = {}) {
  return write(id, async (c) => {
    // Competing schedulers share a DB clock and row lease. A timer never queues another tick while busy.
    if (
      scheduled &&
      !(await one(c, 'SELECT pg_try_advisory_xact_lock(hashtext($1)) AS ok', [id])).ok
    )
      return null
    const m = await match(c, id, true)
    if (
      scheduled &&
      !(
        await one(
          c,
          "SELECT last_tick IS NULL OR last_tick <= clock_timestamp()-$2*interval '1 millisecond' AS due FROM matches WHERE id=$1",
          [id, env.BALL_INTERVAL_MS]
        )
      ).due
    )
      return null
    const { state, ball: b } = deliver(
      m.state,
      await roster(c, m),
      typeof input === 'function' ? input() : input
    )
    const seq = Number(m.seq) + 1,
      { gameNo, innings, card } = b
    Object.assign(b, { type: 'ball', matchId: id, seq })
    // Predictions have a games FK. Prepare the row under the writer lock, but
    // wait for the actual first delivery before announcing the new game.
    const future = state.nextPrediction.gameNo
    if (future > gameNo || gameNo !== m.state.gameNo)
      await c.query('INSERT INTO games(match_id,game_no) VALUES($1,$2) ON CONFLICT DO NOTHING', [
        id,
        Math.max(gameNo, future),
      ])
    if (gameNo !== m.state.gameNo) {
      await emit(c, id, { type: 'gameStart', gameNo })
    }
    await c.query(
      'INSERT INTO innings(match_id,game_no,innings,card) VALUES($1,$2,$3,$4) ON CONFLICT(match_id,game_no,innings) DO UPDATE SET card=excluded.card',
      [id, gameNo, innings, card]
    )
    if (state.result)
      await c.query('UPDATE games SET result=$3 WHERE match_id=$1 AND game_no=$2', [
        id,
        gameNo,
        state.result,
      ])
    if (card.overDone || card.ended) {
      if (await scorePicks(c, id, b))
        await emit(c, id, { type: 'leaderboard', leaderboard: await ranks(c, id) })
    }
    const tick = await one(
      c,
      'UPDATE matches SET seq=$2,state=$3,last_tick=clock_timestamp() WHERE id=$1 RETURNING last_tick',
      [id, seq, state]
    )
    b.createdAt = tick.last_tick.toISOString()
    await c.query(
      'INSERT INTO deliveries(match_id,seq,game_no,innings,over_no,striker,partner,bowler,ball) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
      [id, seq, gameNo, innings, b.over, b.strikerId, b.partnerId, b.bowlerId, b]
    )
    const kinds = ['commentary']
    if (card.ended) kinds.push('summary')
    if (b.wicket && pushReady) kinds.push('push')
    await c.query('INSERT INTO jobs(match_id,seq,kind) SELECT $1,$2,unnest($3::text[])', [
      id,
      seq,
      kinds,
    ])
    await emit(c, id, { type: 'ball', seq })
    if (card.ended) await emit(c, id, { type: 'inningsEnd', gameNo, innings })
    return b
  })
}
export function simulate(nextInput) {
  let timer,
    stopped = false
  async function tick() {
    try {
      await step('demo', { scheduled: true, input: nextInput })
    } catch (e) {
      console.error('Simulation tick failed', e.code ?? e.name)
    }
    if (!stopped) timer = setTimeout(tick, Math.min(200, env.BALL_INTERVAL_MS))
  }
  tick()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
