import { createHash } from 'node:crypto'
import { test as base, type Page, type TestInfo } from '@playwright/test'

// In production Cloudflare gives every visitor their own `cf-connecting-ip`,
// and Better Auth keeps a rate-limit budget per address. Locally there is no
// proxy, so without this every test would share one budget and the suite
// would trip limits no real visitor could. Each test gets its own private
// address instead; every limit stays enabled.
export function clientHeaders(info: TestInfo, variant = '') {
  const [a, b, c] = createHash('sha256')
    .update(info.testId + variant)
    .digest()
  return { 'cf-connecting-ip': `10.${a}.${b}.${c}` }
}

// fill() would put the password in the HTML report's step titles. This sets
// the field the way typing does, so the real form submits it.
export async function enterPassword(page: Page, password: string) {
  await page.locator('#password').evaluate((input, value) => {
    const field = input as HTMLInputElement
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!.call(field, value)
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }, password)
}

export const test = base.extend({
  // Playwright reads fixture dependencies from the first parameter, so it
  // must be an object pattern even when the fixture needs none.
  // eslint-disable-next-line no-empty-pattern
  extraHTTPHeaders: async ({}, provide, info) => provide(clientHeaders(info))
})

export { expect } from '@playwright/test'
