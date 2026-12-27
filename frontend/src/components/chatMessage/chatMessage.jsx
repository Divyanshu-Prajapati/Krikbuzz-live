import styles from './chatMessage.module.css'
import { memo } from 'react'
import { CheckCheck } from 'lucide-react'
import ChatAvatar from '../chatAvatar/chatAvatar'
const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })
export default memo(function ChatMessage({ message, own }) {
  const { id, text, name, userId, createdAt } = message
  const stamp = new Date(createdAt)
  return (
    <article className={styles.row} data-own={own} data-message-id={id}>
      <ChatAvatar name={name} userId={userId} />
      <div className={styles.content}>
        <div className={styles.meta}>
          <strong>
            {name}
            {own && ' (You)'}
          </strong>
          <time title={stamp.toLocaleString()} dateTime={createdAt}>
            {clock.format(stamp)}
          </time>
          {own && <CheckCheck size={15} className={styles.check} aria-label="Sent" />}
        </div>
        <p>{text}</p>
      </div>
    </article>
  )
})
