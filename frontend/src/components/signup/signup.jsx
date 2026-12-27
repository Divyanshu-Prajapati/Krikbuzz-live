import styles from './signup.module.css'
import AccountForm from '../common/accountForm/accountForm'
export default function Signup() {
  return (
    <section className={styles.card}>
      <h1>Join Krikbuzz Live</h1>
      <p>Choose a public name for chat and rankings.</p>
      <AccountForm signup />
    </section>
  )
}
