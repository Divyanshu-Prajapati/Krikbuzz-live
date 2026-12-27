import { createServer } from 'node:http'
import { setTimeout as pause } from 'node:timers/promises'
export async function fixture() {
  const settings = { mode: 'ok', calls: 0 }
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const { messages } = JSON.parse(body),
      data = JSON.parse(messages[1].content)
    settings.calls++
    if (settings.mode === 'pause') {
      res.writeHead(429, { 'retry-after': '2' })
      res.end()
      return
    }
    if (settings.mode === 'timeout') await pause(1700)
    if (['quota', 'unauthorized', 'recover'].includes(settings.mode)) {
      res.writeHead(settings.mode === 'unauthorized' ? 401 : 429)
      if (settings.mode === 'recover') settings.mode = 'ok'
      res.end()
      return
    }
    if (settings.mode === 'slow') await pause(900)
    if (settings.mode === 'down') {
      res.writeHead(503)
      res.end()
      return
    }
    let reply
    if (data.text)
      reply = { decision: /terrible person|break your legs/i.test(data.text) ? 'block' : 'allow' }
    if (data.question)
      reply = {
        kind: /top/i.test(data.question)
          ? 'top'
          : /run rate/i.test(data.question)
            ? 'rate'
            : /boundar/i.test(data.question)
              ? 'boundaries'
              : /arjun rao/i.test(data.question)
                ? 'player'
                : /score/i.test(data.question)
                  ? 'score'
                  : /over/i.test(data.question)
                    ? 'over'
                    : /last ball/i.test(data.question)
                      ? 'last'
                      : /target/i.test(data.question)
                        ? 'target'
                        : 'unknown',
      }
    if (data.openings) reply = { opening: 0, ending: 0 }
    if (data.candidates) reply = { ids: [0, 1, 2] }
    if (settings.mode === 'invent') reply = { line: 'Rao scores 999999 runs!', answer: 999999 }
    res.end(
      JSON.stringify({
        choices: [
          { message: { content: settings.mode === 'bad' ? 'invalid' : JSON.stringify(reply) } },
        ],
      })
    )
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  process.env.LLM_BASE_URL = 'http://127.0.0.1:' + server.address().port
  return { settings, close: () => server.close() }
}
