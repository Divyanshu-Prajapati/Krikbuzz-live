import { expect, it, vi } from 'vitest'
import { facts, highlights } from '../../src/ai/highlights.js'
import { model } from '../../src/ai/provider.js'
vi.mock('../../src/ai/provider.js', () => ({ model: vi.fn() }))

it('requires exactly three distinct verified summary facts even in a one-wide chase', async () => {
  const card = {
    runs: 1,
    legalBalls: 0,
    extras: 1,
    wickets: 0,
    bat: [{ runs: 0 }],
    bowl: [{ wickets: 0 }],
  }
  const candidates = facts(card)
  expect(candidates).toEqual(['1 run for 0 wickets.', '0 legal deliveries.', '1 extra.'])
  for (const ids of [
    [0, 0, 1],
    [0, 1, 3],
    [1, 2],
    [0, 1, 2, 3],
    [0, 1, '2'],
  ]) {
    model.mockImplementationOnce((_, data, schema) => schema.parse({ ids }))
    await expect(highlights(card)).rejects.toThrow()
  }
  model.mockImplementationOnce((_, data, schema) => schema.parse({ ids: [1, 2, 0] }))
  expect(await highlights(card)).toEqual([candidates[1], candidates[2], candidates[0]])
})
