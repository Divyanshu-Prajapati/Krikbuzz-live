import styles from './chatInput.module.css'
import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Send, Smile, ShieldCheck, RotateCw } from 'lucide-react'
import Button from '../common/button/button'
import EmojiPicker from '../emojiPicker/emojiPicker'
export default function ChatInput({ chat, user, live, configured, onSent }) {
  const { draft, setDraft, send, phase, seconds, error } = chat
  const input = useRef(null)
  const [picker, toggle] = useState(false)
  const { pathname } = useLocation()
  const sending = phase === 'sending'
  const disabled = !live || sending || !!seconds || !draft.trim()
  // iOS keyboards can shrink the visible area without resizing the page.
  useEffect(() => {
    const viewport = window.visualViewport
    function reveal() {
      if (!input.current || document.activeElement !== input.current) return
      const hidden =
        input.current.getBoundingClientRect().bottom - (viewport.height + viewport.offsetTop - 85)
      if (hidden > 0) window.scrollBy(0, hidden)
    }
    viewport?.addEventListener('resize', reveal)
    return () => viewport?.removeEventListener('resize', reveal)
  }, [])
  useEffect(() => {
    if (input.current) {
      input.current.style.height = 'auto'
      input.current.style.height = Math.min(input.current.scrollHeight, 115) + 'px'
    }
  }, [draft, user])
  function onPick(emoji) {
    const field = input.current
    const { selectionStart: left, selectionEnd: right } = field
    const value = draft.slice(0, left) + emoji + draft.slice(right)
    if (value.length <= 400) {
      setDraft(value)
      requestAnimationFrame(() =>
        input.current?.setSelectionRange(left + emoji.length, left + emoji.length)
      )
    }
    toggle(false)
    field.focus()
  }
  async function submit(e) {
    e.preventDefault()
    if (disabled) return
    toggle(false)
    input.current?.focus({ preventScroll: true })
    const id = await send()
    if (id) onSent()
  }
  return (
    <footer className={styles.composer}>
      {user === undefined ? (
        <small>Checking your session…</small>
      ) : !user ? (
        <Button to="/login" state={{ from: pathname }}>
          Sign in to chat
        </Button>
      ) : user.role !== 'fan' ? (
        <small>Sign in with a fan account to send messages.</small>
      ) : (
        <form onSubmit={submit}>
          {error && (
            <div className={styles.problem} role="alert">
              <span>
                {error} {seconds > 0 && 'Try again in ' + seconds + 's.'}
              </span>
              {!seconds && (
                <button type="submit" disabled={disabled}>
                  <RotateCw size={14} />
                  Retry
                </button>
              )}
            </div>
          )}
          <div className={styles.field}>
            <div className={styles.reactions}>
              <button
                aria-label="Add emoji"
                aria-expanded={picker}
                type="button"
                className={styles.smile}
                disabled={sending}
                onClick={() => toggle(!picker)}
              >
                <Smile size={21} />
              </button>
              {picker && (
                <EmojiPicker
                  onPick={onPick}
                  onClose={() => {
                    toggle(false)
                    input.current?.focus()
                  }}
                />
              )}
            </div>
            <textarea
              aria-label="Message"
              ref={input}
              maxLength={400}
              rows={1}
              value={draft}
              readOnly={sending}
              placeholder="Type a message…"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  e.currentTarget.form.requestSubmit()
                }
                if (e.key === 'Escape') toggle(false)
              }}
            />
            <button type="submit" aria-label="Send" disabled={disabled} className={styles.send}>
              <Send size={18} />
            </button>
          </div>
          <div className={styles.hint}>
            <span role="status">
              {!live ? (
                'Waiting for connection…'
              ) : sending ? (
                'Checking message…'
              ) : phase === 'sent' ? (
                'Sent'
              ) : !configured ? (
                'Moderation needs AI settings on the server.'
              ) : (
                <>
                  <ShieldCheck size={14} />
                  AI moderation
                </>
              )}
            </span>
            {draft.length >= 320 && <span>{draft.length}/400</span>}
          </div>
        </form>
      )}
    </footer>
  )
}
