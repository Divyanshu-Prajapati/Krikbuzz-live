import { chat, history } from './chat.service.js'
export async function listMessages(req, res) {
  res.json(await history(req.params.id, req.query))
}
export async function sendMessage(req, res) {
  res.status(201).json(await chat(req.params.id, req.user, req.body))
}
