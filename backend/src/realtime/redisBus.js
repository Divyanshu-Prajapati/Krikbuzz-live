import { createClient } from 'redis'
import { env } from '../config/env.js'
import { signals } from './outbox.js'
export function bus(wake) {
  signals.on('wake', wake)
  if (!env.REDIS_URL) return () => signals.off('wake', wake)
  const pub = createClient({ url: env.REDIS_URL, disableOfflineQueue: true }),
    sub = pub.duplicate()
  for (const client of [pub, sub])
    client.on('error', () => console.warn('Redis unavailable, using database catch-up'))
  sub.on('ready', () => wake())
  pub.connect().catch(() => {})
  sub
    .connect()
    .then(() => sub.pSubscribe('krikbuzz:*', (_, channel) => wake(channel.slice(9))))
    .catch(() => {})
  const publish = (id) => {
    if (pub.isReady) pub.publish('krikbuzz:' + id, 'wake').catch(() => {})
  }
  signals.on('wake', publish)
  return () => {
    signals.off('wake', wake)
    signals.off('wake', publish)
    for (const c of [pub, sub]) if (c.isOpen) c.destroy()
  }
}
