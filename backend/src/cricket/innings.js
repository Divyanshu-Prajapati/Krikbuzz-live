import { target } from './rules.js'
export function inningsCard(teams, index, goal = null) {
  const field = teams[1 - index]
  return {
    team: teams[index].id,
    bat: teams[index].players.map((p) => ({ ...p, runs: 0, balls: 0, fours: 0, sixes: 0 })),
    bowl: field.players.slice(6).map((p) => ({ ...p, runs: 0, balls: 0, wickets: 0, maidens: 0 })),
    striker: 0,
    partner: 1,
    bowler: 0,
    over: 1,
    runs: 0,
    extras: 0,
    wickets: 0,
    legalBalls: 0,
    overs: '0.0',
    runRate: 0,
    freeHit: false,
    fall: [],
    strip: [],
    overRuns: 0,
    goal,
    remaining: 120,
    needed: goal,
    requiredRate: goal / 20,
    ended: false,
  }
}
export function start(teams, gameNo = 1, previous = null) {
  const state = { gameNo, previous, innings: 1, cards: [inningsCard(teams, 0)], result: null }
  state.nextPrediction = target(state)
  return state
}
export function prepare(state, teams) {
  const c = state.cards.at(-1)
  if (!c.ended) return state
  if (state.innings === 2) return start(teams, state.gameNo + 1, state.result)
  state.innings = 2
  state.cards.push(inningsCard(teams, 1, c.runs + 1))
  return state
}
