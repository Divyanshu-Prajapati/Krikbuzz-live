import styles from './accountForm.module.css'
import { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { api, session } from '../../../services/http'
import Button from '../button/button'
export default function AccountForm({ signup = false }) {
  const navigate = useNavigate(),
    { state } = useLocation()
  const [visible, toggle] = useState(false),
    [error, report] = useState(''),
    [loading, busy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    report('')
    busy(true)
    try {
      const data = await api(
        '/auth/' + (signup ? 'signup' : 'login'),
        Object.fromEntries(new FormData(e.currentTarget))
      )
      session(data)
      navigate(/^\/(matches|profile)(\/|$)/.test(state?.from) ? state.from : '/', { replace: true })
    } catch (e) {
      report(e.message)
    } finally {
      busy(false)
    }
  }
  return (
    <form className={styles.form} onSubmit={submit}>
      {signup && (
        <label>
          Display name
          <input required name="name" autoComplete="name" maxLength={40} />
        </label>
      )}
      <label>
        Email address
        <input required type="email" name="email" autoComplete="email" />
      </label>
      <div className={styles.password}>
        <label>
          Password
          <input
            required
            type={visible ? 'text' : 'password'}
            minLength={8}
            maxLength={256}
            name="password"
            autoComplete={signup ? 'new-password' : 'current-password'}
            placeholder="At least 8 characters"
          />
        </label>
        <button
          type="button"
          aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => toggle(!visible)}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <Button disabled={loading}>
        {loading ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}
      </Button>
      <p>
        {signup ? 'Already a fan?' : 'New to Krikbuzz?'}{' '}
        <Link to={signup ? '/login' : '/signup'} state={state}>
          {signup ? 'Sign in' : 'Create account'}
        </Link>
      </p>
    </form>
  )
}
