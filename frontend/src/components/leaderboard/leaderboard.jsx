import styles from './leaderboard.module.css'
import { Trophy, ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import Panel from '../common/panel/panel'
import EmptyState from '../common/emptyState/emptyState'
export default function Leaderboard({ room: { ranks, user, id, picks }, compact }) {
  const me = ranks.find((r) => r.userId === user?.id),
    latest = picks.find((p) => p.points != null)
  return (
    <Panel
      icon={Trophy}
      title="Leaderboard"
      action={
        compact ? (
          <Link to={'/matches/' + id + '/leaderboard'}>
            View all <ArrowRight size={14} />
          </Link>
        ) : (
          <small>All demo games</small>
        )
      }
      flush
    >
      {me && (
        <div className={styles.me}>
          Your rank #{me.rank} · {me.points} pts {latest && ' (+' + latest.points + ' last pick)'}
        </div>
      )}
      {!ranks.length ? (
        <EmptyState>No rankings yet. Make a prediction to join the leaderboard.</EmptyState>
      ) : (
        <ol className={styles.list}>
          {(compact ? ranks.slice(0, 5) : ranks).map((p) => (
            <li key={p.userId}>
              <span>{p.rank}</span>
              <div>
                <strong>{p.name}</strong>
                {!compact && (
                  <small>
                    {p.correct} exact · {p.settled} played
                  </small>
                )}
              </div>
              <b>{p.points} pts</b>
            </li>
          ))}
        </ol>
      )}
      {!compact && (
        <p className={styles.note}>
          Across all games · 10 for exact, 3 for adjacent. More exact picks break ties.
        </p>
      )}
    </Panel>
  )
}
