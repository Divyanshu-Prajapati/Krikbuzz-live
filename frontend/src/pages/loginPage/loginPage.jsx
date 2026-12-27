import styles from './loginPage.module.css'
import Login from '../../components/login/login'
export default function LoginPage() {
  return (
    <div className={styles.wrap}>
      <Login />
    </div>
  )
}
