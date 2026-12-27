import dotenv from 'dotenv'
import pg from 'pg'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
// Never truncate an existing database. Each run owns only its new randomly named schema.
export async function temporary() {
  dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true })
  const { TEST_DATABASE_URL: test, DATABASE_URL: dev } = process.env
  if (!test) throw Error('Set TEST_DATABASE_URL to a separate PostgreSQL database ending in _test')
  const url = new URL(test)
  if (
    !/^[/]\w+_test$/.test(url.pathname) ||
    (dev && new URL(dev).pathname === url.pathname) ||
    url.searchParams.has('options')
  )
    throw Error('Use a separate *_test database without options')
  const schema = 'test_' + randomBytes(8).toString('hex')
  const c = new pg.Client({ connectionString: test })
  await c.connect()
  await c.query('CREATE SCHEMA ' + schema)
  url.searchParams.set('options', '-c search_path=' + schema)
  Object.assign(process.env, {
    DATABASE_URL: url.href,
    JWT_SECRET: randomBytes(48).toString('hex'),
    NODE_ENV: 'test',
    REDIS_URL: '',
    VAPID_PRIVATE_KEY: '',
    SIMULATOR_ENABLED: 'false',
    LLM_TIMEOUT_MS: '1200',
    LLM_CONCURRENCY: '3',
    LLM_CHAT_SLOTS: '3',
    LLM_GROUP: '',
    MATCH_LLM_GROUP: '',
    MATCH_LLM_COMPACT: 'false',
    CHAT_BACKUP_ENABLED: 'false',
    CHAT_BACKUP_API_KEY: '',
    CHAT_BACKUP_BASE_URL: '',
    CHAT_BACKUP_MODEL: '',
    CHAT_BACKUP_GROUP: '',
    MATCH_LLM_BASE_URL: '',
    MATCH_LLM_API_KEY: '',
    MATCH_LLM_MODEL: '',
    LLM_MODEL: 'fixture',
    LLM_CHAT_ONLY: 'false',
    LLM_API_KEY: 'local-fixture-only',
    LLM_BASE_URL: 'http://127.0.0.1:1',
  })
  return async () => {
    await c.query('DROP SCHEMA ' + schema + ' CASCADE')
    await c.end()
  }
}
