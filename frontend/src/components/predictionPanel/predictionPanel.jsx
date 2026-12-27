import styles from './predictionPanel.module.css'
import { useState } from 'react'
import { Target, ArrowRight, CheckCircle2, Trophy } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import Button from '../common/button/button'
import Panel from '../common/panel/panel'
import { matchApi } from '../../services/matchApi'
import History from '../history/history'
export default function PredictionPanel({ room, compact }) {
  const { data, id, picks, reloadPicks, user, live } = room,
    t = data.nextPrediction,
    path = useLocation().pathname
  const [pick, select] = useState(null),
    [saving, busy] = useState(false),
    [error, report] = useState('')
  // Never carry a selection over to a different over or the next game.
  const same = (p) => p?.gameNo === t?.gameNo && p?.innings === t?.innings && p?.over === t?.over
  const saved = picks.find(same),
    choice = saved || (same(pick) ? pick : null)
  async function submit() {
    busy(true)
    report('')
    try {
      await matchApi(id, '/predictions', choice)
      await reloadPicks()
    } catch (e) {
      report(e.message)
      reloadPicks().catch(() => {})
    } finally {
      busy(false)
    }
  }
  return (
    <>
      <Panel
        title="Predict the over"
        icon={Target}
        action={<span className={styles.badge}>+10 pts</span>}
      >
        {t ? (
          <>
            <div>
              <p className={styles.question}>
                How many runs in <strong>over {t.over}</strong>?
              </p>
              <small>
                {t.gameNo > data.gameNo ? 'Next game' : 'Game'} {t.gameNo} · Innings {t.innings} ·{' '}
                {data.teams[t.innings - 1].name} · Locks on the first ball
              </small>
            </div>
            <div className={styles.options}>
              {['0-5', '6-10', '11+'].map((bucket) => (
                <button
                  key={bucket}
                  onClick={() => {
                    select({ ...t, bucket })
                    report('')
                  }}
                  disabled={!!saved || saving || !live}
                  aria-pressed={choice?.bucket === bucket}
                >
                  {bucket}
                </button>
              ))}
            </div>
            {saved ? (
              <p className={styles.confirm}>
                <CheckCircle2 size={17} />
                Your pick is in · {saved.bucket} runs
              </p>
            ) : user ? (
              <Button onClick={submit} disabled={!choice || saving || !live || user.role !== 'fan'}>
                {!live
                  ? 'Waiting for connection'
                  : user.role !== 'fan'
                    ? 'Fans only'
                    : saving
                      ? 'Saving…'
                      : 'Lock prediction'}
              </Button>
            ) : (
              <Button to="/login" state={{ from: path }}>
                Sign in to predict
                <ArrowRight size={16} />
              </Button>
            )}
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <p>Final over. Predictions reopen next game.</p>
        )}
        {!compact && (
          <small>
            Exact bucket +10 · Adjacent +3 · Opposite 0. A started final over counts even if
            incomplete. Unplayed overs are void.
          </small>
        )}
      </Panel>
      {!compact && (
        <>
          <Link className={styles.rank} to={'/matches/' + id + '/leaderboard'}>
            <Trophy size={17} />
            View ranks <ArrowRight size={16} />
          </Link>
          <History picks={picks} />
        </>
      )}
    </>
  )
}
