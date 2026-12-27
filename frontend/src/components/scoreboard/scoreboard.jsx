import styles from './scoreboard.module.css'
import { Link } from 'react-router-dom'
import { Trophy, ChevronRight } from 'lucide-react'
import TeamBadge from '../teamBadge/teamBadge'
import ConnectionStatus from '../connectionStatus/connectionStatus'
import OverStrip from '../overStrip/overStrip'
export default function Scoreboard({ room }) {
  const {
    data: { teams, state },
  } = room
  const c = state.cards.at(-1),
    bowler = c.bowl[c.bowler]
  return (
    <section className={styles.board} aria-label="Live scoreboard" data-seq={room.data.lastSeq}>
      <div className={styles.meta}>
        <ConnectionStatus room={room} />
        <span>T20</span>
        <span>Game {state.gameNo}</span>
        <span>{state.innings === 1 ? '1st' : '2nd'} innings</span>
        <em>Simulation</em>
        <Link to="leaderboard">
          <Trophy size={15} />
          Ranks
          <ChevronRight size={14} />
        </Link>
      </div>
      <div className={styles.body}>
        <div className={styles.scores}>
          {teams.map(({ id, name }, i) => {
            const card = state.cards[i],
              active = c.team === id
            return (
              <div className={styles.team} key={id}>
                <div className={styles.title}>
                  <TeamBadge id={id} />
                  <h2>{name}</h2>
                  {active && !state.result && <span className={styles.bat} aria-label="Batting" />}
                </div>
                {card ? (
                  <div className={styles.total} data-active={active}>
                    <b>
                      {card.runs}/{card.wickets}
                    </b>{' '}
                    <span>({card.overs} ov)</span>
                  </div>
                ) : (
                  <div className={styles.wait}>Yet to bat</div>
                )}
              </div>
            )
          })}
          <span className={styles.versus}>vs</span>
        </div>
        <div className={styles.stats}>
          <div className={styles.row}>
            <span>Batters</span>
            <span>R</span>
            <span>B</span>
            <span>4s</span>
            <span>6s</span>
            <span>SR</span>
          </div>
          {[c.striker, c.partner].map((i, n) => {
            const p = c.bat[i]
            return (
              <div className={styles.row} key={p.id}>
                <strong>
                  {p.name}
                  {!n && !c.ended && <b> *</b>}
                </strong>
                <strong>{p.runs}</strong>
                <span>{p.balls}</span>
                <span>{p.fours}</span>
                <span>{p.sixes}</span>
                <span>{rate(p.runs * 100, p.balls)}</span>
              </div>
            )
          })}
          <div className={styles.row}>
            <span>Bowler</span>
            <span>O</span>
            <span>M</span>
            <span>R</span>
            <span>W</span>
            <span>Eco</span>
          </div>
          <div className={styles.row}>
            <strong>{bowler.name}</strong>
            <span>
              {Math.floor(bowler.balls / 6)}.{bowler.balls % 6}
            </span>
            <span>{bowler.maidens}</span>
            <span>{bowler.runs}</span>
            <strong>{bowler.wickets}</strong>
            <span>{rate(bowler.runs * 6, bowler.balls)}</span>
          </div>
        </div>
      </div>
      <div className={styles.footer}>
        <OverStrip card={c} />
        <div className={styles.rates}>
          CRR <b>{c.runRate.toFixed(2)}</b>
          {c.goal && !c.ended && (
            <>
              RRR <b>{c.requiredRate.toFixed(2)}</b>
            </>
          )}
        </div>
        <p className={styles.equation}>
          {state.result ||
            (c.goal
              ? 'Target ' + c.goal + ' · ' + c.needed + ' needed off ' + c.remaining
              : c.ended
                ? 'Innings complete'
                : c.freeHit
                  ? 'Free hit next'
                  : teams[0].name + ' are batting')}
        </p>
      </div>
    </section>
  )
}
export const rate = (num, den) => (den ? (num / den).toFixed(2) : '–')
