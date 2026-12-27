import { createServer } from 'node:http'
import { app } from './app.js'
import { pool, tx } from './db/pool.js'
import { env, aiReady } from './config/env.js'
import { seed } from './db/seeds/demo.js'
import { hub } from './realtime/hub.js'
import { simulate } from './cricket/simulator.js'
import { workers } from './jobs/worker.js'
try {
  await tx(seed)
} catch (e) {
  console.error('Database unavailable. Check DATABASE_URL and run npm run db:migrate.', e.code)
  process.exit(1)
}
const server = createServer(app)
const stopHub = hub(server),
  stopWorkers = workers(),
  stopSim = env.SIMULATOR_ENABLED === 'true' ? simulate() : () => {}
server.listen(env.PORT, env.HOST, () =>
  console.log(
    'Krikbuzz listening',
    server.address().port,
    aiReady && env.LLM_CHAT_ONLY === 'true'
      ? 'AI reserved for Fan Chat'
      : aiReady
        ? 'AI configured'
        : 'Rules only · chat paused'
  )
)
function shutdown() {
  stopSim()
  stopWorkers()
  stopHub()
  server.close(() => pool.end())
  setTimeout(() => process.exit(), 6000).unref()
}
process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
