import { expect, it } from 'vitest'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import request from 'supertest'
import { temporary } from '../fixtures/temporary.js'
import { fixture } from '../fixtures/provider.js'
import { threat } from '../../scripts/chatSamples.js'

it('keeps the first chat after 10 commentary calls, shares cooldown across processes and probes recovery once', async () => {
  const clean = await temporary()
  const match = await fixture(),
    scores = process.env.LLM_BASE_URL
  const standby = await fixture(),
    backup = process.env.LLM_BASE_URL
  const chat = await fixture()
  Object.assign(process.env, {
    MATCH_LLM_BASE_URL: scores,
    MATCH_LLM_API_KEY: 'fixture-match',
    MATCH_LLM_MODEL: 'fixture',
    CHAT_BACKUP_ENABLED: 'true',
    CHAT_BACKUP_API_KEY: 'fixture-backup',
    CHAT_BACKUP_MODEL: 'fixture',
    CHAT_BACKUP_BASE_URL: backup,
    PORT: '0',
    HOST: '127.0.0.1',
  })
  const { pool, tx } = await import('../../src/db/pool.js')
  let child
  try {
    const { migrate } = await import('../../src/db/migrate.js')
    const { seed } = await import('../../src/db/seeds/demo.js')
    await tx(migrate)
    await tx(seed)
    const { app } = await import('../../src/app.js')
    const { step } = await import('../../src/cricket/simulator.js')
    const { work } = await import('../../src/jobs/worker.js')
    const { providerReport } = await import('../../src/ai/provider.js')
    const api = request(app),
      base = '/api/matches/demo'
    async function fan(name) {
      const { body } = await api
        .post('/api/auth/signup')
        .send({ name, email: name + '@example.org', password: 'test-long-password' })
        .expect(200)
      return (text, client = api) =>
        client
          .post(base + '/chat')
          .set('Authorization', 'Bearer ' + body.token)
          .send({ text })
    }
    const a = await fan('Anaya'),
      b = await fan('Bina')
    for (let i = 0; i < 10; i++) {
      await step('demo', { input: { batRuns: 1 } })
      await work()
    }
    expect(match.settings.calls).toBe(10)
    match.settings.mode = 'pause'
    await step('demo', { input: { batRuns: 1 } })
    await work()
    expect(match.settings.calls).toBe(11)
    // One throttled response creates a real, persisted cooldown. Let the
    // next request recover, even when booting the other gateway is slow.
    match.settings.mode = 'ok'
    expect((await providerReport()).matchTasks.cooldownSeconds).toBeGreaterThan(0)
    await a('Good start').expect(201)
    expect(chat.settings.calls).toBe(1)
    expect(standby.settings.calls).toBe(0)
    await b(threat).expect(422)
    expect(standby.settings.calls).toBe(0)
    // Use a genuinely separate Node process with the same provider and PG schema.
    child = fork(new URL('../../src/server.js', import.meta.url), [], {
      silent: true,
      execArgv: [],
    })
    const [line] = await once(child.stdout, 'data', { signal: AbortSignal.timeout(10000) })
    const remote = request('http://127.0.0.1:' + line.toString().match(/listening (\d+)/)[1])
    chat.settings.mode = 'pause'
    await a('Great shot').expect(201)
    await b(threat, remote).expect(422)
    expect(chat.settings.calls).toBe(3)
    expect(standby.settings.calls).toBe(2)
    standby.settings.mode = 'pause'
    const offline = await b('Never publish until approved', remote).expect(503)
    expect(offline.body.code).toBe('MODERATION_OFFLINE')
    await a('Keep draft').expect(503)
    expect(standby.settings.calls).toBe(3)
    const history = async () => (await api.get(base + '/chat')).body.messages.map((m) => m.text)
    expect(await history()).toEqual(['Good start', 'Great shot'])
    expect((await providerReport()).moderation.cooldownSeconds).toBeGreaterThan(0)
    chat.settings.mode = 'slow'
    standby.settings.mode = 'ok'
    await delay(2200)
    const statuses = await Promise.all([a('Nail biter'), b('Great catch', remote)])
    expect(statuses.every((r) => r.status === 201)).toBe(true)
    expect(chat.settings.calls).toBe(4)
    expect(standby.settings.calls).toBe(4)
    expect(await history()).toHaveLength(4)
    // The job has its own jittered retry schedule unrelated to the chat
    // cooldown. Observe completion rather than assuming both timers align.
    await expect
      .poll(
        async () => {
          const {
            rows: [row],
          } = await pool.query('select ball from deliveries where seq=11')
          return row.ball.commentaryStatus
        },
        { interval: 100, timeout: 9000 }
      )
      .toBe('AI')
    expect(match.settings.calls).toBe(12)
    expect((await pool.query('select count(*) n from chat')).rows[0].n).toBe('4')
  } finally {
    if (child && child.exitCode === null) {
      const stopped = once(child, 'exit')
      child.kill('SIGTERM')
      await stopped
    }
    match.close()
    standby.close()
    chat.close()
    await pool.end()
    await clean()
  }
})
