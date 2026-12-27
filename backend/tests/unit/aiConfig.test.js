import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { fixture } from '../fixtures/provider.js'

it('checks AI independently while retaining server database validation', async () => {
  const server = await fixture()
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    MATCH_LLM_COMPACT: 'false',
    CHAT_BACKUP_ENABLED: 'false',
    CHAT_BACKUP_BASE_URL: '',
    CHAT_BACKUP_MODEL: '',
    CHAT_BACKUP_API_KEY: '',
    DATABASE_URL: '',
    JWT_SECRET: '',
    CLIENT_ORIGIN: '',
    MATCH_LLM_BASE_URL: '',
    MATCH_LLM_API_KEY: '',
    MATCH_LLM_MODEL: '',
    LLM_MODEL: 'fixture',
    LLM_CHAT_ONLY: 'false',
    LLM_API_KEY: 'fixture',
    LLM_TIMEOUT_MS: '4000',
  }
  const run = (path, ...args) =>
    promisify(execFile)(
      process.execPath,
      [fileURLToPath(new URL(path, import.meta.url)), ...args],
      { env }
    )
  try {
    await expect(run('../../scripts/smoke.js')).rejects.toMatchObject({
      code: 2,
      stderr: expect.stringContaining('UNVERIFIED'),
    })
    await expect(run('../../scripts/smoke.js', '--fixture-test')).resolves.toMatchObject({
      stdout: expect.stringContaining('moderation, commentary, highlights and question parsing'),
    })
    await expect(run('../../scripts/smoke.js', '--fixture-test', '--chat')).resolves.toMatchObject({
      stdout: expect.stringContaining('multilingual chat, emoji and a targeted threat'),
    })
    const before = server.settings.calls
    await expect(
      run('../../scripts/smoke.js', '--fixture-test', '--quick-chat')
    ).resolves.toMatchObject({
      stdout: expect.stringContaining('approved one test message'),
    })
    expect(server.settings.calls - before).toBe(1)
    await expect(run('../../src/config/env.js')).rejects.toMatchObject({
      stderr: expect.stringContaining('DATABASE_URL'),
    })
  } finally {
    server.close()
  }
}, 20000)
