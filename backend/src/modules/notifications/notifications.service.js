import webpush from 'web-push'
import { z } from 'zod'
import { pool, rows } from '../../db/pool.js'
import { env, pushReady } from '../../config/env.js'
import { fail } from '../../utils/errors.js'
if (pushReady)
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY)
const endpoint = z.url().refine((s) => {
  const u = new URL(s)
  return (
    u.protocol === 'https:' &&
    !u.username &&
    !u.password &&
    !u.port &&
    /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
      u.hostname
    )
  )
})
export async function subscribe(id, uid, data, remove) {
  if (remove)
    return pool.query('DELETE FROM subscriptions WHERE endpoint=$1 AND user_id=$2', [
      endpoint.parse(data?.endpoint),
      uid,
    ])
  if (!pushReady) fail(503, 'Wicket notifications are not configured.')
  const sub = z
    .object({
      endpoint,
      keys: z.object({ auth: z.string().min(16).max(64), p256dh: z.string().min(80).max(128) }),
    })
    .parse(data)
  await pool.query(
    'INSERT INTO subscriptions(endpoint,user_id,match_id,subscription) VALUES($1,$2,$3,$4) ON CONFLICT(endpoint) DO UPDATE SET subscription=$4,match_id=$3,user_id=$2,created_at=now()',
    [sub.endpoint, uid, id, sub]
  )
}
export async function notify(b) {
  if (!pushReady || !b.wicket || Date.now() - Date.parse(b.createdAt) > 60000) return
  const subs = await rows(
    pool,
    'SELECT subscription FROM subscriptions WHERE match_id=$1 AND created_at<=$2',
    [b.matchId, b.createdAt]
  )
  const payload = JSON.stringify({
    matchId: b.matchId,
    seq: b.seq,
    body: b.batter + ' out! ' + b.score.runs + '/' + b.score.wickets + ' (' + b.score.overs + ')',
  })
  let failed = false
  for (let i = 0; i < subs.length; i += 10)
    await Promise.all(
      subs.slice(i, i + 10).map(async ({ subscription: s }) => {
        try {
          await webpush.sendNotification(s, payload, { TTL: 60, timeout: 4000 })
        } catch (e) {
          if ([404, 410].includes(e.statusCode))
            await pool.query('DELETE FROM subscriptions WHERE endpoint=$1', [s.endpoint])
          else failed = true
        }
      })
    )
  if (failed) throw Error('Push failed')
}
