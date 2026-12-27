import { z } from 'zod'
import { buckets, points } from '../../cricket/rules.js'
import { tx } from '../../db/pool.js'
import { fail } from '../../utils/errors.js'
import { match } from '../matches/matches.repository.js'
import { insert, settle } from './predictions.repository.js'
const schema = z.object({
  innings: z.int().min(1).max(2),
  over: z.int().min(1).max(20),
  gameNo: z.int().positive().optional(),
  bucket: z.enum(buckets),
})
export async function predict(id, uid, input) {
  const data = schema.parse(input)
  return tx(async (c) => {
    // Same lock as the writer, so a first wide cannot race an accepted pick.
    const t = (await match(c, id, true)).state.nextPrediction
    if (
      !t ||
      t.innings !== data.innings ||
      t.over !== data.over ||
      (data.gameNo && t.gameNo !== data.gameNo)
    )
      fail(409, 'That over is not open. Check the next target.', 'LOCKED')
    await insert(c, id, uid, t, data.bucket)
    return { ...t, bucket: data.bucket, status: 'accepted' }
  })
}
export const scorePicks = (c, id, b) =>
  settle(
    c,
    id,
    b,
    buckets.map((p) => points(p, b.card.overRuns))
  )
