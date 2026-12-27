import styles from './matchCard.module.css'
import TeamBadge from '../teamBadge/teamBadge'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
export default function MatchCard({ match: m }) {
  return (
    <Link to={'/matches/' + m.id + '/live'} className={styles.card}>
      <small>
        T20 · {m.status} · Simulation · Game {m.gameNo}
      </small>
      {m.teams.map((t, i) => (
        <h2 key={t.id}>
          <TeamBadge id={t.id} />
          {t.name}
          {m.innings === i + 1 && (
            <span>
              {m.score.runs}/{m.score.wickets}
            </span>
          )}
        </h2>
      ))}
      <strong>
        {m.result || 'Open match centre'}
        <ArrowRight size={18} />
      </strong>
    </Link>
  )
}
