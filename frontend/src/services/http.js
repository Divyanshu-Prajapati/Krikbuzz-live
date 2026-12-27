// Only an opaque HttpOnly refresh credential survives a browser restart.
export const apiBase = import.meta.env.VITE_API_BASE || '/api'
let token, refreshing
export function session(data) {
  token = data?.token
  window.dispatchEvent(new CustomEvent('session', { detail: data?.user ?? null }))
}
// Serialize refresh across tabs because the server rotates a shared HttpOnly cookie.
export function refresh() {
  if (!refreshing) {
    const renew = () =>
      api('/auth/refresh', {}, 'POST', false)
        .then(session)
        .catch(() => session(null))
    refreshing = (
      navigator.locks ? navigator.locks.request('krikbuzz-refresh', renew) : renew()
    ).finally(() => {
      refreshing = null
    })
  }
  return refreshing
}
export async function api(path, body, method = body ? 'POST' : 'GET', retry = true) {
  const headers = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = 'Bearer ' + token
  const res = await fetch(apiBase + path, {
    headers,
    method,
    body: body ? JSON.stringify(body) : undefined,
    credentials: 'same-origin',
    signal: AbortSignal.timeout(16000),
  })
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    await refresh()
    if (token) return api(path, body, method, false)
  }
  const data = await res.json().catch(() => ({ message: 'Server unavailable. Try again.' }))
  if (!res.ok)
    throw Object.assign(Error(data.message), { status: res.status, retry: data.retryAfter })
  return data
}
