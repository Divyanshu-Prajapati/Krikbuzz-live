import styles from './panel.module.css'
export default function Panel({ icon: Icon, title, action, children, flush }) {
  return (
    <section className={styles.box}>
      <div className={styles.heading}>
        <h2>
          {Icon && <Icon size={20} strokeWidth={2.1} />}
          {title}
        </h2>
        {action}
      </div>
      <div className={flush ? styles.flush : styles.content}>{children}</div>
    </section>
  )
}
