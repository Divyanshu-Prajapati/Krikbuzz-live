import styles from './appHeader.module.css'
import { Moon, Sun, LogIn, UserRound, CalendarDays } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import Button from '../common/button/button'
export default function AppHeader() {
  const { user, theme, toggle } = useAuth(),
    { pathname } = useLocation()
  return (
    <header className={styles.header}>
      <a className={styles.skip} href="#main">
        Skip to content
      </a>
      <nav aria-label="Main">
        <Link to="/" className={styles.brand}>
          <img src="/mark.svg" alt="" width="36" height="36" />
          Krikbuzz<span>Live</span>
        </Link>
        <Link className={styles.matches} to="/matches" aria-label="Matches">
          <CalendarDays size={18} />
          <span>Matches</span>
        </Link>
        <div className={styles.actions}>
          {user?.role === 'admin' && <Link to="/admin">Admin</Link>}
          <button aria-label="Toggle dark mode" onClick={toggle}>
            {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
          </button>
          {user ? (
            <Link to="/profile" aria-label="Profile">
              <UserRound size={18} />
              <span>{user.name}</span>
            </Link>
          ) : (
            <Button
              to="/login"
              state={{ from: ['/signup', '/login'].includes(pathname) ? '/' : pathname }}
            >
              <LogIn size={16} />
              Sign in
            </Button>
          )}
        </div>
      </nav>
    </header>
  )
}
