import styles from './matches.module.css'
import { useEffect, useState } from 'react'
import MatchCard from '../../components/matchCard/matchCard'
import EmptyState from '../../components/common/emptyState/emptyState'
import { api } from '../../services/http'
export default function Matches() {
  const [list, set] = useState(),
    [status, filter] = useState('all'),
    [error, report] = useState('')
  useEffect(() => {
    let closed = false
    async function load() {
      try {
        const res = await api('/matches')
        if (!closed) {
          set(res.matches)
          report('')
        }
      } catch (e) {
        report(e.message)
      }
    }
    load()
    const t = setInterval(load, 3000)
    return () => {
      closed = true
      clearInterval(t)
    }
  }, [])
  const filtered = list?.filter((m) => status === 'all' || status === m.status)
  return (
    <>
      <div className={styles.title}>
        <h1>Matches</h1>
        <select aria-label="Match status" value={status} onChange={(e) => filter(e.target.value)}>
          <option value="all">All matches</option>
          <option value="live">Live</option>
          <option value="complete">Completed</option>
          <option value="scheduled">Upcoming</option>
        </select>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className={styles.matches}>
        {filtered?.length ? (
          filtered.map((m) => <MatchCard key={m.id} match={m} />)
        ) : (
          <EmptyState busy={!list && !error}>
            {!list ? 'Updating…' : 'No matches with this status.'}
          </EmptyState>
        )}
      </div>
    </>
  )
}
