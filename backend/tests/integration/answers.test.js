import { expect, it } from 'vitest'
import { temporary } from '../fixtures/temporary.js'
import { fixture } from '../fixtures/provider.js'
import request from 'supertest'
it('grounds named answers, handles missing scopes and freezes the cutoff during slow inference', async () => {
  const clean = await temporary()
  const server = await fixture()
  const { pool, tx } = await import('../../src/db/pool.js')
  try {
    const { migrate } = await import('../../src/db/migrate.js')
    const { seed } = await import('../../src/db/seeds/demo.js')
    const { app } = await import('../../src/app.js')
    const { step } = await import('../../src/cricket/simulator.js')
    await tx(migrate)
    await tx(seed)
    const ask = async (question) =>
      (await request(app).post('/api/matches/demo/ask').send({ question }).expect(200)).body
    const tick = (input) => step('demo', { input })
    await tick({ batRuns: 4 })
    server.settings.mode = 'slow'
    const outstanding = ask('Who is the top scorer?')
    await expect.poll(() => server.settings.calls).toBe(1)
    await tick({ batRuns: 6 })
    expect(await outstanding).toMatchObject({
      source: 'AI',
      asOf: 1,
      answer: expect.stringContaining('Arjun Rao — 4 runs.'),
    })
    server.settings.mode = 'ok'
    expect((await ask('How many runs did Arjun Rao score?')).answer).toContain('10 off 2')
    expect((await ask('What is the score in the first innings?')).answer).toContain('10/0')
    expect((await ask('What is the score in the second innings?')).answer).toContain('can’t')
    expect((await ask('Runs in over 1?')).answer).toContain('10 runs so far')
    expect((await ask('How many runs in the last over?')).answer).toContain('can’t')
    let last
    for (let i = 0; i < 10; i++) last = await tick({ wicket: true })
    await tick({ extraType: 'wide' })
    expect((await ask('What happened on the last ball in the first innings?')).answer).toContain(
      last.commentary
    )
    expect((await ask('Run rate?')).answer).toContain('can’t')
    expect((await ask('Target?')).answer).toContain('Target 11.')
  } finally {
    server.close()
    await pool.end()
    await clean()
  }
})
