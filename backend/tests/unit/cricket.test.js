import { describe, it, expect } from 'vitest'
import { teams } from '../../src/db/seeds/demo.js'
import { start } from '../../src/cricket/innings.js'
import { deliver } from '../../src/cricket/scoring.js'
import { overs, buckets, bucketIndex, points, outcome } from '../../src/cricket/rules.js'
function play(events, state = start(teams)) {
  return events.map((e) => {
    const next = deliver(state, teams, typeof e === 'number' ? { batRuns: e } : e)
    state = next.state
    return next
  })
}
const wide = { extraType: 'wide' },
  nb = { extraType: 'no-ball' },
  wk = { wicket: true }
describe('legal deliveries and scorebook', () => {
  it('scores the eight-delivery fixture', () => {
    const series = play([wide, 0, 4, nb, 2, 1, wk, 0])
    const { ball, state } = series.at(-1)
    expect(ball.score).toEqual({ runs: 9, wickets: 1, legalBalls: 6, overs: '1.0', runRate: 9 })
    expect(ball.card.extras).toBe(2)
    expect(ball.card.bat[0].runs).toBe(7)
    expect(ball.card.bowl[0].wickets).toBe(1)
    expect(ball.card.striker).toBe(0)
    expect(state.nextPrediction.over).toBe(2)
    expect(series[0].state.nextPrediction.over).toBe(2)
    expect(series[3].ball.score.overs).toBe('0.2')
    expect(series[4].ball.freeHit).toBe(true)
    expect(series[5].ball.freeHit).toBe(false)
    expect(overs(17)).toBe('2.5')
    expect(overs(18)).toBe('3.0')
  })
  it('carries a free hit through a wide and rejects illegal dismissals', () => {
    const { state } = play([nb, wide]).at(-1)
    expect(() => deliver(state, teams, wk)).toThrow()
    expect(deliver(state, teams, { batRuns: 0 }).ball.freeHit).toBe(true)
    expect(outcome(true, () => 0.08).wicket).toBeFalsy()
  })
  it('rotates five bowlers, rolls to a chase and then the next game', () => {
    const turns = play([...Array(120).fill(0), wide, 1])
    expect(turns[114].state.nextPrediction).toEqual({ gameNo: 1, innings: 2, over: 1 })
    expect(turns[119].ball.card.bowl.every((b) => b.balls === 24 && b.maidens === 4)).toBe(true)
    expect(turns[120].state.result).toContain('Delhi')
    expect(turns[121].ball.gameNo).toBe(2)
    expect(turns[121].ball.score.runs).toBe(1)
  })
  it('handles tie and all out', () => {
    expect(play(Array(240).fill(0)).at(-1).state.result).toBe('Match tied')
    expect(play([4, ...Array(20).fill(wk)]).at(-1).state.result).toContain('4 run')
  })
  it('every boundary and bucket pair', () => {
    expect([0, 5, 6, 10, 11].map(bucketIndex)).toEqual([0, 0, 1, 1, 2])
    expect(buckets.map((p) => [3, 9, 14].map((n) => points(p, n)))).toEqual([
      [10, 3, 0],
      [3, 10, 3],
      [0, 3, 10],
    ])
  })
})
