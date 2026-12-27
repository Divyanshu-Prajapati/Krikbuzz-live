import { test, expect } from '@playwright/test'

test('provider cooldown keeps a draft and restores Retry once the timer expires', async ({
  page,
}) => {
  await page.goto('/matches/demo/chat')
  await page.getByText('Sign in to chat').click()
  await page.getByText('Create account').click()
  await page.getByLabel('Display name').fill('Simran')
  await page.getByLabel('Email address').fill('simran@example.test')
  await page.getByLabel('Password', { exact: true }).fill('Only for local testing')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('Connected', { exact: true })).toBeVisible()
  const field = page.getByLabel('Message', { exact: true })
  const send = page.getByRole('button', { name: 'Send', exact: true })
  let paused = true
  await page.route('**/api/matches/demo/chat', async (route) => {
    if (route.request().method() !== 'POST' || !paused) return route.continue()
    paused = false
    return route.fulfill({
      status: 503,
      json: {
        code: 'MODERATION_OFFLINE',
        message: 'Moderation has reached its provider limit.',
        retryAfter: 2,
      },
    })
  })
  await field.fill('Fine shot by the opener!')
  await send.click()
  await expect(page.getByRole('alert')).toContainText('provider limit. Try again in')
  await expect(send).toBeDisabled()
  await expect(field).toHaveValue('Fine shot by the opener!')
  const retry = page.getByRole('button', { name: 'Retry', exact: true })
  await expect(retry).toBeEnabled()
  await retry.click()
  await expect(field).toHaveValue('')
  await expect(page.getByRole('log').getByText('Fine shot by the opener!')).toHaveCount(1)
})
