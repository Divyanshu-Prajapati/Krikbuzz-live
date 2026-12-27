import { expect, it, vi } from 'vitest'
import { z } from 'zod'
import { model } from '../../src/ai/provider.js'
import { moderate } from '../../src/ai/moderation.js'

vi.mock('../../src/config/ai.js', () => ({
  aiReady: true,
  aiEnv: {
    LLM_BASE_URL: 'https://moderation.test/v1',
    LLM_API_KEY: 'chat-test',
    LLM_MODEL: 'chat',
    LLM_TIMEOUT_MS: 1500,
    LLM_CONCURRENCY: 2,
    MATCH_LLM_BASE_URL: 'https://scores.test/v1',
    MATCH_LLM_API_KEY: 'scores-test',
    MATCH_LLM_MODEL: 'scores',
  },
}))

it('keeps chat active when a separate match provider runs out of quota', async () => {
  const requests = []
  vi.stubGlobal('fetch', async (url, options) => {
    const { model: id } = JSON.parse(options.body)
    requests.push([url, options.headers.Authorization, id])
    if (id === 'scores') return new Response('', { status: 429, headers: { 'Retry-After': '30' } })
    return Response.json({ choices: [{ message: { content: '{"decision":"allow"}' } }] })
  })
  try {
    // A failed commentary request also pauses Ask on that same endpoint.
    await expect(model('commentary', {}, z.object({}), true)).rejects.toMatchObject({
      reason: 'quota',
    })
    await expect(model('ask', {}, z.object({}))).rejects.toMatchObject({ reason: 'quota' })
    await moderate('Good over!')
    expect(requests).toEqual([
      ['https://scores.test/v1/chat/completions', 'Bearer scores-test', 'scores'],
      ['https://moderation.test/v1/chat/completions', 'Bearer chat-test', 'chat'],
    ])
  } finally {
    vi.unstubAllGlobals()
  }
})
