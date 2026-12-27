import styles from './inningsHighlights.module.css'
import { Sparkles } from 'lucide-react'
import Panel from '../common/panel/panel'
export default function InningsHighlights({ summary }) {
  return (
    <Panel
      icon={Sparkles}
      title="Innings highlights"
      action={<small>{summary.status === 'AI' ? 'AI selection' : 'Recorded facts'}</small>}
    >
      <ol className={styles.lines}>
        {summary.lines.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ol>
    </Panel>
  )
}
