import { randomUUID } from 'node:crypto'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { checkpoint } from './evidence'

// The filtered list keeps the previous list on screen while it reloads, so a
// filter is only confirmed once every idea shown carries the chosen status.
async function expectOnlyStatus(page: Page, status: string) {
  await expect
    .poll(() =>
      page
        .locator('select[aria-label^="Status for"]')
        .evaluateAll(
          (selects, wanted) =>
            selects.length > 0 &&
            selects.every((s) => (s as HTMLSelectElement).value === wanted),
          status
        )
    )
    .toBe(true)
}

test('an admin changes an idea status and the filtered list follows', async ({
  page
}, info) => {
  await page.goto('/')
  const title = `A status workflow ${info.project.name} ${randomUUID()}`
  await page.getByLabel('Your Magical Idea').fill(title)
  await page
    .getByLabel('Tell us more about your magic')
    .fill('A permanent test of changing an idea status in the dashboard.')
  await page.getByRole('button', { name: '✨ Share Your Magic ✨' }).click()
  await expect(
    page.getByText('✨ Your magical idea has been captured!')
  ).toBeVisible()

  await page
    .getByRole('button', { name: 'Admin Dashboard', exact: true })
    .click()
  const status = page.getByLabel(`Status for ${title}`)
  await expect(status).toHaveValue('pending')
  await checkpoint(page, info, 'dashboard-idea-pending')
  await status.selectOption('reviewed')
  await expect(page.getByText('Status updated successfully!')).toBeVisible()
  await expect(status).toHaveValue('reviewed')
  await checkpoint(page, info, 'status-changed-to-reviewed')

  // Filtering to pending must drop the reviewed idea from the list.
  await page.getByRole('button', { name: /\bPending$/ }).click()
  await expect(page.getByText(/Showing pending suggestions/)).toBeVisible()
  await expectOnlyStatus(page, 'pending')
  await expect(
    page.getByRole('heading', { name: title, exact: true })
  ).toHaveCount(0)
  await checkpoint(page, info, 'pending-filter-hides-reviewed-idea')

  // After a reload the stored status and the reviewed filter still agree.
  await page.reload()
  await page
    .getByRole('button', { name: 'Admin Dashboard', exact: true })
    .click()
  await page.getByRole('button', { name: /\bReviewed$/ }).click()
  await expect(page.getByText(/Showing reviewed suggestions/)).toBeVisible()
  await expectOnlyStatus(page, 'reviewed')
  await expect(page.getByLabel(`Status for ${title}`)).toHaveValue('reviewed')
  await checkpoint(page, info, 'reviewed-filter-after-reload')
})

test('the status filters can be used with the keyboard', async ({
  page
}, info) => {
  const title = `A keyboard filter ${info.project.name} ${randomUUID()}`
  const created = await page.request.post('/api/trpc/suggestions.create', {
    headers: { Origin: process.env.E2E_BASE_URL! },
    data: { title, description: 'Found with the keyboard.' }
  })
  expect(created.status()).toBe(200)

  await page.goto('/?view=admin')
  const pending = page.getByRole('button', { name: /\bPending$/ })
  const all = page.getByRole('button', { name: /\bAll Ideas$/ })
  await expect(all).toHaveAttribute('aria-pressed', 'true')
  await expect(pending).toHaveAttribute('aria-pressed', 'false')

  await pending.focus()
  await page.keyboard.press('Enter')
  await expect(pending).toHaveAttribute('aria-pressed', 'true')
  await expect(all).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText(/Showing pending suggestions/)).toBeVisible()
  await expectOnlyStatus(page, 'pending')
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  // The highlight fades between filters; capture it once it has settled.
  await page
    .locator('button[aria-pressed]')
    .evaluateAll((buttons) =>
      Promise.all(
        buttons.flatMap((b) => b.getAnimations()).map((a) => a.finished)
      )
    )
  await checkpoint(page, info, 'pending-filter-chosen-by-keyboard')

  await all.focus()
  await page.keyboard.press('Space')
  await expect(all).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/Showing all suggestions/)).toBeVisible()
})
