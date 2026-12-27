import styles from './emptyState.module.css'
export default function EmptyState({ children, retry, busy }) {
  return (
    <div role="status" className={busy ? styles.busy : styles.empty}>
      {children}
      {retry && <button onClick={retry}>Try again</button>}
    </div>
  )
}
