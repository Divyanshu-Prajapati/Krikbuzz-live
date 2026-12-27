import styles from './profile.module.css'
import { useEffect, useState } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import Button from '../../components/common/button/button'
import History from '../../components/history/history'
import { session, api } from '../../services/http'
import { matchApi } from '../../services/matchApi'
import { supported, togglePush } from '../../services/push'
export default function Profile() {
  const { user, theme, toggle } = useAuth()
  const [picks, save] = useState([]),
    [points, set] = useState(0),
    [key, config] = useState(null),
    [enabled, on] = useState(false),
    [error, report] = useState('')
  useEffect(() => {
    if (!user) return
    Promise.all([
      matchApi('demo', '/predictions/me'),
      matchApi('demo', '/leaderboard'),
      matchApi('demo'),
    ])
      .then(([p, b, s]) => {
        save(p.predictions)
        set(b.leaderboard.find((r) => r.userId === user.id)?.points || 0)
        config(s.pushKey)
      })
      .catch((e) => report(e.message))
    if (supported())
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.pushManager.getSubscription())
        .then((sub) => on(!!sub))
        .catch(() => {})
  }, [user])
  if (user === undefined) return null
  if (!user) return <Navigate to="/login" replace />
  async function toggleAlerts() {
    try {
      report('')
      on(await togglePush(key, enabled))
    } catch (e) {
      report(e.message)
    }
  }
  async function logout() {
    try {
      await api('/auth/logout', {})
      session(null)
    } catch (e) {
      report(e.message)
    }
  }
  return (
    <div className={styles.profile}>
      <h1>{user.name}</h1>
      <p>
        {user.email} · {points} pts
      </p>
      {user.role === 'admin' && <Link to="/admin">Match controls →</Link>}
      <Button light onClick={toggle}>
        Switch to {theme === 'light' ? 'dark' : 'light'} mode
      </Button>
      {supported() && key ? (
        <Button light onClick={toggleAlerts}>
          {enabled ? 'Disable' : 'Enable'} wicket alerts
        </Button>
      ) : (
        <small>Wicket alerts need a supported browser, secure connection and push keys.</small>
      )}
      <Button onClick={logout}>Sign out</Button>
      {error && <p role="alert">{error}</p>}
      <History picks={picks} />
    </div>
  )
}
