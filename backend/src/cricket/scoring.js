import { outcome, overs, target } from './rules.js'
import { prepare } from './innings.js'
/** Pure transition. The completed innings stays visible until the following delivery. */
export function deliver(previous, teams, input) {
  const state = prepare(structuredClone(previous), teams)
  const c = state.cards.at(-1)
  if (c.overDone) {
    c.over++
    c.bowler = (c.over - 1) % 5
    c.strip = []
    c.overRuns = 0
    c.overDone = false
  }
  const { batRuns = 0, extraType = null, wicket = false } = input ?? outcome(c.freeHit)
  const legal = !extraType,
    extras = Number(!legal),
    totalRuns = batRuns + extras
  if ((wicket && (!legal || c.freeHit || batRuns)) || (extraType === 'wide' && batRuns))
    throw Error('Invalid delivery')
  const batter = c.bat[c.striker],
    partner = c.bat[c.partner],
    bowler = c.bowl[c.bowler]
  const b = {
    gameNo: state.gameNo,
    innings: state.innings,
    over: c.over,
    deliveryInOver: c.strip.length + 1,
    legal,
    batter: batter.name,
    strikerId: batter.id,
    partnerId: partner.id,
    bowler: bowler.name,
    bowlerId: bowler.id,
    batRuns,
    extras,
    extraType,
    totalRuns,
    wicket,
    freeHit: c.freeHit,
    label: c.over - 1 + '.' + ((c.legalBalls % 6) + 1),
  }
  c.strip.push(
    extraType === 'wide'
      ? 'Wd'
      : extraType
        ? 'Nb' + (batRuns ? '+' + batRuns : '')
        : wicket
          ? 'W'
          : String(batRuns)
  )
  c.runs += totalRuns
  c.extras += extras
  c.overRuns += totalRuns
  bowler.runs += totalRuns
  batter.runs += batRuns
  if (extraType !== 'wide') batter.balls++
  if (batRuns === 4) batter.fours++
  if (batRuns === 6) batter.sixes++
  if (legal) {
    c.legalBalls++
    bowler.balls++
    c.freeHit = false
  } else if (extraType === 'no-ball') c.freeHit = true
  c.overs = overs(c.legalBalls)
  c.runRate = c.legalBalls ? (6 * c.runs) / c.legalBalls : 0
  c.remaining = 120 - c.legalBalls
  if (c.goal) {
    c.needed = Math.max(0, c.goal - c.runs)
    c.requiredRate = c.remaining ? (6 * c.needed) / c.remaining : 0
  }
  if (wicket) {
    c.wickets++
    bowler.wickets++
    batter.out = 'b ' + bowler.name
    c.fall.push({ runs: c.runs, wicket: c.wickets, name: batter.name, overs: c.overs })
    if (c.wickets < 10) c.striker = c.wickets + 1
  }
  c.ended = Boolean(c.wickets === 10 || !c.remaining || (c.goal && c.runs >= c.goal))
  c.overDone = legal && c.legalBalls % 6 === 0
  if (c.overDone && !c.overRuns) bowler.maidens++
  // Penalty runs alone never change ends. Odd completed runs and over-end swaps cancel.
  if (!c.ended && Boolean(batRuns % 2) !== c.overDone)
    [c.striker, c.partner] = [c.partner, c.striker]
  if (c.ended && state.innings === 2) {
    const lead = c.runs - state.cards[0].runs
    state.result =
      lead > 0
        ? teams[1].name + ' won by ' + (10 - c.wickets) + ' wicket(s)'
        : lead === 0
          ? 'Match tied'
          : teams[0].name + ' won by ' + -lead + ' run(s)'
  }
  state.nextPrediction = target(state)
  const { runs, wickets, legalBalls, runRate } = c
  const commentary = wicket
    ? bowler.name + ' bowls ' + batter.name + '!'
    : extraType
      ? extraType === 'wide'
        ? 'Wide. One extra.'
        : 'No-ball. ' + totalRuns + ' added, free hit next.'
      : [
          'Dot ball. No run.',
          'A single for ' + batter.name + '.',
          'Two runs for ' + batter.name + '.',
          'Three runs taken.',
          'Four! A boundary for ' + batter.name + '.',
          '',
          'Six! ' + batter.name + ' clears the rope.',
        ][batRuns]
  return {
    state,
    ball: {
      ...b,
      score: { runs, wickets, legalBalls, overs: c.overs, runRate },
      commentary,
      commentaryStatus: 'pending',
      card: c,
      nextPrediction: state.nextPrediction,
      result: state.result,
      previous: state.previous,
    },
  }
}
