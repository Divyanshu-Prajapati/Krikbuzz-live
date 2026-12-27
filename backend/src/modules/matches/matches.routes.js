import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { auth, role } from '../../middleware/auth.js'
import { pool } from '../../db/pool.js'
import { list, match } from './matches.repository.js'
import { details, feed, older, game, status } from './matches.controller.js'
import { step } from '../../cricket/simulator.js'
import { predict } from '../predictions/predictions.service.js'
import { history } from '../predictions/predictions.repository.js'
import { ranks } from '../leaderboard/leaderboard.repository.js'
import { chatRoutes } from '../chat/chat.routes.js'
import { ask } from '../ask/ask.service.js'
import { subscribe } from '../notifications/notifications.service.js'
export const matches = Router()
matches.param('id', async (req, res, next, id) => {
  req.match = await match(pool, id)
  next()
})
matches.get('/', async (req, res) => res.json({ matches: await list() }))
matches.get('/:id', details)
matches.get('/:id/balls', feed)
matches.get('/:id/history', older)
matches.get('/:id/games/:game', game)
matches.get('/:id/status', auth, role('admin'), status)
matches.post('/:id/simulate', auth, role('admin'), async (req, res) =>
  res.json({ seq: (await step(req.params.id)).seq })
)
matches.get('/:id/leaderboard', async (req, res) =>
  res.json({ leaderboard: await ranks(pool, req.params.id), version: +req.match.event_no })
)
matches.post('/:id/predictions', auth, role('fan'), async (req, res) =>
  res.status(201).json(await predict(req.params.id, req.user.id, req.body))
)
matches.get('/:id/predictions/me', auth, async (req, res) =>
  res.json({ predictions: await history(req.params.id, req.user.id) })
)
matches.use('/:id/chat', chatRoutes)
matches.post(
  '/:id/ask',
  rateLimit({
    windowMs: 60000,
    limit: 40,
    message: { code: 'RATE_LIMIT', message: 'Try again in one minute.' },
  }),
  async (req, res) => res.json(await ask(req.params.id, req.body))
)
for (const method of ['post', 'delete'])
  matches[method]('/:id/push', auth, async (req, res) => {
    await subscribe(req.params.id, req.user.id, req.body, method === 'delete')
    res.json({ ok: true })
  })
