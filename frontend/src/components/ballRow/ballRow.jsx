import styles from './ballRow.module.css'
export default function BallRow({ ball: b }) {
  const mark = b.card.strip.at(-1)
  return (
    <article className={styles.row}>
      <time dateTime={b.createdAt} title={new Date(b.createdAt).toLocaleTimeString()}>
        {b.label}
      </time>
      <b data-chip={mark}>{mark === '0' ? '•' : mark}</b>
      <div>
        <h3>
          {b.bowler} <span>to</span> {b.batter}
        </h3>
        <p>{b.commentary}</p>
      </div>
      <small>
        {b.commentaryStatus === 'AI'
          ? 'AI'
          : b.commentaryStatus === 'fallback'
            ? 'Facts'
            : 'Pending'}
      </small>
    </article>
  )
}
