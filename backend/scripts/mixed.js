// Run on a private test database. No fixtures supply model responses here.
// The quick version scripts cricket outcomes only. --long uses the ordinary random loop.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'
import WebSocket from 'ws'
import { aiEnv as settings, aiReady, matchReady } from '../src/config/ai.js'
import { temporary } from '../tests/fixtures/temporary.js'
import { threat } from './chatSamples.js'

const long = process.argv.includes('--long')
console.log(
  long
    ? 'Full random game through rollover, typically 8–10 minutes and 250–320 model calls plus retries.'
    : '30 deliveries at 2s, about 1–2 minutes and 38 model calls plus retries.'
)
if (
  !aiReady ||
  !matchReady ||
  [settings.LLM_MODEL, settings.MATCH_LLM_MODEL, settings.CHAT_BACKUP_MODEL].some((x) =>
    /fixture|mock|stub/i.test(x)
  )
)
  throw Error('UNVERIFIED. Configure full AI and real models for this check.')
for (const base of [
  settings.LLM_BASE_URL,
  settings.MATCH_LLM_BASE_URL,
  settings.CHAT_BACKUP_ENABLED === 'true' && settings.CHAT_BACKUP_BASE_URL,
]) {
  if (
    base &&
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(base).hostname) &&
    !process.argv.includes('--confirm-hosted')
  )
    throw Error(
      'This may use paid inference. Use local services or authorize the cost with --confirm-hosted.'
    )
}
if (!existsSync(new URL('../../frontend/dist/index.html', import.meta.url)))
  throw Error('Run npm run build first.')
const clean = await temporary()
const server = createServer()
let db, closeHub, stop, workersOff, browser, ws
const input = [4, 0, 6, 1, 0, 2, 0, 4, 6, 0, ...Array(10).fill('W'), 1, 2, 0, 0, 1, 0, 4, 0, 1, 0]
const samples = [
  'What a six!',
  'Amazing batting!',
  'Kya batting kar raha hai bhai!',
  'Great catch!',
]
function counts(values) {
  const a = [...values].sort((x, y) => x - y)
  const at = (p) => a[Math.ceil(a.length * p) - 1]
  return { n: a.length, p50: at(0.5), p95: at(0.95), max: a.at(-1) }
}
async function until(fn, ms) {
  const start = Date.now()
  while (!(await fn())) {
    if (Date.now() - start > ms) throw Error('Timed out waiting for a live test condition')
    await wait(100)
  }
}
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  Object.assign(process.env, settings, {
    CLIENT_ORIGIN: origin,
    BALL_INTERVAL_MS: '2000',
    SIMULATOR_ENABLED: 'true',
  })
  db = await import('../src/db/pool.js')
  const { migrate } = await import('../src/db/migrate.js')
  const { seed } = await import('../src/db/seeds/demo.js')
  await db.tx(migrate)
  await db.tx(seed)
  const { app } = await import('../src/app.js')
  const { hub } = await import('../src/realtime/hub.js')
  const { workers } = await import('../src/jobs/worker.js')
  const { simulate } = await import('../src/cricket/simulator.js')
  const { facts } = await import('../src/ai/highlights.js')
  const { providerReport } = await import('../src/ai/provider.js')
  server.on('request', app)
  closeHub = hub(server)
  const path = '/api/matches/demo'
  const route = origin + '/matches/demo/chat'
  browser = await chromium.launch(
    existsSync('/usr/bin/chromium') ? { executablePath: '/usr/bin/chromium' } : {}
  )
  async function fan(name, width) {
    const p = await browser.newPage({ viewport: { width, height: 850 } })
    await p.goto(route)
    await p.getByText('Sign in to chat').click()
    await p.getByText('Create account').click()
    await p.getByLabel('Display name').fill(name)
    await p.getByLabel('Email address').fill(name + '@example.test')
    await p.getByLabel('Password', { exact: true }).fill(randomUUID())
    await p.getByRole('button', { name: 'Create account' }).click()
    await expect(p.getByLabel('Message', { exact: true })).toBeEditable({ timeout: 15000 })
    return p
  }
  const fans = await Promise.all([fan('Asha', 390), fan('Ravi', 1280)])
  const guest = await browser.newPage()
  await guest.goto(route)
  await expect(guest.getByText('Sign in to chat')).toBeVisible()
  const balls = [],
    patches = [],
    summaries = [],
    latency = [],
    answers = [],
    errors = [],
    approved = []
  let ready = false
  ws = new WebSocket(origin.replace('http', 'ws') + '/ws?matchId=demo&since=0')
  ws.on('message', (raw) => {
    const e = JSON.parse(raw)
    if (e.type === 'ready') ready = true
    if (e.type === 'commentary') patches.push({ ...e, at: Date.now() })
    if (e.type === 'summary') summaries.push(e.summary)
    if (e.type === 'ball') balls.push(e)
    if (e.type === 'chat') approved.push(e.message.text)
  })
  await until(() => ready, 5000)
  const pending = () =>
    db.one(db.pool, 'SELECT count(*)::int AS n FROM jobs WHERE done IS NULL').then((r) => r.n)
  async function send(index, text, status) {
    const page = fans[index],
      field = page.getByLabel('Message', { exact: true })
    await field.fill(text)
    const response = page.waitForResponse(
      (r) => r.url() === origin + path + '/chat' && r.request().method() === 'POST'
    )
    const start = Date.now()
    await field.press('Enter')
    const r = await response
    const other = fans[1 - index]
    assert.equal(r.status(), status, 'Unexpected moderation status ' + r.status())
    const bubble = (p) => p.getByRole('log').getByText(text, { exact: true })
    if (status === 201) {
      await bubble(other).waitFor({ state: 'visible', timeout: 8000 })
      latency.push(Date.now() - start)
    }
    for (const p of [...fans, guest]) await expect(bubble(p)).toHaveCount(status === 201 ? 1 : 0)
    console.log(
      'Chat',
      status,
      status === 201 ? latency.at(-1) + 'ms submit through peer display' : 'threat withheld'
    )
  }
  async function ask() {
    const response = await fetch(origin + path + '/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Who is the top scorer?' }),
    })
    const result = await response.json()
    console.log('Ask', result.source, result.asOf, result.answer)
    assert.equal(result.source, 'AI')
    const at = balls.find((b) => b.seq === result.asOf)
    const cards = new Map()
    for (const b of balls)
      if (b.seq <= at.seq && b.gameNo === at.gameNo) cards.set(b.innings, b.card)
    const bat = [...cards.values()].flatMap((c) => c.bat)
    const max = Math.max(...bat.map((p) => p.runs))
    const expected = max
      ? bat
          .filter((p) => p.runs === max)
          .map((p) => p.name)
          .join(' and ') +
        ' — ' +
        max +
        ' runs.'
      : 'No batter has scored yet.'
    assert(result.answer.endsWith(expected))
    answers.push(result.asOf)
  }
  const tasks = []
  function schedule(n, job) {
    tasks.push(
      (async () => {
        await until(() => balls.length >= n, n * 3100 + 5000)
        await job()
      })().catch((e) => {
        errors.push(e)
        console.warn('Failed operation', n, e.message.slice(0, 130))
      })
    )
  }
  workersOff = workers()
  stop = simulate(
    long
      ? undefined
      : () => {
          const event = input.shift() ?? 0
          return event === 'W' ? { wicket: true } : { batRuns: event }
        }
  )
  schedule(3, () => send(0, samples[0], 201))
  schedule(6, () => send(1, samples[1], 201))
  schedule(10, ask)
  schedule(14, () => send(1, threat, 422))
  schedule(20, () => send(0, samples[2], 201))
  schedule(24, () => send(1, samples[3], 201))
  schedule(26, ask)
  if (long) {
    // Keep using both endpoints after the initial burst, including in the chase.
    for (const [at, text] of [
      [60, 'India is playing really well.'],
      [100, 'Great bowling today!'],
      [150, 'What a shot!'],
    ]) {
      tasks.push(
        (async () => {
          await until(() => balls.length >= at || balls.at(-1)?.gameNo > 1, at * 3200 + 10000)
          if (balls.at(-1).gameNo > 1) return
          samples.push(text)
          await send(samples.length % 2, text, 201)
        })().catch((e) => errors.push(e))
      )
    }
  }
  const began = Date.now(),
    trend = []
  let last = 0
  while (balls.length < 30 || (long && balls.at(-1).gameNo === 1)) {
    if (Date.now() - began > (long ? 900000 : 100000)) throw Error('Simulator stalled')
    if (balls.length >= last + 10) {
      last = balls.length
      trend.push(await pending())
      console.log('Ball', last, 'pending', trend.at(-1))
    }
    await wait(100)
  }
  stop()
  const end = Date.now(),
    depth = await pending()
  await Promise.all(tasks)
  await until(async () => !(await pending()), 90000)
  await until(() => patches.length >= balls.length && summaries.length >= 1, 6000)
  const results = await db.rows(
    db.pool,
    'SELECT kind, outcome, count(*)::int AS n,sum(attempts-1) AS retries FROM jobs GROUP BY kind,outcome'
  )
  console.log('Outcomes', results)
  const gaps = balls
    .slice(1)
    .map((b, i) => Date.parse(b.createdAt) - Date.parse(balls[i].createdAt))
  const delays = patches.map((e) => e.at - Date.parse(balls[e.ballSeq - 1].createdAt))
  console.log(
    'Timings in ms',
    JSON.stringify({
      input: end - began,
      depthAtStop: depth,
      trend,
      drain: Date.now() - end,
      maxGap: Math.max(...gaps),
      firstChat: latency[0],
      laterChats: counts(latency.slice(1)),
      allChats: counts(latency),
      commitToPatch: counts(delays),
    })
  )
  const report = await providerReport()
  console.log('Provider totals', JSON.stringify(report))
  assert.equal(balls.length, patches.length)
  assert.equal(new Set(patches.map((p) => p.ballSeq)).size, balls.length)
  assert(balls.every((b, i) => b.seq === i + 1))
  const stored = await db.rows(db.pool, 'SELECT ball FROM deliveries ORDER BY seq')
  assert.equal(stored.length, balls.length)
  for (const { ball } of stored) {
    const patch = patches.find((p) => p.ballSeq === ball.seq)
    assert.equal(patch.commentaryStatus, 'AI')
    assert.equal(ball.commentaryStatus, 'AI')
    assert.equal(patch.commentary, ball.commentary)
    assert(ball.commentary.trim() && !ball.commentary.includes('\n'))
  }
  const ended = await db.rows(
    db.pool,
    "SELECT card,summary FROM innings WHERE (card->>'ended')::boolean ORDER BY game_no,innings"
  )
  assert(ended.length > 0)
  await until(() => summaries.length === ended.length, 4000)
  for (const { card, summary } of ended) {
    console.log('Highlights', summary)
    assert.equal(summary.status, 'AI')
    assert.equal(summary.lines.length, 3)
    assert.equal(new Set(summary.lines).size, 3)
    assert(summary.lines.every((line) => facts(card).includes(line)))
    assert(summaries.some((s) => JSON.stringify(s.lines) === JSON.stringify(summary.lines)))
  }
  await guest.goto(origin + '/matches/demo/scorecard')
  if (long) await guest.getByRole('button', { name: 'Previous', exact: true }).click()
  await guest.getByRole('button', { name: 'MUM', exact: true }).click()
  await expect(guest.getByText('AI selection')).toBeVisible()
  for (const line of ended[0].summary.lines)
    await expect(guest.getByText(line, { exact: true })).toBeVisible()
  if (long) {
    await guest.getByRole('button', { name: 'DEL', exact: true }).click()
    for (const line of ended[1].summary.lines)
      await expect(guest.getByText(line, { exact: true })).toBeVisible()
  }
  if (errors.length) throw errors[0]
  assert.equal(answers.length, 2)
  assert.deepEqual(approved.toSorted(), samples.toSorted())
  const history = await db.rows(db.pool, 'SELECT body FROM chat ORDER BY id')
  assert.deepEqual(
    history.map((r) => r.body),
    approved
  )
  assert(Math.max(...gaps) <= 3000, 'Ball gap above 3000 ms')
  console.log(
    'PASS: mixed full AI with',
    balls.length,
    'deliveries and',
    ended.length,
    'completed innings'
  )
} finally {
  stop?.()
  workersOff?.()
  ws?.terminate()
  await browser?.close()
  closeHub?.()
  if (server.listening) await new Promise((resolve) => server.close(resolve))
  if (db) await db.pool.end()
  await clean()
}
