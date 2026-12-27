import styles from './matchCentre.module.css'
import { useState, useEffect } from 'react'
import { NavLink, useLocation, Link } from 'react-router-dom'
import { tabs } from '../../routes/tabs'
import { useMatchSocket } from '../../hooks/useMatchSocket'
import { useAuth } from '../../hooks/useAuth'
import Scoreboard from '../../components/scoreboard/scoreboard'
import Scorecard from '../../components/scorecard/scorecard'
import BallFeed from '../../components/ballFeed/ballFeed'
import PredictionPanel from '../../components/predictionPanel/predictionPanel'
import Leaderboard from '../../components/leaderboard/leaderboard'
import FanChat from '../../components/fanChat/fanChat'
import AskMatch from '../../components/askMatch/askMatch'
import EmptyState from '../../components/common/emptyState/emptyState'
const screens = {
  live: BallFeed,
  scorecard: Scorecard,
  predict: PredictionPanel,
  leaderboard: Leaderboard,
  chat: FanChat,
  ask: AskMatch,
}
export default function MatchCentre({ id }) {
  const { user } = useAuth()
  const room = useMatchSocket(id, user),
    { data, error, reload } = room
  const tab = useLocation().pathname.split('/').filter(Boolean).at(-1),
    Screen = screens[tab] || BallFeed
  const [compact, collapse] = useState(false)
  useEffect(() => {
    const onscroll = () => collapse(scrollY > 335)
    window.addEventListener('scroll', onscroll)
    return () => window.removeEventListener('scroll', onscroll)
  }, [])
  if (!data)
    return (
      <EmptyState retry={error ? reload : null} busy={!error}>
        {error ? (
          <>
            {error} · <Link to="/">Return to live demo</Link>
          </>
        ) : (
          'Connecting to the match…'
        )}
      </EmptyState>
    )
  const c = data.state.cards.at(-1)
  return (
    <>
      <h1 className={styles.hidden}>
        {data.teams.map((t) => t.name).join(' vs ')} · T20 simulation
      </h1>
      <div className={styles.hidden} aria-live="polite">
        {room.live && c.team + ' ' + c.runs + ' for ' + c.wickets + ' after ' + c.overs + ' overs'}
      </div>
      <Scoreboard room={room} />
      {room.syncError && (
        <button className={styles.warning} onClick={reload}>
          {room.syncError} Retry
        </button>
      )}
      {compact && (
        <div className={styles.compact}>
          {c.team} {c.runs}/{c.wickets} ({c.overs}) · {room.status} · Simulation
        </div>
      )}
      <nav className={styles.tabs} aria-label="Match">
        {tabs.map(([path, label, Icon]) => (
          <NavLink
            key={path}
            to={path}
            onClick={() => {
              if (scrollY > 335) scrollTo(0, 310)
            }}
          >
            <Icon size={18} />
            <span>{label}</span>
            <b>{path === 'ask' ? 'Ask' : path === 'chat' ? 'Chat' : label}</b>
          </NavLink>
        ))}
      </nav>
      <div className={styles.columns}>
        <div className={styles.stack}>
          <Screen room={room} />
        </div>
        <aside className={styles.stack}>
          {tab !== 'predict' && <PredictionPanel room={room} compact />}
          {tab !== 'leaderboard' ? (
            <Leaderboard room={room} compact />
          ) : (
            <FanChat room={room} compact />
          )}
        </aside>
      </div>
    </>
  )
}
