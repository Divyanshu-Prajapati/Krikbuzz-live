// Full active-innings cards allow offline readers to reconstruct transitions without duplicating cricket math.
export function advance(data, ball) {
  if (ball.seq <= data.lastSeq) return data
  if (ball.seq !== data.lastSeq + 1) throw Error('Gap')
  const cards = ball.gameNo === data.gameNo ? [...data.state.cards] : []
  cards[ball.innings - 1] = ball.card
  const { gameNo, innings, result, previous, nextPrediction, score } = ball
  return {
    ...data,
    gameNo,
    innings,
    result,
    nextPrediction,
    score,
    state: { cards, gameNo, innings, result, previous, nextPrediction },
    updatedAt: ball.createdAt,
    lastSeq: ball.seq,
    balls: [...data.balls, ball].slice(-100),
  }
}
export function mergeMessages(old, list) {
  // One message can arrive by POST, socket and history. Keep the PostgreSQL
  // int8 as a string and compare losslessly instead of rounding it to Number.
  const merged = new Map(old.map((m) => [String(m.id), m]))
  for (const m of list) merged.set(String(m.id), m)
  if (merged.size === old.length) return old
  return [...merged.values()].sort((a, b) =>
    BigInt(a.id) < BigInt(b.id) ? -1 : BigInt(a.id) > BigInt(b.id) ? 1 : 0
  )
}
export function patch(data, e) {
  if (e.type === 'commentary')
    return {
      ...data,
      balls: data.balls.map((b) =>
        b.seq === e.ballSeq
          ? { ...b, commentary: e.commentary, commentaryStatus: e.commentaryStatus }
          : b
      ),
    }
  if (e.type === 'summary')
    return {
      ...data,
      summaries: [
        e,
        ...data.summaries.filter((v) => v.gameNo !== e.gameNo || v.innings !== e.innings),
      ].slice(0, 4),
    }
  return data
}
