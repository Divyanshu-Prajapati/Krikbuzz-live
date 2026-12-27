import styles from './notFound.module.css'
import Button from '../../components/common/button/button'
export default function NotFound() {
  return (
    <div className={styles.wrap}>
      <h1>Page not found</h1>
      <Button to="/">Open the live demo</Button>
    </div>
  )
}
