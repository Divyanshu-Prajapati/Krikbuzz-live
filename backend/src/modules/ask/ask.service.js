import { z } from 'zod'
import { snapshot } from '../matches/matches.repository.js'
import { pool, rows } from '../../db/pool.js'
import { intent } from '../../ai/questionIntent.js'
const refusal = 'I can’t determine that from the recorded deliveries.'
function leaders(list, field) {
  const max = Math.max(...list.map((p) => p[field]))
  if (!max) return field === 'runs' ? 'No batter has scored yet.' : 'No wickets have fallen.'
  return (
    list
      .filter((p) => p[field] === max)
      .map((p) => p.name)
      .join(' and ') +
    ' — ' +
    max +
    ' ' +
    field +
    '.'
  )
}
// All answers derive from a single snapshot. The model has no access to SQL or the output string.
export async function ask(id, body) {
  const question = z.string().trim().min(2).max(300).parse(body?.question)
  const snap = await snapshot(id)
  const parsed = await intent(
    question,
    snap.teams.flatMap((t) => t.players),
    snap.teams
  )
  const { kind, innings, player, over } = parsed
  const cards = snap.state.cards
  const c = cards[(innings || cards.length) - 1],
    scope = innings ? [c] : cards
  const both = ['top', 'bowler', 'player'].includes(kind) && !innings
  let answer = null
  if (c && snap.lastSeq)
    switch (kind) {
      case 'top':
        answer = leaders(
          scope.flatMap((t) => t.bat),
          'runs'
        )
        break
      case 'bowler':
        answer = leaders(
          scope.flatMap((t) => t.bowl),
          'wickets'
        )
        break
      case 'player': {
        const p = scope.flatMap((t) => t.bat).find((t) => t.id === player.id)
        if (p)
          answer =
            p.balls || p.runs
              ? p.name + ' scored ' + p.runs + ' off ' + p.balls + ' balls.'
              : p.name + ' has not faced a ball yet.'
        else if (!innings) answer = player.name + ' is yet to bat.'
        break
      }
      case 'wickets':
        answer = c.wickets + ' wickets down.'
        break
      case 'score':
        answer = c.team + ' ' + c.runs + '/' + c.wickets + ' in ' + c.overs + ' overs.'
        break
      case 'target':
        if (c.goal)
          answer = 'Target ' + c.goal + '. ' + c.needed + ' needed from ' + c.remaining + ' balls.'
        break
      case 'rate':
        if (c.legalBalls) answer = 'Run rate ' + c.runRate.toFixed(2) + '.'
        break
      case 'required':
        if (c.goal && !c.ended) answer = 'Required rate ' + c.requiredRate.toFixed(2) + '.'
        break
      case 'last': {
        // A question about the first innings can arrive during the chase.
        const [delivery] = await rows(
          pool,
          'SELECT ball FROM deliveries WHERE match_id=$1 AND game_no=$2 AND innings=$3 AND seq<=$4 ORDER BY seq DESC LIMIT 1',
          [id, snap.gameNo, innings || snap.innings, snap.lastSeq]
        )
        if (delivery) answer = delivery.ball.commentary
        break
      }
      case 'boundaries':
        answer =
          c.bat.reduce((s, p) => s + p.fours, 0) +
          ' fours and ' +
          c.bat.reduce((s, p) => s + p.sixes, 0) +
          ' sixes.'
        break
      case 'over': {
        const num = over ?? (c.ended ? c.over : Math.floor(c.legalBalls / 6))
        const [r] = await rows(
          pool,
          `SELECT sum((ball->>'totalRuns')::int) runs FROM deliveries WHERE match_id=$1 AND game_no=$2 AND innings=$3 AND over_no=$4 AND seq<=$5`,
          [id, snap.gameNo, innings || snap.innings, num, snap.lastSeq]
        )
        if (r.runs != null) {
          const partial = !c.ended && num > Math.floor(c.legalBalls / 6)
          answer = 'Over ' + num + ' — ' + r.runs + (partial ? ' runs so far.' : ' runs.')
        }
      }
    }
  return {
    answer: answer
      ? 'Game ' +
        snap.gameNo +
        (both ? ' · match so far' : ' · innings ' + (innings || snap.innings)) +
        ' — ' +
        answer
      : refusal,
    asOf: snap.lastSeq,
    source: parsed.source || 'guard',
  }
}
