import styles from './login.module.css'
import AccountForm from '../common/accountForm/accountForm'
export default function Login() {
  return (
    <section className={styles.card}>
      <h1>Welcome back</h1>
      <p>Sign in to predict, chat and track your rank.</p>
      <AccountForm />
    </section>
  )
}
