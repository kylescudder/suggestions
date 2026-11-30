import { expect, test } from '@playwright/test'
import { checkpoint } from './evidence'

// A 1x1 PNG. The upload path decodes, checks and re-encodes every photo.
const photo = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64'
)

test('a signed-in member uploads a profile photo and removes it again', async ({
  page
}, info) => {
  await page.goto('/profile')
  await expect(
    page.getByRole('button', { name: 'Sign out', exact: true })
  ).toBeVisible()

  const uploaded = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/profile/avatar') &&
      response.request().method() === 'PUT'
  )
  await page.locator('input[type="file"][accept*="image/png"]').setInputFiles({
    name: 'photo.png',
    mimeType: 'image/png',
    buffer: photo
  })
  expect((await uploaded).status()).toBe(200)
  await expect(page.getByText('Avatar changed successfully')).toBeVisible()
  await expect(page.locator('img[src*="/api/profile/avatar?v="]')).toBeVisible()
  await checkpoint(page, info, 'profile-photo-uploaded')

  await page.getByRole('button', { name: 'Change avatar' }).click()
  await page.getByRole('menuitem', { name: 'Delete avatar' }).click()
  await expect(page.getByText('Avatar deleted successfully')).toBeVisible()
  await expect(page.locator('img[src*="/api/profile/avatar?v="]')).toHaveCount(
    0
  )
  await checkpoint(page, info, 'profile-photo-removed')
})
