import { afterEach, it, expect, vi } from 'vitest'
import { moderate } from '../../src/ai/moderation.js'
import { providerReport } from '../../src/ai/provider.js'

vi.mock('../../src/config/ai.js', () => ({
  aiEnv: {
    LLM_BASE_URL: 'https://first.test/v1',
    LLM_API_KEY: 'first-test',
    LLM_MODEL: 'first',
    MATCH_LLM_BASE_URL: 'https://match.test/v1',
    MATCH_LLM_API_KEY: 'match-test',
    MATCH_LLM_MODEL: 'match',
    CHAT_BACKUP_ENABLED: 'true',
    CHAT_BACKUP_MODEL: 'backup',
    CHAT_BACKUP_API_KEY: 'second-test',
    CHAT_BACKUP_BASE_URL: 'https://second.test/v1',
    LLM_TIMEOUT_MS: 100,
    LLM_CONCURRENCY: 2,
    LLM_CHAT_SLOTS: 1,
  },
}))
const response = (decision) =>
  Response.json({
    choices: [{ message: { content: JSON.stringify({ decision }) } }],
    usage: { prompt_tokens: 100, completion_tokens: 9 },
  })
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
it('recovers with a separately authorized classifier on bad output, timeout and upstream errors', async () => {
  for (const bad of [
    async () => response('maybe'),
    async () => new Response('bad JSON'),
    async () => new Response('', { status: 403 }),
    async () => new Response('', { status: 503 }),
    async () => {
      throw new Error('disconnected')
    },
    async (_, options) =>
      new Promise((_, reject) =>
        options.signal.addEventListener('abort', () => reject(options.signal.reason))
      ),
  ]) {
    const calls = vi.fn().mockImplementationOnce(bad).mockResolvedValueOnce(response('allow'))
    vi.stubGlobal('fetch', calls)
    await moderate('Looks close!')
    expect(
      calls.mock.calls.map(([url, opts]) => [new URL(url).host, opts.headers.Authorization])
    ).toEqual([
      ['first.test', 'Bearer first-test'],
      ['second.test', 'Bearer second-test'],
    ])
  }
  expect((await providerReport()).secondary.features.moderation).toMatchObject({
    meteredCalls: 6,
    inputTokens: 600,
    outputTokens: 54,
  })
})
it('treats a valid block as final, even with backup capacity', async () => {
  const calls = vi.fn().mockResolvedValueOnce(response('block'))
  vi.stubGlobal('fetch', calls)
  await expect(moderate('Review this message')).rejects.toMatchObject({ status: 422 })
  expect(calls).toHaveBeenCalledTimes(1)
})
it('honors an HTTP-date across calls and fails closed on invalid backup output', async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  const calls = vi
    .fn()
    .mockResolvedValueOnce(
      new Response('', {
        status: 429,
        headers: { 'Retry-After': new Date(Date.now() + 60000).toUTCString() },
      })
    )
    .mockResolvedValueOnce(response('block'))
    .mockResolvedValueOnce(response('unknown'))
  vi.stubGlobal('fetch', calls)
  await expect(moderate('First message')).rejects.toMatchObject({ status: 422 })
  await expect(moderate('Next message')).rejects.toMatchObject({ status: 503 })
  expect(calls.mock.calls.map(([url]) => new URL(url).host)).toEqual([
    'first.test',
    'second.test',
    'second.test',
  ])
  expect((await providerReport()).moderation.cooldownSeconds).toBeGreaterThan(55)
})
