import { api } from './http'
export const matchApi = (id, suffix = '', ...args) =>
  api('/matches/' + encodeURIComponent(id) + suffix, ...args)
export function socket(id, since) {
  const url = new URL(import.meta.env.VITE_WS_PATH || '/ws', location.href)
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
  url.search = new URLSearchParams({ matchId: id, since })
  return new WebSocket(url)
}
