import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'

// CLI diagnostics run in memory. The server installs a transactional adapter
// on startup. Each call holds a short lock only while changing admission state.
let transaction
export function coordinate(tx) {
  transaction = tx
}
const memory = new Map()
async function change(id, update) {
  if (!transaction) {
    if (!memory.has(id)) memory.set(id, {})
    return update(memory.get(id), Date.now())
  }
  return transaction(async (c) => {
    await c.query('INSERT INTO ai_capacity(group_id) VALUES ($1) ON CONFLICT DO NOTHING', [id])
    const {
      rows: [{ state, now }],
    } = await c.query(
      'SELECT state, floor(extract(epoch from clock_timestamp())*1000)::bigint AS now FROM ai_capacity WHERE group_id=$1 FOR UPDATE',
      [id]
    )
    const answer = update(state, Number(now))
    await c.query('UPDATE ai_capacity SET state=$2 WHERE group_id=$1', [id, state])
    return answer
  })
}
export function unavailable(reason, retryMs) {
  return Object.assign(Error('AI unavailable'), { reason, retryMs })
}
// A timed-out process cannot permanently own a slot. After a cooldown,
// only one lease probes the provider until it succeeds or expires.
export async function acquire(client, feature, deadline, queueMs) {
  const token = randomUUID(),
    stop = Math.min(deadline, Date.now() + queueMs)
  const waiting = (client.waiting ??= {})
  if ((waiting[feature] || 0) >= Math.max(5, client.slots * 3)) throw unavailable('busy')
  waiting[feature] = (waiting[feature] || 0) + 1
  try {
    do {
      const remaining = deadline - Date.now()
      if (remaining <= 0) throw unavailable('timeout')
      const result = await change(client.group, (s, now) => {
        s.active = (s.active || []).filter((row) => row.until > now)
        if (s.pause > now) return { reason: 'quota', retryMs: s.pause - now }
        if (s.pause && s.active.some((row) => row.probe)) return { reason: 'quota', retryMs: 500 }
        // Reserve a slot for chat when sharing the endpoint. With a small
        // single-slot endpoint, a bounded queue keeps the service responsive.
        const bg = feature === 'commentary' || feature === 'summary'
        const ceiling = client.slots - (bg || feature === 'ask' ? client.reserve : 0)
        if (
          s.active.length >= ceiling ||
          (bg && s.active.filter((row) => row.bg).length >= client.background)
        )
          return { reason: 'busy' }
        s.active.push({
          token,
          feature,
          bg,
          probe: Boolean(s.pause),
          until: now + remaining + 1500,
        })
        return { token }
      })
      if (result.token) return token
      if (result.reason === 'quota') throw unavailable('quota', result.retryMs)
      if (Date.now() >= stop) throw unavailable('busy')
      await sleep(60 + Math.random() * 40)
    } while (Date.now() < stop)
    throw unavailable('busy')
  } finally {
    waiting[feature]--
  }
}
export async function release(client, token, feature, error, elapsed, usage) {
  await change(client.group, (state, now) => {
    const slot = state.active.find((x) => x.token === token)
    state.active = state.active.filter((x) => x.token !== token)
    if (!slot) return
    const stats = (state.features ??= {})
    const f = (stats[feature] ??= { calls: 0, errors: 0, totalMs: 0 })
    f.calls++
    if (usage.prompt_tokens != null && usage.completion_tokens != null) {
      f.meteredCalls = (f.meteredCalls || 0) + 1
      f.inputTokens = (f.inputTokens || 0) + usage.prompt_tokens
      f.outputTokens = (f.outputTokens || 0) + usage.completion_tokens
    }
    f.totalMs += elapsed
    if (error) {
      f.errors++
      f.lastFailure = now
      f.reason = error.reason
      if (error.reason === 'quota') {
        state.pause = Math.max(state.pause || 0, now + error.retryMs)
      } else if (slot.probe && state.pause <= now) state.pause = 0
    } else {
      f.lastSuccess = now
      if (slot.probe && state.pause <= now) state.pause = 0
    }
  })
}
export async function capacityReport(client) {
  if (!client) return { configured: false }
  const report = (s, now) => ({
    configured: true,
    slots: client.slots,
    active: (s.active || []).filter((row) => row.until > now).length,
    waitingHere: Object.values(client.waiting || {}).reduce((a, b) => a + b, 0),
    cooldownSeconds: Math.ceil(Math.max(0, (s.pause || 0) - now) / 1000),
    features: Object.fromEntries(
      Object.entries(s.features || {}).map(([k, v]) => [
        k,
        {
          ...v,
          meanMs: Math.round(v.totalMs / v.calls),
          recent: Boolean(v.lastSuccess && now - v.lastSuccess < 300000),
        },
      ])
    ),
  })
  if (!transaction) return report(memory.get(client.group) || {}, Date.now())
  const { rows } = await transaction((c) =>
    c.query('SELECT state FROM ai_capacity WHERE group_id=$1', [client.group])
  )
  return report(rows[0]?.state || {}, Date.now())
}
