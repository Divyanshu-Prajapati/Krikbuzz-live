import { EventEmitter } from 'node:events'
import { one, tx } from '../db/pool.js'
export const signals = new EventEmitter()
// Ordering is per match. Redis carries a wake-up signal only. A lost signal cannot lose data.
export async function emit(c, id, payload) {
  const { event_no } = await one(
    c,
    'UPDATE matches SET event_no=event_no+1 WHERE id=$1 RETURNING event_no',
    [id]
  )
  await c.query('INSERT INTO outbox(match_id,version,payload) VALUES($1,$2,$3)', [
    id,
    event_no,
    payload,
  ])
}
export async function write(id, fn) {
  const result = await tx(fn)
  if (result !== null) signals.emit('wake', id)
  return result
}
