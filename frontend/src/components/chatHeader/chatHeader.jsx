import styles from './chatHeader.module.css'
import { MessagesSquare, WifiOff } from 'lucide-react'
export default function ChatHeader({ live, status }) {
  return (
    <header className={styles.bar}>
      <span className={styles.mark}>
        <MessagesSquare size={21} />
      </span>
      <div>
        <h2>Fan chat</h2>
        <p>Join the conversation</p>
      </div>
      <span className={live ? styles.online : styles.offline} role="status">
        {live ? (
          <>
            <i />
            Connected
          </>
        ) : (
          <>
            <WifiOff size={14} />
            {status}
          </>
        )}
      </span>
    </header>
  )
}
