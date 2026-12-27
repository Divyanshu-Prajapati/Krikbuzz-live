import WebSocket from 'ws'
import { setTimeout as pause } from 'node:timers/promises'
import assert from 'node:assert/strict'
const [base = 'http://localhost:4000', match = 'demo', second = base] = process.argv.slice(2)
const path = '/api/matches/' + encodeURIComponent(match)
async function get(route) {
  const res = await fetch(new URL(route, base))
  if (!res.ok) throw Error('HTTP ' + res.status)
  return res.json()
}
async function calibrate() {
  const samples = []
  for (let i = 0; i < 7; i++) {
    const start = Date.now(),
      { now } = await get('/api/time'),
      end = Date.now()
    samples.push({ offset: now - (start + end) / 2, error: (end - start) / 2 + 1 })
  }
  return samples.sort((a, b) => a.error - b.error)[0]
}
const clock = await calibrate()
const head = async () => (await get(path)).lastSeq
const first = await head()
let duplicates = 0,
  gaps = 0,
  missing = 0
function connect(i, since) {
  const url = new URL('/ws', i % 2 ? second : base)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.search = new URLSearchParams({ matchId: match, since })
  const ws = new WebSocket(url),
    received = new Map()
  const client = { ws, received, last: since }
  ws.on('message', (raw) => {
    const receipt = Date.now()
    const e = JSON.parse(raw)
    if (e.type === 'ready') client.ready = true
    if (e.type !== 'ball') return
    if (received.has(e.seq)) duplicates++
    if (e.seq !== client.last + 1) gaps++
    client.last = e.seq
    received.set(e.seq, receipt + clock.offset - Date.parse(e.createdAt))
  })
  return client
}
async function until(fn, timeout) {
  const limit = Date.now() + timeout
  while (!fn() && Date.now() < limit) await pause(50)
  return fn()
}
const clients = Array.from({ length: 50 }, (_, i) => connect(i, first))
try {
  assert(await until(() => clients.every((c) => c.ready), 15000), 'Some clients never became ready')
  const start = await head(),
    end = start + 30
  console.log('Window', start + 1, 'to', end)
  await until(() => clients.every((c) => c.last >= end), 96000)
  const reference = (await get(path + '/balls?since=' + start)).balls.filter((b) => b.seq <= end)
  assert.equal(reference.length, 30)
  const times = []
  for (const c of clients)
    for (const b of reference) {
      const delay = c.received.get(b.seq)
      if (delay == null) missing++
      else times.push(delay)
    }
  times.sort((a, b) => a - b)
  const pct = (q) => times[Math.ceil(q * times.length) - 1]
  const intervals = reference
    .slice(1)
    .map((b, i) => Date.parse(b.createdAt) - Date.parse(reference[i].createdAt))
  const check = await calibrate()
  const uncertainty = Math.max(clock.error, check.error) + Math.abs(clock.offset - check.offset)
  console.log({
    samples: times.length,
    missing,
    duplicates,
    gaps,
    p50: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99),
    max: pct(1),
    maxGap: Math.max(...intervals),
    minGap: Math.min(...intervals),
    uncertainty,
    bytes: Buffer.byteLength(JSON.stringify(reference[0])),
  })
  assert(!missing && !duplicates && !gaps && pct(1) < 1000 && Math.max(...intervals) <= 3000)
  assert(
    uncertainty < 100 && pct(1) + uncertainty < 1000 && times[0] >= -uncertainty,
    'Inconclusive clock calibration'
  )
  const cursors = clients.slice(0, 5).map((c) => {
    c.ws.terminate()
    return c.last
  })
  await until(() => clients[5].last >= end + 4, 15000)
  const resumedAt = await head()
  for (const [i, cursor] of cursors.entries()) {
    assert(resumedAt - cursor >= 3)
    clients[i] = connect(i, cursor)
  }
  assert(await until(() => clients.every((c) => c.last > resumedAt), 10000))
  const replay = (await get(path + '/balls?since=' + Math.min(...cursors))).balls
  for (const [i, cursor] of cursors.entries())
    for (const b of replay)
      if (b.seq > cursor && b.seq <= resumedAt + 1) assert(clients[i].received.has(b.seq))
  assert(!gaps && !duplicates)
  console.log('PASS: 5 reconnects followed by live delivery')
} finally {
  clients.forEach((c) => c.ws.terminate())
}
