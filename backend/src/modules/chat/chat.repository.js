import { one, rows, tx, pool } from '../../db/pool.js'
import { write, emit } from '../../realtime/outbox.js'
import { fail } from '../../utils/errors.js'

// A user row lock serializes the rolling limit across tabs, rooms and API replicas.
export function reserve(uid) {
  return tx(async (c) => {
    await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [uid])
    await c.query(
      "DELETE FROM attempts WHERE user_id=$1 AND sent_at<=clock_timestamp()-interval '10 seconds'",
      [uid]
    )
    const { n, retry } = await one(
      c,
      "SELECT count(*)::int n,ceil(extract(epoch FROM min(sent_at)+interval '10 seconds'-clock_timestamp()))::int retry FROM attempts WHERE user_id=$1",
      [uid]
    )
    if (n >= 5) return Math.max(1, retry)
    await c.query('INSERT INTO attempts(user_id) VALUES($1)', [uid])
    return 0
  })
}

const publicMessage = `SELECT c.id,u.name,c.user_id "userId",c.body AS text,c.created_at "createdAt"
 FROM chat c JOIN users u ON c.user_id=u.id WHERE c.match_id=$1`

export async function readPage(id, { before, after }) {
  const forward = after !== undefined
  // Fetch one extra row to distinguish a full last page from a truncated page.
  const bounds = forward
    ? ' AND c.id>$2 ORDER BY c.id ASC'
    : ' AND ($2::bigint IS NULL OR c.id<$2) ORDER BY c.id DESC'
  const results = await rows(pool, publicMessage + bounds + ' LIMIT 61', [
    id,
    after ?? before ?? null,
  ])
  const page = results.slice(0, 60)
  return { messages: forward ? page : page.reverse(), hasMore: results.length > 60 }
}

export async function existing(c, id, userId, clientId, text) {
  if (!clientId) return
  const stored = await one(c, publicMessage + ' AND c.user_id=$2 AND c.client_id=$3', [
    id,
    userId,
    clientId,
  ])
  if (stored && stored.text !== text) fail(409, 'This request ID was already used.', 'ID_REUSED')
  return stored
}

export function publish(id, user, { text, clientId }) {
  return write(id, async (c) => {
    // Allocate message IDs only after taking the room lock. A concurrent insert
    // cannot commit ID 52 before ID 51, which would make a cursor skip 51.
    await c.query('SELECT id FROM matches WHERE id=$1 FOR NO KEY UPDATE', [id])
    const duplicate = await existing(c, id, user.id, clientId, text)
    if (duplicate) return duplicate
    const row = await one(
      c,
      `INSERT INTO chat(match_id,user_id,body,client_id)
   VALUES($1,$2,$3,$4) RETURNING id,created_at AS "createdAt"`,
      [id, user.id, text, clientId]
    )
    const message = { ...row, text, userId: user.id, name: user.name }
    // Outbox and message commit together. Gateways only wake up after COMMIT.
    await emit(c, id, { type: 'chat', matchId: id, message })
    return message
  })
}
