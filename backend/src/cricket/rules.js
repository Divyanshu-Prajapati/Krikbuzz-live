export const buckets = ['0-5', '6-10', '11+']
export const bucketIndex = (r) => (r <= 5 ? 0 : r <= 10 ? 1 : 2)
export const points = (pick, total) =>
  [10, 3, 0][Math.abs(buckets.indexOf(pick) - bucketIndex(total))]
export const overs = (n) => Math.floor(n / 6) + '.' + (n % 6)
export function outcome(free, random = Math.random) {
  const r = random()
  if (r < 0.035) return { extraType: 'wide' }
  if (r < 0.055) return { extraType: 'no-ball', batRuns: random() < 0.4 ? 1 : 0 }
  if (!free && r < 0.109) return { wicket: true }
  return { batRuns: r < 0.37 ? 0 : r < 0.71 ? 1 : r < 0.81 ? 2 : r < 0.82 ? 3 : r < 0.95 ? 4 : 6 }
}
// An illegal first delivery closes predictions even though the legal counter did not move.
export function target(state) {
  const { gameNo, innings, cards } = state,
    c = cards.at(-1)
  const over = c.over + Number(c.strip.length > 0)
  if (!c.ended && over <= 20) return { gameNo, innings, over }
  if (innings === 1) return { gameNo, innings: 2, over: 1 }
  // Over 20 of a chase, or an early finish. The score still belongs to the old game.
  return { gameNo: gameNo + 1, innings: 1, over: 1 }
}
