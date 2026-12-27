import styles from './connectionStatus.module.css'
import { WifiOff } from 'lucide-react'
export default function ConnectionStatus({ room }) {
  return room.live ? (
    <span className={styles.live}>Live</span>
  ) : (
    <span className={styles.lost}>
      <WifiOff size={14} />
      {room.status} ·{' '}
      {room.data.updatedAt ? new Date(room.data.updatedAt).toLocaleTimeString() : 'waiting'}
    </span>
  )
}
