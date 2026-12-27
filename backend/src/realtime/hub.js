import { WebSocketServer } from 'ws'
import { pool, rows } from '../db/pool.js'
import { allowed } from '../config/env.js'
import { match } from '../modules/matches/matches.repository.js'
import { cursor } from '../utils/errors.js'
import { bus } from './redisBus.js'
import { join, dispatch } from './replay.js'
export function hub(server) {
  const rooms = new Map(),
    wss = new WebSocketServer({
      server,
      path: '/ws',
      maxPayload: 1024,
      perMessageDeflate: false,
      verifyClient: ({ origin }) => allowed(origin),
    })
  // Only one drain per room. Reading the durable event cursor also repairs Redis outages.
  async function drain(room) {
    if (room.busy) {
      room.again = true
      return
    }
    room.busy = true
    try {
      do {
        room.again = false
        const batch = await rows(
          pool,
          `SELECT o.version,COALESCE(d.ball,o.payload) event FROM outbox o
     LEFT JOIN deliveries d ON d.match_id=o.match_id AND d.seq=(o.payload->>'seq')::bigint
     WHERE o.match_id=$1 AND o.version>$2 ORDER BY o.version LIMIT 100`,
          [room.id, room.version]
        )
        for (const { version, event } of batch) {
          if (+version !== room.version + 1) {
            for (const s of room.sockets) s.close(1013, 'Resync')
            return
          }
          const msg = JSON.stringify(
            event.type === 'ball' ? event : { ...event, version: +version }
          )
          for (const s of room.sockets) dispatch(s, event, msg)
          room.version = +version
        }
        if (batch.length === 100) room.again = true
      } while (room.again)
    } catch {
      console.warn('Room drain will retry')
    } finally {
      room.busy = false
    }
  }
  // Periodic scans run per room, never per fan. Redis and local signals reduce latency.
  const wake = (id) => {
    for (const room of rooms.values()) if (!id || room.id === id) drain(room)
  }
  const closeBus = bus(wake)
  wss.on('connection', async (s, req) => {
    s.alive = true
    s.on('pong', () => {
      s.alive = true
    })
    s.on('error', () => s.terminate())
    try {
      const params = new URL(req.url, 'http://localhost').searchParams,
        id = params.get('matchId')
      s.cursor = cursor(params.get('since') ?? '0')
      const m = await match(pool, id)
      if (s.readyState !== 1) return
      const room = rooms.get(id) ?? { id, version: +m.event_no, sockets: new Set() }
      rooms.set(id, room)
      s.queue = []
      room.sockets.add(s)
      s.on('close', () => {
        room.sockets.delete(s)
        if (!room.sockets.size) rooms.delete(id)
      })
      await join(s, id)
    } catch (e) {
      s.close(e.status ? 1008 : 1011, e.status ? 'Invalid match or cursor' : 'Retry connection')
    }
  })
  const repair = setInterval(() => wake(), 400)
  const ping = setInterval(() => {
    for (const s of wss.clients) {
      if (!s.alive) s.terminate()
      else {
        s.alive = false
        s.ping()
      }
    }
  }, 20000)
  return () => {
    closeBus()
    clearInterval(repair)
    clearInterval(ping)
    for (const s of wss.clients) s.terminate()
    wss.close()
  }
}
