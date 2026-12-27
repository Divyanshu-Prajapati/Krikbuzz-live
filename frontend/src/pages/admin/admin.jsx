import styles from './admin.module.css'
import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import Button from '../../components/common/button/button'
import { matchApi } from '../../services/matchApi'
export default function Admin() {
  const { user } = useAuth(),
    [stats, set] = useState(),
    [error, report] = useState(''),
    [pending, busy] = useState(false)
  const admin = user?.role === 'admin'
  const update = () =>
    matchApi('demo', '/status')
      .then(set)
      .catch((e) => report(e.message))
  useEffect(() => {
    if (admin) {
      update()
      const t = setInterval(update, 2500)
      return () => clearInterval(t)
    }
  }, [admin])
  async function run() {
    busy(true)
    try {
      await matchApi('demo', '/simulate', {})
      await update()
    } catch (e) {
      report(e.message)
    } finally {
      busy(false)
    }
  }
  if (!admin) return <p>Administrator access required.</p>
  return (
    <section className={styles.admin}>
      <h1>Demo controls</h1>
      {stats && (
        <>
          <p>
            Delivery #{stats.lastSeq} · {stats.lastTick || 'Waiting'}
          </p>
          <p>
            Simulator {stats.simulator ? 'enabled' : 'manual'} · AI{' '}
            {stats.aiReady ? 'configured' : 'offline'} · Redis{' '}
            {stats.redisConfigured ? 'configured' : 'off'}
          </p>
          {stats.providers && (
            <section aria-label="AI operations">
              <h2>AI services</h2>
              <p>
                {stats.providers.topology.chatOnly
                  ? 'Chat only · match AI disabled'
                  : stats.providers.topology.shared
                    ? 'Shared capacity'
                    : 'Separate provider settings'}
              </p>
              <p>
                Pending {stats.queue.depth} · Oldest {stats.queue.oldestSeconds ?? 0}s · Retries{' '}
                {stats.queue.retries ?? 0} · Fallback {stats.queue.fallbackPercent ?? 0}% ·
                Completion {stats.queue.completionMs ?? '—'} ms
              </p>
              {['moderation', 'secondary', 'matchTasks'].map((key, i) => {
                const p = stats.providers[key]
                if (i === 2 && stats.providers.topology.shared) return null
                return (
                  <div key={key} className={styles.service}>
                    <strong>{['Fan Chat', 'Opt-in chat backup', 'Match AI'][i]}</strong>
                    <p>
                      {!p.configured
                        ? 'Not configured'
                        : p.cooldownSeconds
                          ? 'Cooldown · ' + p.cooldownSeconds + 's'
                          : p.active +
                            ' of ' +
                            p.slots +
                            ' slots busy · ' +
                            p.waitingHere +
                            ' waiting here'}
                    </p>
                    {Object.entries(p.features || {}).map(([k, f]) => (
                      <p key={k}>
                        {k} · {f.calls} calls · {f.errors} errors · {f.meanMs} ms avg
                        <br />
                        Last success{' '}
                        {f.lastSuccess ? new Date(f.lastSuccess).toLocaleString() : 'unverified'}
                        {f.lastFailure
                          ? ' · Last error ' +
                            f.reason +
                            ' at ' +
                            new Date(f.lastFailure).toLocaleString()
                          : ''}
                      </p>
                    ))}
                  </div>
                )
              })}
            </section>
          )}
          {stats.jobs.map((j) => (
            <p key={j.kind + j.outcome}>
              {j.kind} · {j.outcome} · {j.count} jobs · {j.latency ?? '—'} ms avg
            </p>
          ))}
        </>
      )}
      <Button disabled={pending} onClick={run}>
        Simulate one ball
      </Button>
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
