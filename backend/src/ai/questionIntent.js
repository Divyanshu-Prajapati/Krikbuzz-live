import { model } from './provider.js'
import { scope } from './questionScope.js'
import { z } from 'zod'

const classification = z.strictObject({
  kind: z.enum([
    'top',
    'bowler',
    'required',
    'rate',
    'target',
    'last',
    'over',
    'boundaries',
    'wickets',
    'score',
    'player',
    'unknown',
  ]),
  player: z.string().nullable().optional(),
  innings: z.int().min(1).max(2).nullable().optional(),
  over: z.int().min(1).max(20).nullable().optional(),
})
export async function intent(question, players, teams = []) {
  const known = scope(question, players, teams)
  if (!known) return {}
  // Small models easily conflate a count of wickets with a request for
  // the leading bowler. Give role examples without sending any score data.
  const qualifier = known.player
    ? ' A roster name is present. For runs made by an individual batter return {"kind":"player"}.'
    : /wicket|bowler/i.test(question)
      ? ' For who took most wickets return {"kind":"bowler"}. For a count of fallen wickets return {"kind":"wickets"}.'
      : ''
  try {
    const result = await model(
      'Classify this cricket question. Return JSON {"kind":"top"} for top scorer. Other kinds: bowler (most wickets), required (required rate), rate, target, last (last ball), over, boundaries, wickets, score, player (named batter runs), unknown. Never answer. Omit optional slots unless explicitly requested.' + qualifier,
      { question },
      classification
    )
    // Only a locally verified scope may reach the SQL layer. A refusal or
    // contradictory but schema-valid classification is never silently broadened.
    if (
      result.kind !== known.kind ||
      (result.innings != null && result.innings !== known.innings) ||
      (result.over != null && result.over !== known.over)
    )
      return {}
    if (
      result.player != null &&
      (!known.player ||
        ![known.player.name, ...known.player.name.split(' ')].some(
          (n) => n.toLowerCase() === result.player.trim().toLowerCase()
        ))
    )
      return {}
    return { ...known, source: 'AI' }
  } catch {
    // This is the same complete, allowlisted parse used before the model call.
    return { ...known, source: 'rules' }
  }
}
