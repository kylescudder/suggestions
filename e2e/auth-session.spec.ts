import { randomUUID } from 'node:crypto'
import {
  request as apiRequest,
  type Browser,
  type BrowserContext,
  type Page,
  type TestInfo
} from '@playwright/test'
import {
  closeDatabase,
  expireSessions,
  setEmailVerified,
  suggestionsTitled
} from './db'
import { checkpoint } from './evidence'
import { clientHeaders, enterPassword, expect, test } from './fixtures'

// Runs once, in the `auth` project, after the desktop and mobile projects:
// password sign-in allows 5 attempts a minute, and the last test signs the
// shared admin out. Every other test starts from a fresh, signed-out context.
test.afterAll(closeDatabase)

const base = () => process.env.E2E_BASE_URL!
const member = () => process.env.E2E_MEMBER_USERNAME!

async function signedOutContext(browser: Browser, info: TestInfo) {
  return browser.newContext({
    storageState: { cookies: [], origins: [] },
    viewport: info.project.use.viewport,
    extraHTTPHeaders: clientHeaders(info)
  })
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto(base() + '/auth/sign-in?redirectTo=%2Fprofile')
  await page.locator('#email').fill(email)
  await enterPassword(page, password)
  await page.getByRole('button', { name: 'Sign In', exact: true }).click()
}

async function hasSessionCookie(context: BrowserContext) {
  return (await context.cookies()).some((c) => c.name.includes('session_token'))
}

test('an address that is no longer allowed cannot sign in, even with the right password', async ({
  browser
}, testInfo) => {
  const context = await signedOutContext(browser, testInfo)
  try {
    const page = await context.newPage()
    await signIn(
      page,
      process.env.E2E_OUTSIDER_USERNAME!,
      process.env.E2E_OUTSIDER_PASSWORD!
    )
    await expect(
      page.getByText('This account does not have access.')
    ).toBeVisible()
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    expect(await hasSessionCookie(context)).toBe(false)
    await checkpoint(page, testInfo, 'outsider-sign-in-refused')
    const profile = await page.request.get(base() + '/api/profile')
    expect(profile.status()).toBe(401)
    await page.goto(base() + '/profile')
    await expect(page).toHaveURL(/\/auth\/sign-in/)
  } finally {
    await context.close()
  }
})

test('a wrong password is rejected without starting a session', async ({
  browser
}, info) => {
  const context = await signedOutContext(browser, info)
  try {
    const page = await context.newPage()
    await signIn(page, member(), `wrong-${randomUUID()}`)
    await expect(page.getByText('Invalid email or password')).toBeVisible()
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    await expect(page.locator('#password')).toBeVisible()
    expect(await hasSessionCookie(context)).toBe(false)
    await checkpoint(page, info, 'wrong-password-rejected')
    expect((await page.request.get(base() + '/api/profile')).status()).toBe(401)
    await page.goto(base() + '/profile')
    await expect(page).toHaveURL(/\/auth\/sign-in/)
  } finally {
    await context.close()
  }
})

test('a member session persists, loses admin access when revoked, and ends when it expires', async ({
  browser
}, info) => {
  const context = await signedOutContext(browser, info)
  try {
    const page = await context.newPage()
    await signIn(page, member(), process.env.E2E_MEMBER_PASSWORD!)
    // Sign-in returns to the page that asked for it.
    await expect(page).toHaveURL(base() + '/profile')
    const signOut = page.getByRole('button', { name: 'Sign out', exact: true })
    await expect(signOut).toBeVisible()

    // The session survives a reload and is shared with a new tab.
    await page.reload()
    await expect(signOut).toBeVisible()
    const tab = await context.newPage()
    await tab.goto(base() + '/?view=admin')
    await expect(
      tab.getByRole('heading', { name: 'Admin Dashboard' })
    ).toBeVisible()
    await tab.close()

    // An idea whose status the member will try to change.
    const title = `A guarded idea ${randomUUID()}`
    const created = await page.request.post(
      base() + '/api/trpc/suggestions.create',
      {
        headers: { Origin: base() },
        data: { title, description: 'Only current admins may change it.' }
      }
    )
    expect(created.status()).toBe(200)
    const { id } = (await created.json()).result.data as { id: number }

    // Access is checked on every request, so revoking it takes effect on a
    // session that is still signed in.
    await setEmailVerified(member(), false)
    try {
      await page.goto(base() + '/?view=admin')
      // The dashboard's queries retry a refused request three times with
      // backoff (about 7 seconds) before showing the refusal.
      await expect(
        page.getByText("Your account doesn't have admin access.")
      ).toBeVisible({ timeout: 15_000 })
      await expect(page.getByLabel(`Status for ${title}`)).toHaveCount(0)
      await checkpoint(page, info, 'revoked-admin-denied')
      const update = await page.request.post(
        base() + '/api/trpc/suggestions.updateStatus',
        {
          headers: { Origin: base() },
          data: { id, status: 'implemented' }
        }
      )
      expect(update.status()).toBe(403)
      expect(await suggestionsTitled(title)).toEqual([
        expect.objectContaining({ id, status: 'pending' })
      ])
    } finally {
      await setEmailVerified(member(), true)
    }

    // Restored access works on the same session again.
    await page.reload()
    await expect(page.getByLabel(`Status for ${title}`)).toHaveValue('pending')

    // An expired session no longer signs the member in.
    await expireSessions(member())
    await page.goto(base() + '/profile')
    await expect(page).toHaveURL(/\/auth\/sign-in/)
    await expect(page.locator('#password')).toBeVisible()
    const stats = await page.request.get(base() + '/api/trpc/suggestions.stats')
    expect(stats.status()).toBe(401)
    await checkpoint(page, info, 'expired-session-signed-out')
  } finally {
    await context.close()
  }
})

// Uses the shared admin session, so it must stay the last test in the run.
test('signing out ends the session for every page and request', async ({
  page
}, info) => {
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page).toHaveURL(base() + '/')
  await expect(page.getByRole('link', { name: 'Admin' })).toBeVisible()
  await checkpoint(page, info, 'signed-out-home')

  await page.goto('/?view=admin')
  await expect(page.getByLabel('Your Magical Idea')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Admin Dashboard' })
  ).toHaveCount(0)
  await page.goto('/profile')
  await expect(page).toHaveURL(/\/auth\/sign-in/)
  await page.goBack()
  await expect(
    page.getByRole('heading', { name: 'Admin Dashboard' })
  ).toHaveCount(0)

  // The cookie saved before signing out is now refused by the server.
  const stale = await apiRequest.newContext({
    baseURL: base(),
    storageState: 'state/e2e/auth.json',
    extraHTTPHeaders: clientHeaders(info)
  })
  try {
    expect((await stale.get('/api/trpc/suggestions.stats')).status()).toBe(401)
  } finally {
    await stale.dispose()
  }
})
