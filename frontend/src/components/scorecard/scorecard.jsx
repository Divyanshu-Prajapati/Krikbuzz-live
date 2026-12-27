import styles from './scorecard.module.css'
import { useState } from 'react'
import { TableProperties } from 'lucide-react'
import Panel from '../common/panel/panel'
import { rate } from '../scoreboard/scoreboard'
import InningsHighlights from '../inningsHighlights/inningsHighlights'
import { matchApi } from '../../services/matchApi'
export default function Scorecard({ room: { id, data, live } }) {
  const [selection, pick] = useState(null),
    [past, view] = useState(null),
    [error, report] = useState('')
  const list = past ? past.cards.map((p) => p.card) : data.state.cards
  const idx = selection != null && list[selection] ? selection : list.length - 1,
    c = list[idx]
  const summary = past
    ? (data.summaries.find((s) => s.gameNo === past.game && s.innings === idx + 1)?.summary ??
      past.cards[idx].summary)
    : data.summaries.find((s) => s.gameNo === data.gameNo && s.innings === idx + 1)?.summary
  async function browse(game) {
    report('')
    pick(null)
    if (game === data.gameNo) return view(null)
    try {
      view({ ...(await matchApi(id, '/games/' + game)), game })
    } catch (e) {
      report(e.message)
    }
  }
  return (
    <>
      {data.state.previous && !past && (
        <div className={styles.archive}>
          <span>Last game · {data.state.previous}</span>
          <button disabled={!live} onClick={() => browse(data.gameNo - 1)}>
            View
          </button>
        </div>
      )}
      {past && (
        <div className={styles.archive}>
          <span>Viewing game {past.game}</span>
          <button onClick={() => browse(data.gameNo)}>Back to live</button>
        </div>
      )}
      <Panel
        title="Scorecard"
        icon={TableProperties}
        action={
          <div className={styles.switcher}>
            {list.map((v, i) => (
              <button key={i} onClick={() => pick(i)} aria-pressed={idx === i}>
                {v.team}
              </button>
            ))}
          </div>
        }
        flush
      >
        <div className={styles.scroll} tabIndex="0" role="region" aria-label="Batting scorecard">
          <table>
            <thead>
              <tr>
                {['Batting', 'R', 'B', '4s', '6s', 'SR'].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.bat.map((p, i) => (
                <tr key={p.id}>
                  <th scope="row">
                    {p.name}
                    {!c.ended && i === c.striker ? ' *' : ''}
                    <small>
                      {p.out ||
                        (p.balls || [c.striker, c.partner].includes(i) ? 'Not out' : 'Yet to bat')}
                    </small>
                  </th>
                  <td>{p.runs}</td>
                  <td>{p.balls}</td>
                  <td>{p.fours}</td>
                  <td>{p.sixes}</td>
                  <td>{rate(100 * p.runs, p.balls)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th>Extras</th>
                <td colSpan={5}>{c.extras}</td>
              </tr>
              <tr>
                <th>Total</th>
                <td colSpan={5}>
                  {c.runs}/{c.wickets} ({c.overs} ov)
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Panel>
      {summary && <InningsHighlights summary={summary} />}
      <Panel title="Bowling" flush>
        <div className={styles.scroll} tabIndex="0" role="region" aria-label="Bowling figures">
          <table>
            <thead>
              <tr>
                {['Bowler', 'O', 'M', 'R', 'W', 'Eco'].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {c.bowl.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{p.name}</th>
                  <td>
                    {Math.floor(p.balls / 6)}.{p.balls % 6}
                  </td>
                  <td>{p.maidens}</td>
                  <td>{p.runs}</td>
                  <td>{p.wickets}</td>
                  <td>{rate(6 * p.runs, p.balls)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="Fall of wickets">
        {c.fall.length
          ? c.fall.map((f) => (
              <p key={f.wicket}>
                {f.runs}/{f.wicket} · {f.name} ({f.overs} ov)
              </p>
            ))
          : 'No wickets yet.'}
      </Panel>
      <div className={styles.archive}>
        <button
          disabled={!live || (past?.game ?? data.gameNo) <= 1}
          onClick={() => browse((past?.game ?? data.gameNo) - 1)}
        >
          Previous
        </button>
        Game {past?.game ?? data.gameNo}
        <button disabled={!past || !live} onClick={() => browse(data.gameNo)}>
          Latest
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
    </>
  )
}
