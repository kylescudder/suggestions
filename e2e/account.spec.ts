import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import { checkpoint } from './evidence'
test('a signed-in profile remains available after reload', async ({
  page
}, testInfo) => {
  await page.goto('/profile')
  await expect(
    page.getByRole('button', { name: 'Sign out', exact: true })
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Sign out', exact: true })
  ).toBeVisible()
  await checkpoint(page, testInfo, 'profile-after-reload')
})
test('a signed-out visitor must sign in to open their profile', async ({
  browser
}, testInfo) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: testInfo.project.use.viewport
  })
  try {
    const page = await context.newPage()
    await page.goto(process.env.E2E_BASE_URL + '/profile')
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    await expect(page.locator('#password')).toBeVisible()
    await checkpoint(page, testInfo, 'signed-out-redirected-to-sign-in')
  } finally {
    await context.close()
  }
})

test('an address that is no longer allowed cannot sign in, even with the right password', async ({
  browser
}, testInfo) => {
  const context = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: testInfo.project.use.viewport
  })
  try {
    const page = await context.newPage()
    await page.goto(
      process.env.E2E_BASE_URL + '/auth/sign-in?redirectTo=%2Fprofile'
    )
    await page.locator('#email').fill(process.env.E2E_OUTSIDER_USERNAME!)
    await page.locator('#password').fill(process.env.E2E_OUTSIDER_PASSWORD!)
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(
      page.getByText('This account does not have access.')
    ).toBeVisible()
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    expect(
      (await context.cookies()).some((c) => c.name.includes('session_token'))
    ).toBe(false)
    await checkpoint(page, testInfo, 'outsider-sign-in-refused')
    const profile = await page.request.get(
      process.env.E2E_BASE_URL + '/api/profile'
    )
    expect(profile.status()).toBe(401)
    await page.goto(process.env.E2E_BASE_URL + '/profile')
    await expect(page).toHaveURL(/\/auth\/sign-in/)
  } finally {
    await context.close()
  }
})

test('an idea is saved and appears in the admin dashboard after reload', async ({
  page
}, info) => {
  await page.goto('/')
  const submit = page.getByRole('button', { name: '✨ Share Your Magic ✨' })
  await expect(submit).toBeDisabled()
  const title = `A quiet workspace ${info.project.name} ${randomUUID()}`
  await page.getByLabel('Your Magical Idea').fill(title)
  await page
    .getByLabel('Tell us more about your magic')
    .fill('A permanent test of saving and reviewing ideas.')
  await submit.click()
  await expect(
    page.getByText('✨ Your magical idea has been captured!')
  ).toBeVisible()
  await checkpoint(page, info, 'idea-captured')
  await page
    .getByRole('button', { name: 'Admin Dashboard', exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: title, exact: true })
  ).toBeVisible()
  await page.goto('/?view=admin')
  await expect(
    page.getByRole('button', { name: 'Public View', exact: true })
  ).toBeVisible()
  await page.reload()
  await expect(
    page.getByRole('heading', { name: title, exact: true })
  ).toBeVisible()
  await page.screenshot({ path: info.outputPath('ideas.png'), fullPage: true })
  await checkpoint(page, info, 'idea-listed-after-reload')
})
