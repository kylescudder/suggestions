import { expect, test } from '@playwright/test'
import { checkpoint } from './evidence'

test('a signed-in admin at an unknown address sees the not-found page and returns home', async ({
  page
}, testInfo) => {
  const response = await page.goto('/no-such-page')
  expect(response?.status()).toBe(404)
  await expect(
    page.getByRole('heading', { name: "This page doesn't exist" })
  ).toBeVisible()
  await checkpoint(page, testInfo, 'not-found-page')

  await page.getByRole('link', { name: 'Back to Suggestions' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(
    page.getByRole('heading', { name: 'Share Your Spark of Magic!' })
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Admin Dashboard', exact: true })
  ).toBeVisible()
})
