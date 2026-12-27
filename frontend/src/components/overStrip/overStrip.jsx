import styles from './overStrip.module.css'
export default function OverStrip({ card }) {
  return (
    <div className={styles.strip}>
      <span>This over</span>
      <div className={styles.balls}>
        {card.strip.map((x, i) => (
          <b key={i} data-chip={x}>
            {x === '0' ? '•' : x}
          </b>
        ))}
        {Array.from(
          {
            length: Math.max(
              0,
              6 - card.strip.filter((x) => !/[a-z]/i.test(x) || x === 'W').length
            ),
          },
          (_, i) => (
            <i key={i} />
          )
        )}
      </div>
      <strong>
        {card.overRuns} run{card.overRuns !== 1 ? 's' : ''}
      </strong>
    </div>
  )
}
