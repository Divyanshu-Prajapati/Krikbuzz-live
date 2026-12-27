import { useState, useEffect, useCallback } from 'react'
import { get, set } from 'idb-keyval'
import { socket, matchApi } from '../services/matchApi'
import { advance, patch } from '../store/matchReducer'
import { useChat } from './useChat'
export function useMatchSocket(id, user) {
  const [data, render] = useState(null),
    [status, statusTo] = useState('Connecting'),
    [error, report] = useState(''),
    [round, retry] = useState(0)
  const [syncError, setSyncError] = useState('')
  const chat = useChat(id, user)
  const { receive, sync, disconnect } = chat
  const [ranks, rank] = useState([]),
    [picks, setPicks] = useState([])
  const reload = useCallback(() => retry((x) => x + 1), [])
  const key = data?.state.cards.at(-1)
  const settled = key?.ended || key?.overDone
  const reloadPicks = useCallback(async () => {
    if (!user) return
    const res = await matchApi(id, '/predictions/me')
    setPicks(res.predictions)
  }, [id, user])
  useEffect(() => {
    if (!user) setPicks([])
    else if (status === 'Live') reloadPicks().catch(() => {})
  }, [reloadPicks, user, settled, status])
  useEffect(() => {
    let closed = false,
      ws,
      timer,
      attempt = 0,
      current,
      rankVersion = -1,
      connecting = false,
      catchingUp = true
    const cacheKey = 'match:' + id
    // Save one atomic record. Large replays should not create thousands of IndexedDB writes.
    const save = (d) => {
      current = d
      if (catchingUp) return
      render(d)
      set(cacheKey, d).catch(() => {})
    }
    function board(e) {
      if (!closed && e.version >= rankVersion) {
        rankVersion = e.version
        rank(e.leaderboard)
      }
    }
    function reconcile() {
      setSyncError('')
      const failed = () => {
        if (!closed) setSyncError('Rankings could not refresh.')
      }
      matchApi(id, '/leaderboard').then(board).catch(failed)
      sync()
      // Pending lines might have been patched while the tab was away. Never replace the cursor here.
      matchApi(id)
        .then(async (fresh) => {
          if (closed || !current) return
          // A 36-ball snapshot may exclude a delayed patch the tab missed.
          // Only walk history as far back as the oldest pending rendered ball.
          const first = current.balls.find((b) => b.commentaryStatus === 'pending')?.seq
          let before = fresh.balls.at(0)?.seq
          const recovered = [...fresh.balls]
          while (first && before > first && !closed && recovered.length < 144) {
            const page = await matchApi(id, '/history?before=' + before)
            if (!page.balls.length || page.balls[0].seq >= before) break
            before = page.balls[0].seq
            recovered.push(...page.balls)
          }
          if (closed || !current) return
          for (const b of recovered)
            if (b.commentaryStatus !== 'pending')
              current = patch(current, { ...b, type: 'commentary', ballSeq: b.seq })
          for (const e of fresh.summaries.toReversed())
            current = patch(current, { ...e, type: 'summary' })
          save({
            ...current,
            // A migration may have repaired the next target at exactly this cursor.
            ...(fresh.lastSeq === current.lastSeq
              ? {
                  nextPrediction: fresh.nextPrediction,
                  state: { ...current.state, nextPrediction: fresh.nextPrediction },
                }
              : {}),
            aiReady: fresh.aiReady,
            matchReady: fresh.matchReady,
            aiChatOnly: fresh.aiChatOnly,
            pushKey: fresh.pushKey,
          })
        })
        .catch(() => {})
    }
    function later() {
      if (closed) return
      disconnect()
      statusTo(navigator.onLine ? 'Reconnecting' : 'Offline')
      clearTimeout(timer)
      timer = setTimeout(
        connect,
        Math.min(12000, 500 * 2 ** Math.min(5, attempt++)) + Math.random() * 350
      )
    }
    async function connect() {
      if (closed || connecting || ws?.readyState <= 1) return
      connecting = true
      clearTimeout(timer)
      try {
        if (!current) {
          const snap = await matchApi(id)
          if (closed) return
          current = snap
          render(snap)
        }
        report('')
        catchingUp = true
        const s = (ws = socket(id, current.lastSeq))
        s.onmessage = (msg) => {
          if (closed || ws !== s) return
          const e = JSON.parse(msg.data)
          if (e.type === 'ready') {
            attempt = 0
            catchingUp = false
            save(current)
            statusTo('Live')
            reconcile()
            return
          }
          if (e.type === 'resync') {
            current = null
            s.close()
            return
          }
          if (e.type === 'chat') {
            if (e.matchId === id) receive(e.message)
            return
          }
          if (e.type === 'leaderboard') {
            board(e)
            return
          }
          if (e.type === 'ball') {
            // A new connection asks for everything after the last contiguous delivery.
            if (e.seq > current.lastSeq + 1) {
              s.close()
              return
            }
            save(advance(current, e))
          } else if (['summary', 'commentary'].includes(e.type)) save(patch(current, e))
        }
        s.onclose = () => {
          if (s === ws) later()
        }
      } catch (e) {
        if (!closed) {
          report(e.message)
          if (e.status !== 404) later()
        }
      } finally {
        connecting = false
      }
    }
    function lost() {
      ws?.close()
      later()
    }
    async function init() {
      const cached = await get(cacheKey).catch(() => null)
      if (closed) return
      if (
        cached?.id === id &&
        cached.state?.cards?.length &&
        cached.balls?.at(-1)?.seq === cached.lastSeq
      ) {
        current = cached
        render(cached)
      }
      connect()
    }
    init()
    window.addEventListener('online', connect)
    window.addEventListener('offline', lost)
    return () => {
      closed = true
      disconnect()
      clearTimeout(timer)
      ws?.close()
      window.removeEventListener('online', connect)
      window.removeEventListener('offline', lost)
    }
  }, [id, round, receive, sync, disconnect])
  return {
    id,
    data,
    status,
    error,
    syncError,
    reload,
    chat,
    ranks,
    picks,
    reloadPicks,
    live: status === 'Live',
    user,
  }
}
