import { samples } from './chatSamples.js'
import WebSocket from 'ws'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

const endpoint = '/api/matches/demo/chat'
function client(port) {
  const ws = new WebSocket('ws://127.0.0.1:' + port + '/ws?matchId=demo&since=0')
  const stream = { ws, chat: [], balls: [], ready: false }
  ws.on('message', (raw) => {
    const received = Date.now()
    const msg = JSON.parse(raw)
    if (msg.type === 'ready') stream.ready = true
    if (msg.type === 'ball') stream.balls.push(msg.seq)
    if (msg.type === 'chat') stream.chat.push({ msg, received })
  })
  return stream
}
async function post(port, path, data, token) {
  return fetch('http://127.0.0.1:' + port + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(data),
  })
}
export async function verifyChat(ports, until) {
  const clients = Array.from({ length: 50 }, (_, i) => client(ports[i % 2]))
  try {
    await until(() => clients.every((c) => c.ready))
    const tokens = await Promise.all(
      ports.map(async (port, i) => {
        const result = await post(port, '/api/auth/signup', {
          name: 'Fan ' + i,
          email: 'cluster' + i + '@example.org',
          password: 'test-only-long-pass',
        })
        assert(result.ok)
        return (await result.json()).token
      })
    )
    const initial = clients[0].balls.at(-1)
    // The same account uses both gateways. Its sixth submission must fail everywhere.
    const messages = []
    for (let i = 0; i < samples.length; i += 2) {
      const pair = await Promise.all(
        [0, 1].map(async (j) => {
          // Race the last available slot for one fan on two processes.
          // Either request may win, but exactly one row may be published.
          if (j === 0 && i === samples.length - 2) {
            const race = await Promise.all(
              ports.map((port) => post(port, endpoint, { text: samples[i] }, tokens[j]))
            )
            assert.deepEqual(race.map((r) => r.status).sort(), [201, 429])
            assert(Number(race.find((r) => r.status === 429).headers.get('retry-after')) > 0)
            console.log('Chat: concurrent requests across gateways shared the fifth slot.')
            return race.find((r) => r.status === 201).json()
          }
          const response = await post(
            ports[(i / 2 + j) % 2],
            endpoint,
            { text: samples[i + j] },
            tokens[j]
          )
          assert.equal(response.status, 201)
          return response.json()
        })
      )
      messages.push(...pair)
      await wait(165)
    }
    const extra = await post(ports[1], endpoint, { text: 'Sixth request' }, tokens[0])
    assert.equal(extra.status, 429)
    assert(Number(extra.headers.get('retry-after')) > 0)
    await until(() => clients.every((c) => c.chat.length >= 10 && c.balls.at(-1) > initial))
    const expected = messages.sort((a, b) => Number(a.id) - Number(b.id))
    const times = []
    for (const c of clients) {
      assert.deepEqual(
        c.chat.map((e) => e.msg.message),
        expected
      )
      for (const { msg, received } of c.chat) {
        assert.equal(msg.matchId, 'demo')
        assert.equal(msg.seq, undefined)
        times.push(received - Date.parse(msg.message.createdAt))
      }
      c.balls.forEach((seq, i) => assert.equal(seq, i + 1))
    }
    const max = Math.max(...times)
    console.log(
      'Chat: 50 clients,',
      times.length,
      'receipts, max',
      max,
      'ms from PostgreSQL timestamp. No gaps, duplicates or misordering. Ball feed progressed.'
    )
    assert(max < 1000 && Math.min(...times) >= 0)
    return expected
  } finally {
    for (const c of clients) c.ws.terminate()
  }
}

export async function verifyPersisted(port, expected) {
  const page = await (await fetch('http://127.0.0.1:' + port + endpoint)).json()
  assert.deepEqual(page.messages, expected)
  console.log('Chat: all', expected.length, 'messages recovered from restarted server.')
}
