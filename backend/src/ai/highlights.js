import { model } from './provider.js'
import { z } from 'zod'

// Generate verified facts directly from the innings scorecard.
// The AI cannot invent runs, wickets or player statistics.
export function facts(c) {
  const top = c.bat.toSorted(
    (a, b) => b.runs - a.runs
  )[0]

  const best = c.bowl.toSorted(
    (a, b) => b.wickets - a.wickets
  )[0]

  return [
    c.runs +
      (c.runs === 1 ? ' run for ' : ' runs for ') +
      c.wickets +
      (c.wickets === 1 ? ' wicket.' : ' wickets.'),

    c.legalBalls +
      (c.legalBalls === 1
        ? ' legal delivery.'
        : ' legal deliveries.'),

    c.extras +
      (c.extras === 1 ? ' extra.' : ' extras.'),

    ...(top.runs
      ? [
          top.name +
            ' scored ' +
            top.runs +
            ' off ' +
            top.balls +
            '.',
        ]
      : []),

    ...(best.wickets
      ? [
          best.name +
            ' took ' +
            best.wickets +
            ' for ' +
            best.runs +
            '.',
        ]
      : []),
  ]
}

// Generate three AI-selected innings highlights.
export async function highlights(c) {
  const lines = facts(c)

  // Give every verified fact an explicit numeric ID.
  const candidates = lines.map((text, id) => ({
    id,
    text,
  }))

  // Accept exactly three unique and valid fact IDs.
  const schema = z.strictObject({
    ids: z
      .array(
        z
          .int()
          .min(0)
          .max(lines.length - 1)
      )
      .length(3)
      .refine((ids) => new Set(ids).size === 3),
  })

  // AI selects and ranks facts without inventing statistics.
  const prompt =
    'Rank the three most interesting innings facts. Return only JSON like {"ids":[2,0,1]}. Use three different integer IDs from the candidates, best first.'

  const select = (instruction) =>
    model(
      instruction,
      { candidates },
      schema,
      'summary'
    )

  let result

  try {
    result = await select(prompt)
  } catch (error) {
    // Retry once when the AI returns invalid output.
    // Preserve genuine network, quota and credential errors.
    if (error.reason !== 'invalid-output') {
      throw error
    }

    result = await select(
      prompt +
        ' Your previous format was invalid. Use only IDs 0 through ' +
        (lines.length - 1) +
        '. No strings, extra keys or explanations.'
    )
  }

  // Return only verified scorecard facts.
  return result.ids.map((id) => lines[id])
}