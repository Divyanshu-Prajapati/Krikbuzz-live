import { expect, it } from 'vitest'
import { temporary } from '../fixtures/temporary.js'
import request from 'supertest'

it('prepares only a game reference, accepts the opening pick, recovers on upgrade and locks on a wide', async () => {
  const clean = await temporary()
  const { pool, tx } = await import('../../src/db/pool.js')
  try {
    const { migrate } = await import('../../src/db/migrate.js')
    const { seed } = await import('../../src/db/seeds/demo.js')
    await tx(migrate)
    await tx(seed)
    const { app } = await import('../../src/app.js')
    const { step } = await import('../../src/cricket/simulator.js')
    const api = request(app),
      path = '/api/matches/demo'
    const post = async (name) => {
      const { body } = await api
        .post('/api/auth/signup')
        .send({ email: name + '@test.example', name, password: 'only-used-here' })
        .expect(200)
      return (extra = {}) =>
        api
          .post(path + '/predictions')
          .set('Authorization', 'Bearer ' + body.token)
          .send({ innings: 1, over: 1, bucket: '0-5', ...extra })
    }
    const fan = await post('Alex'),
      second = await post('Maya')
    const tick = (input) => step('demo', { input })
    const target = { gameNo: 2, innings: 1, over: 1 }
    for (let i = 0; i < 10; i++) await tick({ wicket: true })
    const last = await tick({ batRuns: 1 })
    expect(last.gameNo).toBe(1)
    expect(last.nextPrediction).toEqual(target)
    await api.get(path + '/games/2').expect(404)
    // Restore the old release's database shape at the exact transition.
    await pool.query(`DELETE FROM migrations WHERE version='003_opening_target.sql';
 DELETE FROM games WHERE game_no=2;
 UPDATE matches SET state=jsonb_set(state,'{nextPrediction}','null');
 UPDATE deliveries SET ball=jsonb_set(ball,'{nextPrediction}','null') WHERE seq=11`)
    await tx(migrate)
    await tx(migrate)
    await tx(seed)
    expect((await api.get(path)).body.nextPrediction).toEqual(target)
    expect((await api.get(path + '/balls?since=10')).body.balls[0].nextPrediction).toEqual(target)
    await fan({ gameNo: 1 }).expect(409)
    expect((await fan().expect(201)).body.gameNo).toBe(2)
    await fan(target).expect(409)
    await tx(seed)
    const [race, opening] = await Promise.all([second(target), tick({ extraType: 'wide' })])
    expect([201, 409]).toContain(race.status)
    expect(opening).toMatchObject({
      seq: 12,
      gameNo: 2,
      over: 1,
      legal: false,
      nextPrediction: { gameNo: 2, over: 2 },
    })
    await second(target).expect(409)
    for (let i = 0; i < 6; i++) await tick({ batRuns: 0 })
    expect((await api.get(path + '/leaderboard')).body.leaderboard[0]).toMatchObject({
      settled: 1,
      points: 10,
    })
    expect(
      (await pool.query("select count(*) n from outbox where payload->>'type'='gameStart'")).rows[0]
        .n
    ).toBe('1')
    // In a full-length chase the following game's first over opens during over 20.
    for (let i = 0; i < 114; i++) await tick({ batRuns: 0 })
    for (let i = 0; i < 115; i++) await tick({ batRuns: 0 })
    expect((await api.get(path)).body.nextPrediction).toEqual({ ...target, gameNo: 3 })
    await fan({ gameNo: 3 }).expect(201)
    for (let i = 0; i < 5; i++) await tick({ batRuns: 0 })
    expect((await api.get(path)).body.gameNo).toBe(2)
    const start = await tick({ extraType: 'no-ball' })
    expect(start.gameNo).toBe(3)
    await second({ gameNo: 3 }).expect(409)
  } finally {
    await pool.end()
    await clean()
  }
})
