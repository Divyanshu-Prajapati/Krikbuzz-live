import { test, expect } from '@playwright/test'
async function open(page, path = '/') {
  await page.goto(path)
  await expect(page.getByLabel('Live scoreboard')).toBeVisible()
  await expect(page.getByText('Live', { exact: true }).first()).toBeVisible()
}
test('mobile to desktop, keyboard focus, dark mode and match interactions', async ({
  page,
}, info) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await open(page)
  await page.keyboard.press('Tab')
  await expect(page.getByText('Skip to content')).toBeFocused()
  await page.evaluate(() => document.activeElement.blur())
  for (const width of [320, 375, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(page.getByText('Ball by ball')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    if ([390, 1440].includes(width))
      await page.screenshot({ path: info.outputPath(width + '.png') })
  }
  await page.getByRole('button', { name: 'Boundaries' }).click()
  await expect(page.getByRole('button', { name: 'Boundaries' })).toHaveAttribute(
    'aria-pressed',
    'true'
  )
  await page.getByLabel('Toggle dark mode').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('link', { name: 'Scorecard' }).click()
  await expect(page.locator('table')).toHaveCount(2)
  await page.getByRole('link', { name: 'Ask the match' }).click()
  await page.getByText('Who is the top scorer?').click()
  await expect(page.getByText(/Through delivery/)).toBeVisible()
  await page.getByLabel('Question', { exact: true }).fill('Predict the winner')
  await page.getByLabel('Ask', { exact: true }).click()
  await expect(page.getByText(/can’t determine/)).toBeVisible()
  await page.getByRole('link', { name: 'Matches', exact: true }).click()
  await page.getByLabel('Match status').selectOption('complete')
  await expect(page.getByText('No matches with this status.')).toBeVisible()
  await page.goto('/unknown-route')
  await expect(page.getByText('Page not found')).toBeVisible()
  expect(errors).toEqual([])
})
test('signup returns to Predict, simultaneous tabs see new ranks and escaped chat, profile logout', async ({
  page,
  context,
}) => {
  await open(page, '/matches/demo/predict')
  await page.getByText('Sign in to predict').click()
  await page.getByText('Create account').click()
  await page.getByLabel('Display name').fill('Maya Rao')
  await page.getByLabel('Email address').fill('maya@example.org')
  await page.getByLabel('Password', { exact: true }).fill('A real long phrase')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/predict$/)
  const other = await context.newPage()
  await open(other, '/matches/demo/leaderboard')
  await expect(other.getByLabel('Profile')).toBeVisible()
  // Submit early in a live over. The API race test separately exercises the first-wide cutoff.
  await expect
    .poll(
      async () => {
        const m = await (await page.request.get('/api/matches/demo')).json()
        const card = m.state.cards.at(-1)
        return (
          !card.ended &&
          card.legalBalls % 6 >= 1 &&
          card.legalBalls % 6 <= 3 &&
          Number(await page.getByLabel('Live scoreboard').getAttribute('data-seq')) === m.lastSeq
        )
      },
      { timeout: 16000 }
    )
    .toBe(true)
  await page.getByRole('button', { name: '6-10', exact: true }).click()
  await page.getByText('Lock prediction').click()
  await expect(page.getByText('Your pick is in', { exact: false })).toBeVisible()
  await expect(other.getByText(/Your rank #1/)).toBeVisible({ timeout: 23000 })
  await page.getByRole('link', { name: 'Fan chat' }).click()
  await page.getByLabel('Message', { exact: true }).fill('Nice <b>shot</b>')
  await page.getByRole('link', { name: 'Scorecard' }).click()
  await page.getByRole('link', { name: 'Fan chat' }).click()
  await expect(page.getByLabel('Message', { exact: true })).toHaveValue('Nice <b>shot</b>')
  await page.getByLabel('Send', { exact: true }).click()
  await expect(other.getByText('Nice <b>shot</b>')).toHaveCount(1)
  await page.getByLabel('Message', { exact: true }).fill('terrible person')
  await page.getByLabel('Send', { exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('respectful')
  await page.getByLabel('Profile').click()
  await page.getByText('Sign out').click()
  await expect(page).toHaveURL(/login$/)
})
test('offline reload restores public scorecard then replays without a gap', async ({
  page,
  context,
}) => {
  await open(page, '/matches/demo/scorecard')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  const start = Number(await page.locator('[data-seq]').getAttribute('data-seq'))
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('table')).toHaveCount(2)
  await expect(page.getByText(/Offline ·/)).toBeVisible()
  expect(Number(await page.locator('[data-seq]').getAttribute('data-seq'))).toBeGreaterThanOrEqual(
    start
  )
  await page.waitForTimeout(3200)
  await context.setOffline(false)
  await expect
    .poll(async () => Number(await page.locator('[data-seq]').getAttribute('data-seq')))
    .toBeGreaterThan(start + 2)
})
test('dictation permission errors leave typed questions available', async ({ page }) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        this.onerror({ error: 'not-allowed' })
        setTimeout(() => this.onend(), 0)
      }
      abort() {}
    }
  })
  await open(page, '/matches/demo/ask')
  await page.getByLabel('Dictate question').click()
  await expect(page.getByRole('alert')).toContainText('microphone')
  await expect(page.getByLabel('Question', { exact: true })).toBeEditable()
})
test('editable voice transcript and mobile landscape', async ({ page }) => {
  await page.addInitScript(() => {
    window.SpeechRecognition = class {
      start() {
        this.onresult({ results: [[{ transcript: 'Who is the top scorer?' }]] })
        setTimeout(() => this.onend(), 0)
      }
      abort() {}
    }
  })
  await page.setViewportSize({ width: 844, height: 390 })
  await open(page, '/matches/demo/ask')
  await page.getByLabel('Dictate question').click()
  const input = page.getByLabel('Question', { exact: true })
  await expect(input).toHaveValue('Who is the top scorer?')
  await input.fill('How many boundaries?')
  await page.getByLabel('Ask', { exact: true }).click()
  await expect(page.getByText(/fours and/)).toBeVisible()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/matches/unknown/live')
  await expect(page.getByText('Return to live demo')).toBeVisible()
})
