import { pool, one } from '../db/pool.js'
import { matchReady } from '../config/ai.js'
import { env } from '../config/env.js'
import { commentary } from '../ai/commentary.js'
import { highlights, facts } from '../ai/highlights.js'
import { notify } from '../modules/notifications/notifications.service.js'
import { emit, write } from '../realtime/outbox.js'
// Expiring claims survive worker crashes. attempts acts as a fencing token for late responses.
export async function work() {
  const job = await one(
    pool,
    `WITH picked AS (SELECT match_id,seq,kind FROM jobs WHERE done IS NULL AND available<=now()
 ORDER BY available LIMIT 1 FOR UPDATE SKIP LOCKED)
 UPDATE jobs j SET available=now()+interval '60 seconds',attempts=j.attempts+1 FROM picked p
 WHERE (j.match_id,j.seq,j.kind)=(p.match_id,p.seq,p.kind) RETURNING j.*`
  )
  if (!job) return false
  const { match_id: id, seq, kind, attempts } = job,
    key = [id, seq, kind, attempts],
    start = Date.now()
  const { ball: b } = await one(pool, 'SELECT ball FROM deliveries WHERE match_id=$1 AND seq=$2', [
    id,
    seq,
  ])
  let data,
    status = kind === 'push' ? 'sent' : 'AI'
  try {
    if (kind === 'push') await notify(b)
    else data = kind === 'summary' ? await highlights(b.card) : await commentary(b)
  } catch (error) {
    // Reschedule brief cooldowns without sleeping in a worker. Long quota
    // outages use recorded facts rather than stampeding a newly reset pool.
    const retryAI =
      matchReady &&
      !['configuration', 'model', 'endpoint', 'credentials'].includes(error.reason) &&
      (error.retryMs || 0) <= 20000
    const delay = Math.ceil(Math.max(error.retryMs || 0, attempts * 2500) + Math.random() * 500)
    // A short wait for a reserved slot did not consume provider quota.
    // Keep fencing tokens monotonic and give this job a bounded drain window.
    const contention =
      error.reason === 'busy' &&
      attempts < 16 &&
      Date.now() - new Date(job.queued_at).getTime() < 90000
    if (contention || ((retryAI || kind === 'push') && attempts < 3)) {
      await pool.query(
        "UPDATE jobs SET available=now()+$5*interval '1 millisecond' WHERE match_id=$1 AND seq=$2 AND kind=$3 AND attempts=$4 AND done IS NULL",
        [...key, contention ? 650 + Math.floor(Math.random() * 600) : delay]
      )
      return true
    }
    status = kind === 'push' ? 'failed' : 'fallback'
    data = kind === 'summary' ? facts(b.card).slice(0, 3) : b.commentary
  }
  await write(id, async (c) => {
    if (
      !(
        await c.query(
          'UPDATE jobs SET done=now(),outcome=$5,elapsed_ms=$6 WHERE match_id=$1 AND seq=$2 AND kind=$3 AND attempts=$4 AND done IS NULL',
          [...key, status, Date.now() - start]
        )
      ).rowCount
    )
      return null
    if (kind === 'commentary') {
      const patch = { commentary: data, commentaryStatus: status }
      await c.query('UPDATE deliveries SET ball=ball||$3::jsonb WHERE match_id=$1 AND seq=$2', [
        id,
        seq,
        patch,
      ])
      await emit(c, id, { type: 'commentary', ballSeq: +seq, ...patch })
    } else if (kind === 'summary') {
      const summary = { lines: data, status }
      await c.query(
        'UPDATE innings SET summary=$4 WHERE match_id=$1 AND game_no=$2 AND innings=$3',
        [id, b.gameNo, b.innings, summary]
      )
      await emit(c, id, { type: 'summary', gameNo: b.gameNo, innings: b.innings, summary })
    }
  })
  return true
}
export function workers() {
  let stopped = false
  const timers = new Set()
  async function next() {
    let delay = 500
    try {
      if (await work()) delay = 5
    } catch {
      console.warn('Worker will retry')
    }
    if (!stopped) {
      const timer = setTimeout(() => {
        timers.delete(timer)
        next()
      }, delay)
      timers.add(timer)
    }
  }
  for (let i = 0; i < env.LLM_CONCURRENCY; i++) next()
  const clean = setInterval(
    () =>
      pool
        .query(
          "DELETE FROM outbox WHERE created_at<now()-interval '1 day'; DELETE FROM sessions WHERE expires_at<now(); DELETE FROM attempts WHERE sent_at<now()-interval '1 hour'"
        )
        .catch(() => {}),
    3600000
  )
  return () => {
    stopped = true
    clearInterval(clean)
    for (const t of timers) clearTimeout(t)
  }
}
