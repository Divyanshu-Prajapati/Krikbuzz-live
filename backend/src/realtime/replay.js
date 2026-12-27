import { setTimeout as pause } from 'node:timers/promises'
import { pool } from '../db/pool.js'
import { history, match } from '../modules/matches/matches.repository.js'
const limit = 2 ** 20
function send(s, msg) {
  if (s.readyState !== 1) return
  if (s.bufferedAmount > limit * 2) {
    s.close(1013, 'Catch up on reconnect')
    return
  }
  s.send(msg)
}
export function dispatch(s, event, encoded) {
  if (s.queue) {
    if (s.queue.length > 2048) return s.close(1013, 'Reconnect')
    s.queue.push([event, encoded])
    return
  }
  if (event.type === 'ball') {
    if (event.seq <= s.cursor) return
    if (event.seq !== s.cursor + 1) return s.close(1013, 'Resync')
    s.cursor = event.seq
  }
  send(s, encoded)
}
async function replayTo(s, id, head) {
  while (s.cursor < head && s.readyState === 1) {
    const batch = await history(pool, id, s.cursor, head, 96)
    if (!batch.length) throw Error('Missing history')
    for (const b of batch) {
      while (s.bufferedAmount > limit && s.readyState === 1) await pause(20)
      if (s.readyState !== 1) return
      if (b.seq !== s.cursor + 1) throw Error('Sequence gap')
      send(s, JSON.stringify(b))
      s.cursor = b.seq
    }
  }
}
export async function join(s, id) {
  const m = await match(pool, id)
  if (s.cursor > +m.seq) {
    send(s, JSON.stringify({ type: 'resync', lastSeq: +m.seq }))
    return s.close(1008, 'Cursor ahead')
  }
  await replayTo(s, id, +m.seq)
  // New events can append while a gap is being repaired. No await between empty queue and live mode.
  while (s.queue.length && s.readyState === 1) {
    const [e, p] = s.queue.shift()
    if (e.type === 'ball') {
      if (e.seq <= s.cursor) continue
      await replayTo(s, id, e.seq - 1)
      s.cursor = e.seq
    }
    send(s, p)
  }
  s.queue = null
  send(s, JSON.stringify({ type: 'ready', lastSeq: s.cursor }))
}
