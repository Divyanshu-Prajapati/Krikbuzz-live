import { it, expect } from 'vitest'
import { advance, patch, mergeMessages } from './matchReducer'
it('rejects gaps and duplicates and patches only the correct row', () => {
  const before = { gameNo: 1, state: { cards: [] }, lastSeq: 40, balls: [{ seq: 40 }] }
  const after = advance(before, { gameNo: 1, innings: 1, seq: 41, card: { runs: 6 } })
  expect(advance(after, { seq: 41 })).toBe(after)
  expect(() => advance(after, { seq: 43 })).toThrow()
  const patched = patch(after, { type: 'commentary', ballSeq: 40, commentary: 'Correct' })
  expect(patched.lastSeq).toBe(41)
  expect(patched.balls[0].commentary).toBe('Correct')
  expect(patched.balls[1].commentary).toBeUndefined()
  expect(mergeMessages([{ id: '9' }], [{ id: '9' }, { id: '10' }])).toHaveLength(2)
})
it('keeps more than a page, ignores duplicates and orders 64-bit chat IDs exactly', () => {
  const page = Array.from({ length: 80 }, (_, i) => ({ id: String(9007199254740992n + BigInt(i)) }))
  expect(mergeMessages(page.slice(40), [...page.slice(0, 40).reverse(), page[50]])).toEqual(page)
})
