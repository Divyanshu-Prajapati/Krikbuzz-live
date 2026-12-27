import { pool, rows } from '../../db/pool.js'
import { cursor, fail } from '../../utils/errors.js'
import { archive, snapshot, history } from './matches.repository.js'
import { aiReady, pushReady, env } from '../../config/env.js'
import { matchReady } from '../../config/ai.js'
import { metrics, providerReport } from '../../ai/provider.js'
export async function details(req, res) {
  res.json({
    ...(await snapshot(req.params.id)),
    aiReady,
    matchReady,
    aiChatOnly: aiReady && env.LLM_CHAT_ONLY === 'true',
    pushKey: pushReady ? env.VAPID_PUBLIC_KEY : null,
  })
}
export async function feed(req, res) {
  const since = cursor(req.query.since),
    head = +req.match.seq
  if (since > head) fail(409, 'Cursor ahead. Load a new snapshot.', 'RESYNC')
  // A return after days offline should not require materializing the entire match in RAM.
  let position = since
  res.type('json')
  while (position < head && !res.destroyed) {
    const batch = await history(pool, req.params.id, position, head, 128)
    if (!batch.length) throw Error('Incomplete delivery log')
    const chunk =
      (position === since ? '{"balls":[' : ',') + batch.map((b) => JSON.stringify(b)).join(',')
    position = batch.at(-1).seq
    if (!res.write(chunk))
      await new Promise((resolve) => {
        function resume() {
          res.off('close', resume)
          res.off('drain', resume)
          resolve()
        }
        res.once('close', resume)
        res.once('drain', resume)
      })
  }
  if (!res.destroyed) res.end(since === head ? '{"balls":[]}' : ']}')
}
export async function older(req, res) {
  const before = cursor(req.query.before)
  res.json({ balls: await history(pool, req.params.id, Math.max(0, before - 37), before - 1) })
}
export async function game(req, res) {
  const cards = await archive(req.params.id, cursor(req.params.game))
  if (!cards.length) fail(404, 'Game not found')
  res.json({ cards })
}
export async function status(req, res) {
  const jobs = await rows(
    pool,
    "SELECT kind,coalesce(outcome,'pending') AS outcome,count(*)::int AS count,round(avg(elapsed_ms)) AS latency FROM jobs WHERE match_id=$1 GROUP BY kind,outcome",
    [req.params.id]
  )
  res.json({
    jobs,
    providers: await providerReport(),
    queue: (
      await rows(
        pool,
        `SELECT count(*) FILTER(WHERE done IS NULL)::int AS depth,
     round(max(extract(epoch from now()-queued_at)) FILTER (WHERE done IS NULL))::int AS "oldestSeconds",
     sum(attempts-1) FILTER(WHERE attempts>1)::int AS retries,
     round(avg((outcome='fallback')::int)*100,2) AS "fallbackPercent",
     round(avg(extract(epoch from done-queued_at)*1000)) AS "completionMs"
     FROM jobs WHERE match_id=$1 AND kind!='push'`,
        [req.params.id]
      )
    )[0],
    aiReady,
    matchReady,
    aiChatOnly: aiReady && env.LLM_CHAT_ONLY === 'true',
    metrics,
    simulator: env.SIMULATOR_ENABLED === 'true',
    redisConfigured: Boolean(env.REDIS_URL),
    lastSeq: +req.match.seq,
    lastTick: req.match.last_tick,
  })
}
