import { fork } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as pause } from 'node:timers/promises'
import WebSocket from 'ws'
import { createClient } from 'redis'
import { temporary } from '../tests/fixtures/temporary.js'
import { fixture } from '../tests/fixtures/provider.js'
import { verifyChat, verifyPersisted } from './chatCluster.js'
const url = process.env.TEST_REDIS_URL
if (!url) throw Error('Set TEST_REDIS_URL in your shell for this isolated cluster check')
const redis = createClient({ url, socket: { reconnectStrategy: false } })
redis.on('error', () => console.warn('Test Redis disconnected'))
await redis.connect()
const clean = await temporary()
const provider = await fixture()
Object.assign(process.env, {
  REDIS_URL: url,
  SIMULATOR_ENABLED: 'true',
  BALL_INTERVAL_MS: '550',
  HOST: '127.0.0.1',

  PORT: '0',
})
const { tx, pool } = await import('../src/db/pool.js')
const { migrate } = await import('../src/db/migrate.js')
const children = new Set(),
  sockets = []
async function start() {
  const child = fork(new URL('../src/server.js', import.meta.url), [], { silent: true })
  children.add(child)
  child.stderr.pipe(process.stderr)
  const [message] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(10000) })
  const port = Number(/listening (\d+)/.exec(message.toString())?.[1])
  assert(port)
  return { child, port }
}
async function stop({ child }) {
  if (child.exitCode === null) {
    const stopped = once(child, 'exit')
    child.kill('SIGTERM')
    await stopped
  }
  children.delete(child)
}
async function waitFor(check) {
  for (let i = 0; i < 200; i++) {
    if (check()) return
    await pause(60)
  }
  throw Error('Cluster catch-up timeout')
}
function watch({ port }, since = 0) {
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws?matchId=demo&since=' + since)
  sockets.push(ws)
  const balls = []
  ws.on('message', (raw) => {
    const b = JSON.parse(raw)
    if (b.type === 'ball') balls.push(b)
  })
  return balls
}
try {
  await tx(migrate)
  let wakes = 0
  await redis.subscribe('krikbuzz:demo', () => wakes++)
  const a = await start(),
    first = watch(a)
  await waitFor(() => first.length >= 2)
  const b = await start(),
    survivor = watch(b)
  await waitFor(() => survivor.length >= 6 && first.length >= 6)
  assert.deepEqual(
    first.slice(0, 6).map((e) => e.seq),
    survivor.slice(0, 6).map((e) => e.seq)
  )
  const messages = await verifyChat([a.port, b.port], waitFor)
  await stop(a)
  const head = first.at(-1).seq
  await waitFor(() => survivor.length >= head + 3)
  const c = await start(),
    back = watch(c, head)
  await waitFor(() => back.length >= 5 && survivor.length >= head + 5)
  await verifyPersisted(c.port, messages)
  assert(wakes > 0)
  const transcript = [...first, ...back]
  for (const [i, e] of transcript.entries()) assert.equal(e.seq, i + 1)
  for (const [i, e] of survivor.entries()) {
    assert.equal(e.seq, i + 1)
    if (i) {
      const dt = Date.parse(e.createdAt) - Date.parse(survivor[i - 1].createdAt)
      assert(dt >= 540 && dt <= 3000, 'Gap or competing tick: ' + dt)
    }
  }
  console.log(
    'PASS: first process stopped after',
    head,
    'surviving stream through',
    survivor.length,
    'reconnected stream through',
    back.at(-1).seq,
    'Redis wake signals',
    wakes
  )
} finally {
  for (const s of sockets) s.terminate()
  await Promise.all([...children].map((child) => stop({ child })))
  provider.close()
  await redis.quit()
  await pool.end()
  await clean()
}
