import { it, vi, expect } from 'vitest'
import { moderate } from '../../src/ai/moderation.js'
import { commentary } from '../../src/ai/commentary.js'
import { providerReport } from '../../src/ai/provider.js'

vi.mock('../../src/config/ai.js', () => ({
  aiEnv: {
    LLM_MODEL: 'example',
    LLM_API_KEY: 'only-a-test',
    LLM_BASE_URL: 'https://shared.test/v1',
    LLM_CHAT_ONLY: 'false',
    LLM_CONCURRENCY: 3,
    LLM_TIMEOUT_MS: 1000,
  },
}))
it('reproduces the shared 10 RPM quota collision before either fan posts', async () => {
  const upstream = vi.fn(async () => {
    if (upstream.mock.calls.length > 10)
      return new Response('', { status: 429, headers: { 'Retry-After': '60' } })
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ opening: 0, ending: 0 }) } }],
    })
  })
  vi.stubGlobal('fetch', upstream)
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    const b = { batter: 'Arjun Rao', bowler: 'Ravi Gill', batRuns: 4, totalRuns: 4, wicket: false }
    for (let i = 0; i < 10; i++) expect(await commentary(b)).toContain('four')
    await expect(commentary(b)).rejects.toMatchObject({ reason: 'quota' })
    for (const text of ['Great shot!', 'Good over!'])
      await expect(moderate(text)).rejects.toMatchObject({
        status: 503,
        code: 'MODERATION_OFFLINE',
      })
    expect(upstream).toHaveBeenCalledTimes(11)
    expect((await providerReport()).topology.shared).toBe(true)
  } finally {
    warning.mockRestore()
    vi.unstubAllGlobals()
  }
})
