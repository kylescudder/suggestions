import { randomUUID } from 'node:crypto'
import {
  closeDatabase,
  database,
  deleteSuggestion,
  failWrites,
  suggestionsTitled
} from './db'
import { checkpoint } from './evidence'
import { clientHeaders, expect, test } from './fixtures'

// Failures come from the real database: a temporary trigger refuses one row's
// write, so the real server answers the real request with an error. The app's
// own API is never replaced.
test.afterAll(closeDatabase)

test('a failed submission keeps the draft and a retry saves it exactly once', async ({
  page
}, info) => {
  const title = `A retried idea ${info.project.name} ${randomUUID()}`
  const release = await failWrites({ insertTitle: title })
  try {
    await page.goto('/')
    const titleField = page.getByLabel('Your Magical Idea')
    const description = page.getByLabel('Tell us more about your magic')
    const name = page.getByLabel('Your name (optional)')
    const email = page.getByLabel('Your email (optional)')
    await titleField.fill(title)
    await description.fill('Saved on the second attempt.')
    await name.fill('Retry Tester')
    await email.fill('retry@example.test')
    const submit = page.getByRole('button', { name: '✨ Share Your Magic ✨' })
    await submit.click()

    await expect(
      page.getByText('Oops! The magic failed. Please try again.')
    ).toBeVisible()
    await expect(titleField).toHaveValue(title)
    await expect(description).toHaveValue('Saved on the second attempt.')
    await expect(name).toHaveValue('Retry Tester')
    await expect(email).toHaveValue('retry@example.test')
    await expect(submit).toBeEnabled()
    expect(await suggestionsTitled(title)).toEqual([])
    await checkpoint(page, info, 'submission-failed-draft-kept')

    await release()
    await submit.click()
    await expect(
      page.getByText('✨ Your magical idea has been captured!')
    ).toBeVisible()
    await expect(titleField).toHaveValue('')
    expect(await suggestionsTitled(title)).toEqual([
      expect.objectContaining({
        status: 'pending',
        author_name: 'Retry Tester',
        author_email: 'retry@example.test'
      })
    ])
    await checkpoint(page, info, 'submission-retried-and-saved')
  } finally {
    await release()
  }
})

test('a failed status change keeps the stored status and a retry persists', async ({
  page
}, info) => {
  const title = `A status retry ${info.project.name} ${randomUUID()}`
  const created = await page.request.post('/api/trpc/suggestions.create', {
    headers: { Origin: process.env.E2E_BASE_URL! },
    data: { title, description: 'Its first status change fails.' }
  })
  expect(created.status()).toBe(200)
  const { id } = (await created.json()).result.data as { id: number }
  const release = await failWrites({ updateId: id })
  try {
    await page.goto('/?view=admin')
    const status = page.getByLabel(`Status for ${title}`)
    await expect(status).toHaveValue('pending')
    await status.selectOption('implemented')
    await expect(page.getByText('Failed to update status')).toBeVisible()
    await expect(status).toHaveValue('pending')
    expect(await suggestionsTitled(title)).toEqual([
      expect.objectContaining({ id, status: 'pending' })
    ])
    await checkpoint(page, info, 'status-change-failed')

    await release()
    await status.selectOption('implemented')
    await expect(page.getByText('Status updated successfully!')).toBeVisible()
    await expect(status).toHaveValue('implemented')
    await page.reload()
    await expect(page.getByLabel(`Status for ${title}`)).toHaveValue(
      'implemented'
    )
    expect(await suggestionsTitled(title)).toEqual([
      expect.objectContaining({ id, status: 'implemented' })
    ])
    await checkpoint(page, info, 'status-change-retried-after-reload')
  } finally {
    await release()
  }
})

test('an admin sees an empty state for a status with no ideas', async ({
  page
}, info) => {
  // No browser test rejects an idea, so the rejected list starts empty.
  const [{ count }] = await database()<{ count: number }[]>`
    SELECT count(*)::int AS count FROM suggestions WHERE status = 'rejected'`
  expect(count, 'a browser test must not reject ideas').toBe(0)

  await page.goto('/?view=admin')
  await page.getByRole('button', { name: /\bRejected$/ }).click()
  await expect(page.getByText('Showing rejected suggestions')).toBeVisible()
  await expect(page.getByText('No magical ideas yet!')).toBeVisible()
  await expect(page.locator('select[aria-label^="Status for"]')).toHaveCount(0)
  await checkpoint(page, info, 'rejected-filter-empty-state')
})

test('a rate-limited sign-in check offers a retry instead of hanging', async ({
  page,
  context
}, info) => {
  // Use up this test's own session-check budget on the real server, as a
  // client that reloads too often would.
  let limited = false
  for (let i = 0; i < 80 && !limited; i++)
    limited = (await page.request.get('/api/auth/get-session')).status() === 429
  expect(limited, 'the session check is rate limited').toBe(true)

  await page.goto('/profile')
  await expect(page.getByRole('alert')).toContainText(
    "We couldn't check your sign-in"
  )
  // Still signed in, so it must not send the member to the sign-in page.
  await expect(page).toHaveURL(/\/profile$/)
  await checkpoint(page, info, 'sign-in-check-rate-limited')

  // A new client address has a fresh budget, standing in for the limit's
  // window passing.
  await context.setExtraHTTPHeaders(clientHeaders(info, 'after-limit'))
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(
    page.getByRole('button', { name: 'Sign out', exact: true })
  ).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('changing the status of an idea removed meanwhile says so and drops it', async ({
  page
}, info) => {
  const title = `A removed idea ${info.project.name} ${randomUUID()}`
  const created = await page.request.post('/api/trpc/suggestions.create', {
    headers: { Origin: process.env.E2E_BASE_URL! },
    data: { title, description: 'Removed while the dashboard is open.' }
  })
  expect(created.status()).toBe(200)
  const { id } = (await created.json()).result.data as { id: number }

  await page.goto('/?view=admin')
  const status = page.getByLabel(`Status for ${title}`)
  await expect(status).toHaveValue('pending')
  await deleteSuggestion(id)
  await status.selectOption('reviewed')
  await expect(page.getByText('This idea no longer exists.')).toBeVisible()
  await expect(page.getByRole('heading', { name: title })).toHaveCount(0)
  expect(await suggestionsTitled(title)).toEqual([])
  await checkpoint(page, info, 'removed-idea-status-change')
})
