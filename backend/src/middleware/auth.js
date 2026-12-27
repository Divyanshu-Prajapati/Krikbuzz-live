import { authenticate } from '../modules/auth/auth.service.js'
import { fail } from '../utils/errors.js'
export async function auth(req, res, next) {
  req.user = await authenticate(/^Bearer (.+)$/i.exec(req.headers.authorization)?.[1])
  next()
}
export const role = (name) => (req, res, next) =>
  req.user.role === name ? next() : fail(403, 'Role required: ' + name, 'FORBIDDEN')
