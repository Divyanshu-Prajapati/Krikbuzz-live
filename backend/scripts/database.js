import { pool, tx } from '../src/db/pool.js'
import { migrate } from '../src/db/migrate.js'
import { seed } from '../src/db/seeds/demo.js'
import { env } from '../src/config/env.js'
import { provision } from '../src/modules/auth/auth.service.js'
const cmd = process.argv[2]
try {
  if (cmd === 'admin') await provision(env.ADMIN_EMAIL, env.ADMIN_PASSWORD)
  else await tx(cmd === 'migrate' ? migrate : seed)
  console.log(cmd + ' complete')
} catch (e) {
  console.error(
    e.status ? e.message : 'Database operation failed. Check configuration and migrations.',
    e.code ?? ''
  )
  process.exitCode = 1
} finally {
  await pool.end()
}
