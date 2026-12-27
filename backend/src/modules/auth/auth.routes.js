import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { auth } from '../../middleware/auth.js'
import { login, signup } from './auth.service.js'
import { session, signout } from './auth.controller.js'
export const accounts = Router()
const limit = rateLimit({
  windowMs: 60000,
  limit: 25,
  message: { code: 'RATE_LIMIT', message: 'Please wait a minute.' },
})
accounts.post('/signup', limit, session(signup))
accounts.post('/login', limit, session(login))
accounts.post(
  '/refresh',
  (req, res, next) => (req.cookies.refresh ? next() : res.json({ user: null })),
  session()
)
accounts.post('/logout', signout)
accounts.get('/me', auth, (req, res) => res.json({ user: req.user }))
