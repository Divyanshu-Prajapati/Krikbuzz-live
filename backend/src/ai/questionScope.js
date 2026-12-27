// A classification is only useful when the WHOLE question fits the available data.
// Anchored grammars keep stray names, past seasons and unsupported qualifiers
// from vanishing when a model guesses a broad intent such as "score".
const phrases = [
  [
    'top',
    /^(?:(?:who (?:is|was|has|had|has scored|scored|leads with)|name|show|tell me|which (?:player|batter|batsman) (?:has|hit|scored|made)) )?(?:the )?(?:top (?:run )?scorer[s]?|(?:highest|leading) (?:run )?scorer[s]?|leading run getter|most runs|highest (?:individual )?score)(?: right now)?$/,
  ],
  [
    'bowler',
    /^(?:(?:who (?:has|has taken|took|had|is|got)|which bowler (?:took|has|has taken)|name|show) )?(?:the )?(?:most wickets|top bowler|best bowler|leading wicket taker)$/,
  ],
  [
    'score',
    /^(?:current |live |team |total )?(?:score|scorecard|runs|run total|score now)$|^score$|^how many runs (?:have been scored|so far|on the board)$/,
  ],
  [
    'wickets',
    /^(?:how many |total )?wickets(?: down| have fallen| lost| fell| so far)?$|^how many (?:players |batters )?(?:are )?out(?: so far)?$/,
  ],
  [
    'boundaries',
    /^(?:how many |total )?(?:boundaries|fours|sixes|fours and sixes)(?: were hit| have been hit| so far)?$/,
  ],
  ['rate', /^(?:current )?(?:run rate|rr|crr)$/],
  ['required', /^(?:required (?:run )?rate|asking rate|rrr)$/],
  [
    'target',
    /^(?:chase )?target(?: to win)?$|^(?:how many )?runs (?:are )?(?:needed|left|required)(?: to win)?$|^(?:how many runs do (?:we|they) |what do (?:we|they) )?need to win$/,
  ],
  [
    'last',
    /^(?:what happened (?:on |in |off )?(?:the )?|describe (?:the )?)?(?:last|latest|previous) (?:ball|delivery)$/,
  ],
  [
    'over',
    /^(?:(?:how many |total )?(?:runs|runs scored|runs were scored|runs came|score|what happened) (?:in |off |from |on |during )?(?:the )?)?(?:(?:last|previous)(?: completed)? over|over #)(?: runs)?$/,
  ],
  [
    'player',
    /^(?:(?:how many |total )?(?:runs|score) (?:for|by|of) @|(?:how many runs|what) (?:has|did) @ (?:score|scored|make|made|get|hit)|@(?: s)? (?:runs|score|runs scored)|runs @|@ scored how many runs)$/,
  ],
]
function normalize(text) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[’']/g, ' ')
    .replace(/[-,]/g, ' ')
    .replace(/[?!.\s]+$/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^(what|who) s /, '$1 is ')
}
function entity(text, items) {
  // Full names win over ambiguous single names (e.g. Dev Malhotra / Karan Dev).
  const words = ' ' + text + ' '
  const choices = items.flatMap((item) =>
    item.aliases.filter((name) => words.includes(' ' + name + ' ')).map((name) => ({ item, name }))
  )
  choices.sort((a, b) => b.name.length - a.name.length)
  if (!choices.length) return null
  const best = choices[0]
  if (choices.some((x) => x.name === best.name && x.item !== best.item)) return { ambiguous: true }
  return { ...best, text: words.replace(' ' + best.name + ' ', ' @ ').trim() }
}
export function scope(question, players, teams = []) {
  if (/[#@]/.test(question)) return
  let q = normalize(question)
    .replace(/^please /, '')
    .replace(/ (?:please|right now|so far)$/, '')
  q = q.replace(/ (?:in |of |for )?(?:the |this |current )?(?:match|game)(?: so far)?$/, '')
  let innings = null,
    over = null
  // Consume at most one selector. A second, conflicting selector remains and fails the grammar.
  q = q.replace(
    /\b(?:(?:in|for|of|during) )?(?:the )?(?:(first|second|1st|2nd) innings?|innings? ([12]))\b/,
    (_, a, b) => {
      innings = b ? Number(b) : ['first', '1st'].includes(a) ? 1 : 2
      return ' '
    }
  )
  q = q.replace(/\b(?:over (\d+)|(\d+)(?:st|nd|rd|th) over)\b/, (_, a, b) => {
    over = Number(a || b)
    return 'over #'
  })
  if (over !== null && (over < 1 || over > 20)) return
  q = q.trim().replace(/\s+/g, ' ')
  const team = entity(
    q,
    teams.map((t, i) => ({
      index: i + 1,
      aliases: [normalize(t.name), normalize(t.id), normalize(t.name).split(' ')[0]],
    }))
  )
  if (team) {
    if (team.ambiguous || (innings && innings !== team.item.index)) return
    innings = team.item.index
    q = team.text
      .replace(/ (?:for|of|by) @$/, '')
      .replace(/^@(?: s)? /, '')
      .replace(/^(what is |show )(?:the )?@(?: s)? /, '$1')
  }
  const named = entity(
    q,
    players.map((p) => ({ p, aliases: [normalize(p.name), ...normalize(p.name).split(' ')] }))
  )
  if (named?.ambiguous) return
  q = (named?.text ?? q)
    .replace(/^(?:what (?:is|was) |show (?:me )?|tell me )(?:the )?/, '')
    .replace(/^the /, '')
  const kind = phrases.find(([, re]) => re.test(q))?.[0]
  if (!kind || !!named !== (kind === 'player') || (over !== null && kind !== 'over')) return
  // Team-bound bowling statistics belong to the opponent's batting innings.
  if (team && kind === 'bowler') return
  return { kind, player: named?.item.p, innings, over }
}
