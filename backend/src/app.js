import { coordinate } from './ai/capacity.js'
import { tx } from './db/pool.js'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { fileURLToPath } from 'node:url'
import { allowed, env } from './config/env.js'
import { accounts } from './modules/auth/auth.routes.js'
import { matches } from './modules/matches/matches.routes.js'
import { errors, fail } from './utils/errors.js'
const dist = fileURLToPath(new URL('../../frontend/dist/', import.meta.url))
coordinate(tx)
export const app = express()
app.disable('x-powered-by')
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: { 'upgrade-insecure-requests': null, connectSrc: ["'self'", 'wss:', 'ws:'] },
    },
    strictTransportSecurity: env.NODE_ENV === 'production' ? { maxAge: 31536000 } : false,
  })
)
app.use(
  '/api',
  (req, res, next) => {
    if (!allowed(req.headers.origin)) fail(403, 'Origin denied')
    res.set('Cache-Control', 'no-store')
    next()
  },
  cors({ origin: true, credentials: true }),
  express.json({ limit: '12kb' }),
  cookieParser()
)
app.get('/api/health', (req, res) => res.json({ status: 'ok' }))
app.get('/api/time', (req, res) => res.json({ now: Date.now() }))
app.use('/api/auth', accounts)
app.use('/api/matches', matches)
app.use(['/api', '/ws'], () => fail(404, 'Unknown endpoint.'))
app.use(express.static(dist))
app.get('/{*path}', (req, res) => res.sendFile(dist + 'index.html'))
app.use(errors)
