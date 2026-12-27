import { pool } from '../../db/pool.js'
import { reserve, publish, existing, readPage } from './chat.repository.js'
import { messageBody, pageQuery } from './chat.schema.js'
import { moderate } from '../../ai/moderation.js'
import { fail } from '../../utils/errors.js'

export const history = (id, query) => readPage(id, pageQuery.parse(query))

// Coalesce overlapping HTTP retries in one process. The database key
// and publish-time check also deduplicate races between gateways.
const sending = new Map()
export async function chat(id, user, body) {
  const data = messageBody.parse(body)
  if (!data.clientId) return send(id, user, data)
  const key = JSON.stringify([id, user.id, data.clientId])
  const underway = sending.get(key)
  if (underway) {
    if (underway.text !== data.text) fail(409, 'This request ID was already used.', 'ID_REUSED')
    return underway.promise
  }
  const promise = send(id, user, data)
  sending.set(key, { text: data.text, promise })
  try {
    return await promise
  } finally {
    sending.delete(key)
  }
}

async function send(id, user, data) {
  // A lost HTTP acknowledgement can be retried without a second broadcast.
  const previous = await existing(pool, id, user.id, data.clientId, data.text)
  if (previous) return previous
  const retry = await reserve(user.id)
  if (retry) fail(429, String(retry), 'RATE_LIMIT')
  // Do not hold the match lock while waiting on an external provider.
  await moderate(data.text)
  return publish(id, user, data)
}
