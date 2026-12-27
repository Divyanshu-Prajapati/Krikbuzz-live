import { temporary } from './temporary.js'
import { fixture } from './provider.js'
import { createServer } from 'node:http'
const clean = await temporary()
const mock = await fixture()
Object.assign(process.env, {
  PORT: '4219',
  CLIENT_ORIGIN: 'http://127.0.0.1:4219',
  BALL_INTERVAL_MS: '1100',
})
const { pool, tx } = await import('../../src/db/pool.js')
const { migrate } = await import('../../src/db/migrate.js')
const { seed } = await import('../../src/db/seeds/demo.js')
await tx(migrate)
await tx(seed)
const { app } = await import('../../src/app.js')
const { hub } = await import('../../src/realtime/hub.js')
const { simulate, step } = await import('../../src/cricket/simulator.js')
const { workers } = await import('../../src/jobs/worker.js')
const server = createServer(app)
const stopHub = hub(server)
for (const batRuns of [0, 1, 2, 4, 0, 0, 6, 1, 4]) await step('demo', { input: { batRuns } })
const stop = simulate(),
  stopJobs = workers()
server.listen(4219, '127.0.0.1')
process.once('SIGTERM', async () => {
  stop()
  stopJobs()
  stopHub()
  server.close()
  mock.close()
  await pool.end()
  await clean()
  process.exit()
})
