import styles from './history.module.css'
import Panel from '../common/panel/panel'
import EmptyState from '../common/emptyState/emptyState'
export default function History({ picks }) {
  return (
    <Panel title="Your predictions" flush>
      {!picks.length && <EmptyState>Your picks and results will appear here.</EmptyState>}
      {picks.map((p) => (
        <div key={[p.gameNo, p.innings, p.over].join('-')} className={styles.pick}>
          <div>
            Game {p.gameNo} · Innings {p.innings} · Over {p.over}
            <br />
            <small>
              Picked {p.bucket}
              {p.actual != null ? ' · ' + p.actual + ' runs' : ''}
            </small>
          </div>
          <b>{p.void ? 'Void' : p.points != null ? '+' + p.points + ' pts' : 'Pending'}</b>
        </div>
      ))}
    </Panel>
  )
}
