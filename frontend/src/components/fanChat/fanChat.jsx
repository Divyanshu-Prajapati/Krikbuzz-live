import styles from './fanChat.module.css'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, MessagesSquare } from 'lucide-react'
import ChatHeader from '../chatHeader/chatHeader'
import ChatMessage from '../chatMessage/chatMessage'
import ChatInput from '../chatInput/chatInput'

export default function FanChat({ room, compact = false }) {
  const { chat, user, status, live, data } = room
  const { messages, historyError, hasOlder, loadingOlder, syncing } = chat
  const list = useRef(),
    follow = useRef(true),
    last = useRef(),
    anchor = useRef()
  const [unread, notify] = useState(0)
  function bottom() {
    const box = list.current
    if (!box) return
    follow.current = true
    anchor.current = null
    notify(0)
    box.scrollTop = box.scrollHeight
  }
  function earlier() {
    if (!live || !hasOlder || loadingOlder || syncing || anchor.current) return
    // Remember the old first bubble's position rather than the list height.
    // A new delivery or message at the bottom should not move this anchor.
    const first = list.current.querySelector('[data-message-id]')
    if (first) anchor.current = { first, top: first.getBoundingClientRect().top }
    chat.older()
  }
  useLayoutEffect(() => {
    const box = list.current
    if (!box) return
    if (anchor.current && !loadingOlder) {
      const { first, top } = anchor.current
      box.scrollTop += first.getBoundingClientRect().top - top
      anchor.current = null
    }
    const latest = messages.at(-1)?.id
    if (latest !== last.current) {
      if (follow.current) bottom()
      else if (last.current) {
        const count = messages.length - 1 - messages.findIndex((m) => m.id === last.current)
        notify((n) => n + count)
      }
      last.current = latest
    }
  }, [messages, loadingOlder])
  function scroll() {
    const box = list.current
    follow.current = box.scrollHeight - box.scrollTop - box.clientHeight < 42
    if (follow.current) notify(0)
    if (box.scrollTop < 24 && !follow.current) earlier()
  }
  return (
    <section className={styles.chat} data-compact={compact} aria-label="Fan chat">
      <ChatHeader live={live} status={status} />
      {historyError && (
        <button className={styles.retry} disabled={!live} onClick={chat.sync}>
          {historyError}
        </button>
      )}
      <div className={styles.viewport}>
        <div
          className={styles.list}
          onScroll={scroll}
          tabIndex={0}
          ref={list}
          role="log"
          aria-label="Recent chat"
          aria-live="polite"
          aria-relevant="additions"
        >
          {hasOlder && (
            <button
              onClick={earlier}
              disabled={!live || loadingOlder || syncing}
              className={styles.more}
            >
              {loadingOlder ? 'Loading…' : 'Load earlier messages'}
            </button>
          )}
          {!messages.length && !historyError && (
            <div className={styles.empty}>
              <MessagesSquare size={26} />
              <strong>
                {!live
                  ? 'Waiting for the match room'
                  : syncing
                    ? 'Loading messages…'
                    : 'Start the conversation'}
              </strong>
              {live && !syncing && <p>Share your take on the latest ball.</p>}
            </div>
          )}
          {messages.map((message) => (
            <ChatMessage key={message.id} message={message} own={message.userId === user?.id} />
          ))}
        </div>
        {unread > 0 && (
          <button className={styles.new} onClick={bottom}>
            <ArrowDown size={16} />
            New messages ({unread})
          </button>
        )}
      </div>
      <ChatInput chat={chat} user={user} live={live} configured={data.aiReady} onSent={bottom} />
    </section>
  )
}
