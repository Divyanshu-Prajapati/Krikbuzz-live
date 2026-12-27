import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchPage, newRequestId, postMessage } from '../services/chatApi'
import { mergeMessages } from '../store/matchReducer'

/** Per-match chat state lives above the tabs, so navigation preserves the draft and send state. */
export function useChat(id, user) {
  const [messages, render] = useState([])
  const [hasOlder, more] = useState(false)
  const [loadingOlder, loading] = useState(false)
  const [syncing, setSyncing] = useState(true)
  const [historyError, problem] = useState('')
  const [draft, edit] = useState('')
  const [phase, update] = useState('idle')
  const [error, report] = useState('')
  const [retryAt, delay] = useState(0)
  const [seconds, count] = useState(0)
  const inFlight = useRef(false),
    pending = useRef(null),
    olderBusy = useRef(false)
  const history = useRef({ epoch: 0, cursor: null, ready: false })
  const merge = useCallback((list) => {
    if (list.length) render((old) => mergeMessages(old, list))
  }, [])
  const disconnect = useCallback(() => {
    history.current.ready = false
    history.current.epoch++
  }, [])
  const receive = useCallback(
    (message) => {
      const h = history.current
      // HTTP confirmations can overtake earlier broadcasts. Only an ordered socket
      // or a completed history read may advance the recovery checkpoint.
      if (h.ready && BigInt(message.id) > BigInt(h.cursor)) h.cursor = message.id
      merge([message])
    },
    [merge]
  )

  const sync = useCallback(async () => {
    const h = history.current,
      epoch = ++h.epoch
    h.ready = false
    setSyncing(true)
    problem('')
    try {
      let after = h.cursor
      do {
        const page = await fetchPage(id, after === null ? {} : { after })
        if (epoch !== h.epoch) return
        merge(page.messages)
        if (after === null) more(page.hasMore)
        const firstRead = after === null
        after = page.messages.at(-1)?.id ?? after ?? '0'
        h.cursor = after
        if (firstRead || !page.hasMore) break
      } while (epoch === h.epoch)
      // Concurrent socket arrivals are already rendered. A slightly older checkpoint
      // simply causes a harmless ID-deduplicated overlap on the next reconnect.
      h.ready = true
    } catch {
      if (epoch === h.epoch) problem('Some messages may be missing. Retry catch-up.')
    } finally {
      if (epoch === h.epoch) setSyncing(false)
    }
  }, [id, merge])

  async function older() {
    if (!hasOlder || olderBusy.current || !messages.length) return
    olderBusy.current = true
    loading(true)
    try {
      const page = await fetchPage(id, { before: messages[0].id })
      merge(page.messages)
      more(page.hasMore)
      if (history.current.ready) problem('')
    } catch {
      problem('Could not load older messages. Try loading them again.')
    } finally {
      olderBusy.current = false
      loading(false)
    }
  }

  useEffect(() => {
    if (!retryAt) return
    function tick() {
      const remaining = Math.max(0, Math.ceil((retryAt - Date.now()) / 1000))
      count(remaining)
      if (!remaining) delay(0)
    }
    tick()
    const timer = setInterval(tick, 250)
    return () => clearInterval(timer)
  }, [retryAt])

  function setDraft(value) {
    edit(value)
    if (phase !== 'sending' && !seconds) {
      update('idle')
      report('')
    }
  }
  async function send() {
    const text = draft.trim()
    if (!text || inFlight.current || Date.now() < retryAt || user?.role !== 'fan') return
    if (!pending.current || pending.current.text !== text || pending.current.owner !== user.id) {
      pending.current = { owner: user.id, text, clientId: newRequestId() }
    }
    inFlight.current = true
    update('sending')
    report('')
    try {
      const saved = await postMessage(id, text, pending.current.clientId)
      merge([saved])
      pending.current = null
      edit((current) => (current === draft ? '' : current))
      update('sent')
      return saved.id
    } catch (e) {
      const wait = e.retry || 0
      if (wait) {
        delay(Date.now() + wait * 1000)
        count(wait)
      }
      report(
        e.status === 429
          ? 'You’re sending messages too quickly.'
          : e.status
            ? e.message
            : 'No confirmation received. Retry to check delivery.'
      )
      update('failed')
    } finally {
      inFlight.current = false
    }
  }
  return {
    messages,
    draft,
    setDraft,
    receive,
    sync,
    disconnect,
    syncing,
    historyError,
    older,
    loadingOlder,
    hasOlder,
    send,
    error,
    phase,
    seconds,
  }
}
