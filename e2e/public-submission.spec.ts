import { randomUUID } from 'node:crypto'
import { closeDatabase, suggestionsTitled } from './db'
import { checkpoint } from './evidence'
import { clientHeaders, expect, test } from './fixtures'

// Ideas come from people who are not signed in.
test.use({ storageState: { cookies: [], origins: [] } })
test.afterAll(closeDatabase)

const origin = () => ({ Origin: process.env.E2E_BASE_URL! })

test('a signed-out visitor submits an idea with the keyboard and an admin sees it', async ({
  page,
  browser
}, info) => {
  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Admin' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Admin Dashboard' })
  ).toHaveCount(0)

  const submit = page.getByRole('button', { name: '✨ Share Your Magic ✨' })
  const titleField = page.getByLabel('Your Magical Idea')
  const description = page.getByLabel('Tell us more about your magic')
  await expect(submit).toBeDisabled()
  // Whitespace alone is not an idea.
  await titleField.fill('   ')
  await description.fill('A description without a title.')
  await expect(submit).toBeDisabled()
  await description.fill('   ')
  await titleField.fill('A title without a description')
  await expect(submit).toBeDisabled()

  const title = `A public idea ${info.project.name} ${randomUUID()}`
  await titleField.fill('')
  await titleField.pressSequentially(`  ${title}  `)
  await titleField.press('Tab')
  await expect(description).toBeFocused()
  await page.keyboard.type('Shared without an account.')
  await expect(submit).toBeEnabled()
  // Enter in a text field submits the form.
  await titleField.press('Enter')
  await expect(
    page.getByText('✨ Your magical idea has been captured!')
  ).toBeVisible()
  await expect(titleField).toHaveValue('')
  await expect(description).toHaveValue('')
  await checkpoint(page, info, 'signed-out-idea-captured')

  // Stored once, trimmed, pending and without an author.
  expect(await suggestionsTitled(title)).toEqual([
    expect.objectContaining({
      description: 'Shared without an account.',
      status: 'pending',
      author_name: null,
      author_email: null
    })
  ])

  const admin = await browser.newContext({
    storageState: 'state/e2e/auth.json',
    viewport: info.project.use.viewport,
    extraHTTPHeaders: clientHeaders(info)
  })
  try {
    const adminPage = await admin.newPage()
    await adminPage.goto('/?view=admin')
    await expect(
      adminPage.getByRole('heading', { name: title, exact: true })
    ).toBeVisible()
    await expect(adminPage.getByLabel(`Status for ${title}`)).toHaveValue(
      'pending'
    )
  } finally {
    await admin.close()
  }
})

test('a signed-out visitor cannot open the dashboard or call admin actions', async ({
  page
}, info) => {
  // An idea the visitor knows the id of, created through the public API.
  const title = `An idea to protect ${info.project.name} ${randomUUID()}`
  const created = await page.request.post('/api/trpc/suggestions.create', {
    headers: origin(),
    data: { title, description: 'Its status belongs to admins.' }
  })
  expect(created.status()).toBe(200)
  const { id } = (await created.json()).result.data as { id: number }

  await page.goto('/?view=admin')
  await expect(page.getByLabel('Your Magical Idea')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Admin Dashboard' })
  ).toHaveCount(0)
  await expect(page.locator('select[aria-label^="Status for"]')).toHaveCount(0)
  await checkpoint(page, info, 'signed-out-admin-view-shows-form')

  const list = await page.request.get(
    '/api/trpc/suggestions.list?input=' + encodeURIComponent('{}')
  )
  expect(list.status()).toBe(401)
  expect(await list.text()).not.toContain(title)
  const stats = await page.request.get('/api/trpc/suggestions.stats')
  expect(stats.status()).toBe(401)
  const update = await page.request.post('/api/trpc/suggestions.updateStatus', {
    headers: origin(),
    data: { id, status: 'implemented' }
  })
  expect(update.status()).toBe(401)
  expect(await suggestionsTitled(title)).toEqual([
    expect.objectContaining({ id, status: 'pending' })
  ])

  await page.getByRole('link', { name: 'Admin' }).click()
  await expect(page).toHaveURL(/\/auth\/sign-in/)
  await expect(page.locator('#password')).toBeVisible()
})
