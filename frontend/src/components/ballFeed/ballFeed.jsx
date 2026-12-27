import styles from './ballFeed.module.css'
import { useState, useEffect } from 'react'
import { ArrowUp, ChevronDown, Radio } from 'lucide-react'
import Panel from '../common/panel/panel'
import BallRow from '../ballRow/ballRow'
import EmptyState from '../common/emptyState/emptyState'
import { matchApi } from '../../services/matchApi'
export default function BallFeed({ room: { id, data } }) {
  const [filter, choose] = useState('All'),
    [frozen, freeze] = useState(null),
    [older, store] = useState([]),
    [loading, busy] = useState(false),
    [error, report] = useState('')
  useEffect(() => {
    const onscroll = () => {
      if (scrollY < 220) {
        freeze(null)
        store([])
      } else if (scrollY > 375) freeze((prev) => prev || data.balls)
    }
    window.addEventListener('scroll', onscroll)
    return () => window.removeEventListener('scroll', onscroll)
  }, [data.balls])
  // Freeze order while reading, but still apply a delayed AI line to its row.
  const updated = new Map(data.balls.map((ball) => [ball.seq, ball]))
  const source = frozen?.map((b) => updated.get(b.seq) ?? b) || data.balls,
    all = [...older, ...source]
  const balls = all
    .toReversed()
    .filter((b) => filter === 'All' || (filter === 'Wickets' ? b.wicket : b.batRuns >= 4))
  const diff = data.lastSeq - (source.at(-1)?.seq ?? 0)
  async function more() {
    busy(true)
    report('')
    freeze(source)
    try {
      const res = await matchApi(id, '/history?before=' + all[0].seq)
      store((prev) => [...res.balls, ...prev].slice(-400))
    } catch (e) {
      report(e.message)
    } finally {
      busy(false)
    }
  }
  return (
    <Panel
      title="Ball by ball"
      icon={Radio}
      flush
      action={
        <div className={styles.filter}>
          {['All', 'Boundaries', 'Wickets'].map((t) => (
            <button key={t} aria-pressed={t === filter} onClick={() => choose(t)}>
              {t}
            </button>
          ))}
        </div>
      }
    >
      {diff > 0 && (
        <button
          className={styles.new}
          onClick={() => {
            freeze(null)
            store([])
            scrollTo(0, 0)
          }}
        >
          <ArrowUp size={15} />
          {diff} new {diff === 1 ? 'ball' : 'balls'}
        </button>
      )}
      {!balls.length && (
        <EmptyState>
          {filter === 'All'
            ? 'Waiting for the first ball…'
            : 'No ' + filter.toLowerCase() + ' in these deliveries.'}
        </EmptyState>
      )}
      {balls.map((b, i) => {
        const prev = balls[i - 1]
        const change = prev && (prev.innings !== b.innings || prev.gameNo !== b.gameNo)
        return (
          <div key={b.seq} className={styles.group}>
            {change && (
              <div className={styles.break}>
                Game {b.gameNo} · Innings {b.innings}
              </div>
            )}
            {(b.card.overDone || b.card.ended) && (
              <div className={styles.break}>
                <strong>{b.card.ended ? 'Innings complete' : 'End of over ' + b.over}</strong>
                {b.card.overRuns} runs{' '}
                <span>
                  {b.card.team} {b.score.runs}/{b.score.wickets}
                </span>
              </div>
            )}
            <BallRow ball={b} />
          </div>
        )
      })}
      {error && <p role="alert">{error}</p>}
      {all[0]?.seq > 1 && older.length < 400 && (
        <button className={styles.more} disabled={loading} onClick={more}>
          {loading ? 'Loading…' : 'Earlier deliveries'}
          <ChevronDown size={16} />
        </button>
      )}
      <small className={styles.note}>
        Simulated T20 ·{' '}
        {data.aiChatOnly
          ? 'Live scoring commentary · AI reserved for Fan Chat'
          : data.matchReady
            ? 'AI lines marked as verified by event rules'
            : 'Live scoring commentary · AI offline'}
      </small>
    </Panel>
  )
}
