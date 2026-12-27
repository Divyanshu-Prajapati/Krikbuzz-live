import { readFile } from 'node:fs/promises'
import { expect, it } from 'vitest'
import { temporary } from '../fixtures/temporary.js'

it('upgrades an existing conversation without changing its users, IDs or timestamps', async () => {
  const clean = await temporary()
  const { pool, tx } = await import('../../src/db/pool.js')
  const { migrate } = await import('../../src/db/migrate.js')
  const { seed } = await import('../../src/db/seeds/demo.js')
  try {
    const first = await readFile(
      new URL('../../src/db/migrations/001_initial.sql', import.meta.url),
      'utf8'
    )
    await tx(async (c) => {
      await c.query(first)
      await c.query('CREATE TABLE migrations(version text PRIMARY KEY)')
      await c.query("INSERT INTO migrations VALUES ('001_initial.sql')")
      await seed(c)
      await c.query(
        "INSERT INTO users(email,hash,name) VALUES ('reader@example.org','unused','Original fan')"
      )
      await c.query(
        "INSERT INTO chat(match_id,user_id,body) SELECT 'demo',id,'First message' FROM users"
      )
    })
    // Exercise a real login and an unsettled pick in a pre-upgrade schema.
    const { signup, login } = await import('../../src/modules/auth/auth.service.js')
    const { predict } = await import('../../src/modules/predictions/predictions.service.js')
    const { step } = await import('../../src/cricket/simulator.js')
    const identity = {
      name: 'Player',
      email: 'preserved@example.org',
      password: 'local-fixture-password',
    }
    const fan = await signup(identity)
    await step('demo', { input: { batRuns: 4 } })
    await predict('demo', fan.id, { innings: 1, over: 2, bucket: '6-10' })
    const saved = async () => ({
      picks: (await pool.query('SELECT * FROM predictions')).rows,
      deliveries: (await pool.query('SELECT * FROM deliveries')).rows,
    })
    const original = await saved()
    const transcript = async () =>
      (
        await pool.query(
          'SELECT c.id,c.match_id,c.user_id,c.body,c.created_at,u.name FROM chat c JOIN users u ON c.user_id=u.id'
        )
      ).rows
    const before = await transcript()
    expect(before).toHaveLength(1)
    await tx(migrate)
    await tx(migrate)
    await tx(seed)
    expect((await login(identity)).id).toBe(fan.id)
    expect(await saved()).toEqual(original)
    expect(await transcript()).toEqual(before)
    expect((await pool.query('SELECT client_id FROM chat')).rows[0].client_id).toBeNull()
  } finally {
    await pool.end()
    await clean()
  }
})
