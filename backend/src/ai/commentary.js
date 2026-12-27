import { aiEnv } from '../config/ai.js'
import { z } from 'zod'
import { model } from './provider.js'
// A tiny event-specific grammar keeps all unsupplied facts out of the generated sentence.
export async function commentary(b) {
  const { batter, bowler, wicket, batRuns, extraType, totalRuns } = b
  const subject = wicket
    ? [bowler + ' strikes!', 'Wicket!', 'A breakthrough!']
    : extraType
      ? ['An extra.', extraType === 'wide' ? 'Wide!' : 'No-ball!']
      : [
          'From ' + bowler + ',',
          'For ' + batter + ',',
          'This time,',
          'Against ' + bowler + ',',
          'For ' + batter + ' off ' + bowler + ',',
        ]
  const action = wicket
    ? [batter + ' is out.', batter + ' has to go.']
    : extraType
      ? [
          totalRuns + (totalRuns === 1 ? ' run added.' : ' runs added.'),
          totalRuns + ' for the batting side.',
        ]
      : [
          ['no run.', 'a dot ball.'],
          ['one run.', 'a single.'],
          ['two runs.', 'a pair of runs.'],
          ['three runs.', 'three added.'],
          ['four runs!', 'a boundary for four!'],
          [],
          ['a six!', 'six runs!'],
        ][batRuns]
  // Let the model compose one line by choosing two grounded fragments. It cannot
  // accidentally merge several descriptions, invent a number or name a dismissal.
  if (aiEnv.MATCH_LLM_COMPACT === 'true') {
    // A stable style guide keeps the local model's prefix cache hot. Only
    // the delivery changes. Both fragments come from its legal vocabulary.
    const { i } = await model(
      'Choose the best cricket caption style for this event. JSON {"i":0}. 0 bowler, 1 batter, 2 brief, 3 emphatic. Prefer varied appropriate styles.',
      { event: [bowler, batter, wicket ? 'wicket' : extraType || 'bat', totalRuns] },
      z.strictObject({ i: z.int().min(0).max(3) }),
      true
    )
    return subject[i % subject.length] + ' ' + action[Math.floor(i / 2)]
  }
  const selection = await model(
    'Compose one cricket line from this delivery. Choose one opening and one ending by zero-based index. Return only two integers in JSON, for example {"opening":0,"ending":1}.',
    { batter, bowler, wicket, batRuns, extraType, totalRuns, openings: subject, endings: action },
    z.strictObject({
      opening: z
        .int()
        .min(0)
        .max(subject.length - 1),
      ending: z
        .int()
        .min(0)
        .max(action.length - 1),
    }),
    true
  )
  return subject[selection.opening] + ' ' + action[selection.ending]
}
