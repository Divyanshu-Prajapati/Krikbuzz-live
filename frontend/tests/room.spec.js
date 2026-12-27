import { test, expect } from '@playwright/test'

const route = '/matches/demo/chat'
const api = '/api/matches/demo/chat'
const log = (page) => page.getByRole('log')
const input = (page) => page.getByLabel('Message', { exact: true })
const submit = (page) => page.getByRole('button', { name: 'Send', exact: true })

async function signup(page, name) {
  await page.goto(route)
  await page.getByText('Sign in to chat').click()
  await page.getByText('Create account').click()
  await page.getByLabel('Display name').fill(name)
  await page.getByLabel('Email address').fill(name.toLowerCase().replace(' ', '.') + '@example.org')
  await page.getByLabel('Password', { exact: true }).fill('Registered for this test')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(new RegExp(route + '$'))
  await expect(page.getByText('Connected', { exact: true })).toBeVisible()
  await expect(input(page)).toBeEditable()
}
async function send(page, text) {
  await input(page).fill(text)
  await input(page).press('Enter')
  await expect(input(page)).toHaveValue('')
  await expect(log(page).getByText(text, { exact: true })).toHaveCount(1)
}
test('independent fans, guest history, retry and responsive chat', async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.setTimeout(90000)
  const other = await browser.newPage({ baseURL }),
    guest = await browser.newPage({ baseURL })
  const crashes = []
  for (const tab of [page, other, guest]) tab.on('pageerror', (e) => crashes.push(e.message))
  try {
    await Promise.all([signup(page, 'Ananya Sen'), signup(other, 'Kabir Rao'), guest.goto(route)])
    await expect(guest.getByText('Sign in to chat')).toBeVisible()
    await expect(input(guest)).toHaveCount(0)
    await send(page, 'What a six!')
    await send(other, 'Kya batting kar raha hai bhai!')
    await input(page).fill('Beautiful timing')
    await input(page).press('Shift+Enter')
    await page.getByLabel('Add emoji').click()
    await page.getByRole('button', { name: '🔥', exact: true }).click()
    await expect(input(page)).toHaveValue('Beautiful timing\n🔥')
    await submit(page).click()
    await expect(input(page)).toHaveValue('')
    await expect(input(page)).toBeFocused()
    await send(other, 'India is playing really well.')
    for (const tab of [page, other, guest]) {
      await expect(log(tab).getByText('What a six!', { exact: true })).toHaveCount(1)
      await expect(
        log(tab).getByText('Kya batting kar raha hai bhai!', { exact: true })
      ).toHaveCount(1)
      await expect(log(tab).getByText(/Beautiful timing/)).toHaveCount(1)
      await expect(
        log(tab).getByText('India is playing really well.', { exact: true })
      ).toHaveCount(1)
    }
    await expect(log(guest).getByText('(You)', { exact: false })).toHaveCount(0)
    await expect(log(page).getByText('Ananya Sen (You)')).toHaveCount(2)
    await guest.reload()
    await expect(log(guest).getByText('What a six!')).toHaveCount(1)
    await input(page).fill('terrible person')
    await submit(page).click()
    await expect(page.getByRole('alert')).toContainText('respectful')
    await expect(log(other).getByText('terrible person')).toHaveCount(0)
    // Simulate a lost acknowledgement after the server really saved the message.
    await page.route(
      '**/api/matches/demo/chat',
      async (r) => {
        const response = await r.fetch()
        expect(response.status()).toBe(201)
        await r.abort('connectionfailed')
      },
      { times: 1 }
    )
    await input(page).fill('Great catch!')
    await submit(page).click()
    await expect(page.getByRole('alert')).toContainText('No confirmation')
    await expect(input(page)).toHaveValue('Great catch!')
    await page.getByRole('button', { name: 'Retry', exact: true }).click()
    await expect(input(page)).toHaveValue('')
    await expect(log(other).getByText('Great catch!', { exact: true })).toHaveCount(1)
    await expect(log(page).getByText('Great catch!', { exact: true })).toHaveCount(1)
    for (const width of [1440, 1024, 768, 390, 375, 320]) {
      await page.setViewportSize({ width, height: width >= 768 ? 980 : 844 })
      await input(page).fill('a'.repeat(395))
      await expect(page.getByText('395/400')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await input(page).fill('')
      if (width === 1440 || width === 390) {
        await page.evaluate(() => {
          document.activeElement.blur()
          document.querySelector('[aria-label="Fan chat"]').scrollIntoView({ block: 'center' })
        })
        await page.screenshot({
          path: info.outputPath('chat-' + width + '.png'),
          animations: 'disabled',
        })
      }
    }
    await page.setViewportSize({ width: 390, height: 495 })
    await input(page).focus()
    await input(page).evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const box = await submit(page).boundingBox(),
      tabs = await page.getByRole('navigation', { name: 'Match', exact: true }).boundingBox()
    expect(box.y + box.height).toBeLessThanOrEqual(tabs.y + 1)
    await other.getByLabel('Toggle dark mode').click()
    await expect(other.locator('html')).toHaveAttribute('data-theme', 'dark')
    expect(crashes).toEqual([])
  } finally {
    await other.close()
    await guest.close()
  }
})

test('catch up after 65 missed messages, preserve scroll, load earlier pages and jump to live', async ({
  page,
  context,
  request,
}) => {
  test.setTimeout(100000)
  await signup(page, 'Tara Gill')
  await send(page, 'Returning after a break')
  await context.setOffline(true)
  await expect(page.getByText('Offline', { exact: true })).toBeVisible()
  // Use distinct authenticated accounts so the real rolling limit stays enabled.
  for (let fan = 0; fan < 13; fan++) {
    const account = await request.post('/api/auth/signup', {
      data: {
        email: 'visitor' + fan + '@example.org',
        password: 'test-only-passphrase',
        name: 'Spectator ' + fan,
      },
    })
    expect(account.ok()).toBeTruthy()
    const { token } = await account.json()
    for (let j = 0; j < 5; j++) {
      const res = await request.post(api, {
        headers: { Authorization: 'Bearer ' + token },
        data: { text: 'Missed play ' + (fan * 5 + j) },
      })
      expect(res.status()).toBe(201)
    }
  }
  await context.setOffline(false)
  await expect(log(page).getByText(/^Missed play /)).toHaveCount(65)
  await expect(log(page).getByText('Returning after a break')).toHaveCount(1)
  await page.reload()
  await expect(log(page).locator('article')).toHaveCount(60)
  await expect(input(page)).toBeVisible()
  const first = log(page).getByText('Missed play 5', { exact: true })
  await log(page).evaluate((el) => (el.scrollTop = 0))
  await expect(log(page).getByText('Missed play 0', { exact: true })).toHaveCount(1)
  const offset = await first.evaluate(
    (el) => el.getBoundingClientRect().top - el.closest('[role=log]').getBoundingClientRect().top
  )
  expect(offset).toBeGreaterThan(0)
  expect(offset).toBeLessThan(180)
  const account = await request.post('/api/auth/signup', {
    data: { name: 'Long Name', email: 'late@example.org', password: 'another-test-pass' },
  })
  const { token } = await account.json()
  const res = await request.post(api, {
    headers: { Authorization: 'Bearer ' + token },
    data: { text: 'At the crease' },
  })
  expect(res.status()).toBe(201)
  await page.getByRole('button', { name: /New messages/ }).click()
  await expect(log(page).getByText('At the crease')).toBeInViewport()
})

test('sixth message has a countdown and a successful retry', async ({ page }) => {
  await signup(page, 'Ria Das')
  for (let i = 0; i < 5; i++) await send(page, 'View from the stands ' + i)
  await input(page).fill('One more')
  await submit(page).click()
  await expect(page.getByRole('alert')).toContainText('Try again in')
  await expect(submit(page)).toBeDisabled()
  await input(page).fill('One more!')
  await expect(page.getByRole('alert')).toContainText('Try again in')
  await input(page).fill('One more')
  await expect(page.getByRole('button', { name: 'Retry', exact: true })).toBeEnabled({
    timeout: 13000,
  })
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await expect(log(page).getByText('One more', { exact: true })).toHaveCount(1)
})

test('retains a draft on 503, renews a session on retry and wraps long names and messages', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await signup(page, 'A'.repeat(40))
  const text = 'The skill you showed! ' + '🏏'.repeat(188)
  await input(page).fill(text)
  let attempts = 0
  // Simulate an unavailable moderator and then an expired access token.
  // Refresh and the final persisted submission still use the real application.
  await page.route('**/api/matches/demo/chat', async (route) => {
    if (route.request().method() !== 'POST') return route.continue()
    attempts++
    if (attempts === 1)
      return route.fulfill({
        status: 503,
        json: { code: 'MODERATION_OFFLINE', message: 'Moderation timed out. Try sending again.' },
      })
    if (attempts === 2)
      return route.fulfill({
        status: 401,
        json: { code: 'UNAUTHORIZED', message: 'Please sign in again.' },
      })
    return route.continue()
  })
  await submit(page).click()
  await expect(page.getByRole('alert')).toContainText('Moderation timed out')
  await expect(input(page)).toHaveValue(text)
  await expect(log(page).getByText(text)).toHaveCount(0)
  const refresh = page.waitForResponse(
    (r) => r.url().endsWith('/api/auth/refresh') && r.status() === 200
  )
  await page.getByRole('button', { name: 'Retry', exact: true }).click()
  await refresh
  await expect(input(page)).toHaveValue('')
  await expect(log(page).getByText(text)).toHaveCount(1)
  expect(attempts).toBe(3)
  expect(await log(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})
