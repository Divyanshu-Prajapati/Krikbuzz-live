import pg from 'pg'
import { env } from '../config/env.js'
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
  max: 16,
})
pool.on('error', () => console.error('Database connection lost'))
export async function tx(fn, mode = '') {
  const c = await pool.connect()
  try {
    await c.query('BEGIN ' + mode)
    const result = await fn(c)
    await c.query('COMMIT')
    return result
  } catch (e) {
    await c.query('ROLLBACK')
    throw e
  } finally {
    c.release()
  }
}
export async function rows(c, sql, args = []) {
  return (await c.query(sql, args)).rows
}
export async function one(c, ...args) {
  return (await rows(c, ...args))[0]
}
