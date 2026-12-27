import { Router } from 'express'
import { auth, role } from '../../middleware/auth.js'
import { listMessages, sendMessage } from './chat.controller.js'
export const chatRoutes = Router({ mergeParams: true })
chatRoutes.get('/', listMessages)
chatRoutes.post('/', auth, role('fan'), sendMessage)
