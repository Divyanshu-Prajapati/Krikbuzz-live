import { matchApi } from './matchApi'
export const supported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export async function togglePush(key, enabled) {
  if (!supported() || !key) throw Error('Wicket alerts are unavailable.')
  if (!enabled && (await Notification.requestPermission()) !== 'granted')
    throw Error('Notifications are blocked. Check browser permissions.')
  const reg = await navigator.serviceWorker.getRegistration()
  if (!reg) throw Error('Install the production build to activate notifications.')
  const current = await reg.pushManager.getSubscription()
  if (enabled) {
    if (current) {
      await matchApi('demo', '/push', { endpoint: current.endpoint }, 'DELETE')
      await current.unsubscribe()
    }
    return false
  }
  const subscription =
    current ||
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }))
  await matchApi('demo', '/push', subscription.toJSON())
  return true
}
