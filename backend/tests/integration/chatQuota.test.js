import { expect, it } from 'vitest'
import request from 'supertest'
import { setTimeout as pause } from 'node:timers/promises'
import { temporary } from '../fixtures/temporary.js'
import { fixture } from '../fixtures/provider.js'

it('keeps live scoring without consuming chat quota, shares cooldowns and resumes moderation', async () => {
  const clean = await temporary()
  const upstream = await fixture()
  process.env.LLM_CHAT_ONLY = 'true'
  const { pool, tx } = await import('../../src/db/pool.js')
  try {
    const { migrate } = await import('../../src/db/migrate.js')
    const { seed } = await import('../../src/db/seeds/demo.js')
    await tx(migrate)
    await tx(seed)
    const { app } = await import('../../src/app.js')
    const { step } = await import('../../src/cricket/simulator.js')
    const { work } = await import('../../src/jobs/worker.js')
    const api = request(app),
      path = '/api/matches/demo'
    const fans = await Promise.all(
      ['Mina', 'Ravi'].map(async (name) => {
        const { body } = await api
          .post('/api/auth/signup')
          .send({ name, email: name + '@example.test', password: 'long-test-password' })
          .expect(200)
        return (text) =>
          api
            .post(path + '/chat')
            .set('Authorization', 'Bearer ' + body.token)
            .send({ text })
      })
    )
    for (let i = 0; i < 3; i++) {
      await step('demo', { input: { batRuns: 1 } })
      expect(await work()).toBe(true)
    }
    const state = (await api.get(path).expect(200)).body
    expect(state.aiChatOnly).toBe(true)
    expect(state.lastSeq).toBe(3)
    expect(state.balls.map((b) => b.commentaryStatus)).toEqual(['fallback', 'fallback', 'fallback'])
    expect(
      (await api.post(path + '/ask').send({ question: 'Who is the top scorer?' })).body.source
    ).toBe('rules')
    expect(upstream.settings.calls).toBe(0)

    upstream.settings.mode = 'pause'
    const rejected = await fans[0]('Message during cooldown').expect(503)
    expect(rejected.headers['retry-after']).toBe('2')
    expect(rejected.body.retryAfter).toBe(2)
    expect(rejected.body.code).toBe('MODERATION_OFFLINE')
    upstream.settings.mode = 'ok'
    await fans[1]('Other fan while paused').expect(503)
    expect(upstream.settings.calls).toBe(1)
    expect((await api.get(path + '/chat')).body.messages).toHaveLength(0)
    await pause(2050)
    await fans[1]('terrible person').expect(422)
    await fans[0]('Great catch!').expect(201)
    await fans[1]('Nice!').expect(201)
    expect(upstream.settings.calls).toBe(4)
    expect((await api.get(path + '/chat')).body.messages.map((m) => m.text)).toEqual([
      'Great catch!',
      'Nice!',
    ])
  } finally {
    upstream.close()
    await pool.end()
    await clean()
  }
})
