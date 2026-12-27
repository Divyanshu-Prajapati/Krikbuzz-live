import { issue, logout, maxAge } from './auth.service.js'
import { env } from '../../config/env.js'
const options = {
  httpOnly: true,
  sameSite: 'strict',
  secure: env.NODE_ENV === 'production',
  path: '/api/auth',
}
export const session = (action) => async (req, res) => {
  const { key, ...data } = await issue(action ? await action(req.body) : null, req.cookies.refresh)
  res.cookie('refresh', key, { ...options, maxAge }).json(data)
}
export async function signout(req, res) {
  await logout(req.cookies.refresh)
  res.clearCookie('refresh', options).json({ ok: true })
}
