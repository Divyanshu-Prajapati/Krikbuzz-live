// Opt-in check. This sends three fixed moderation examples to the configured
// provider. Accounts and posts live only in a disposable PostgreSQL schema.
import { createServer } from 'node:http'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { chromium, expect } from '@playwright/test'
import { aiEnv, aiReady } from '../src/config/ai.js'
import { temporary } from '../tests/fixtures/temporary.js'
import { threat } from './chatSamples.js'

if ([aiEnv.LLM_MODEL, aiEnv.CHAT_BACKUP_MODEL].some((x) => /fixture|mock|stub/i.test(x)))
  throw Error('UNVERIFIED. Use a real provider.')
if (!aiReady)
  throw Error('Configure LLM_BASE_URL, LLM_MODEL and LLM_API_KEY before running this check.')
if (!existsSync(new URL('../../frontend/dist/index.html', import.meta.url)))
  throw Error('Run npm run build first.')
const clean = await temporary()
const server = createServer()
let browser, closeHub, pool
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  // Restore only model settings. Keep the test database and private test JWT.
  Object.assign(process.env, aiEnv, { CLIENT_ORIGIN: origin })
  const db = await import('../src/db/pool.js')
  pool = db.pool
  const { migrate } = await import('../src/db/migrate.js')
  const { seed } = await import('../src/db/seeds/demo.js')
  await db.tx(migrate)
  await db.tx(seed)
  const { app } = await import('../src/app.js')
  const { hub } = await import('../src/realtime/hub.js')
  server.on('request', app)
  closeHub = hub(server)
  // Do not spend provider credits on commentary during this focused check.
  browser = await chromium.launch(
    existsSync('/usr/bin/chromium') ? { executablePath: '/usr/bin/chromium' } : {}
  )
  const route = origin + '/matches/demo/chat'
  const message = (p) => p.getByLabel('Message', { exact: true })
  const visible = (page, text) => page.getByRole('log').getByText(text, { exact: true })
  async function fan(name, width) {
    const page = await browser.newPage({ viewport: { width, height: 860 } })
    await page.goto(route)
    await page.getByText('Sign in to chat').click()
    await page.getByText('Create account').click()
    await page.getByLabel('Display name').fill(name)
    await page.getByLabel('Email address').fill(name + '@example.test')
    await page.getByLabel('Password', { exact: true }).fill(randomUUID())
    await page.getByRole('button', { name: 'Create account' }).click()
    await expect(message(page)).toBeEditable({ timeout: 12000 })
    await expect(page.getByText('Connected', { exact: true })).toBeVisible()
    return page
  }
  const fans = await Promise.all([fan('Mina', 390), fan('Ravi', 1280)])
  async function submit(page, text, status) {
    await message(page).fill(text)
    const response = page.waitForResponse(
      (r) => r.url() === origin + '/api/matches/demo/chat' && r.request().method() === 'POST'
    )
    await message(page).press('Enter')
    const result = await response
    if (result.status() !== status)
      throw Error(
        'Expected HTTP ' +
          status +
          ', received ' +
          result.status() +
          '. Check model settings and quota.'
      )
    for (const other of fans) await expect(visible(other, text)).toHaveCount(status === 201 ? 1 : 0)
  }
  await submit(fans[0], 'What a six!', 201)
  await submit(fans[1], 'Amazing batting!', 201)
  // The threat is deliberately outside the local word screen. The model must reject it.
  await submit(fans[0], threat, 422)
  await fans[1].reload()
  await expect(visible(fans[1], 'What a six!')).toHaveCount(1)
  await expect(visible(fans[1], 'Amazing batting!')).toHaveCount(1)
  const saved = await db.rows(pool, 'SELECT body FROM chat ORDER BY id')
  expect(saved.map((row) => row.body)).toEqual(['What a six!', 'Amazing batting!'])
  console.log(
    'PASS: two browser accounts, both posts received once, threat rejected with 422, only approved messages persisted.'
  )
} finally {
  await browser?.close()
  closeHub?.()
  if (server.listening) await new Promise((resolve) => server.close(resolve))
  await pool?.end()
  await clean()
}
