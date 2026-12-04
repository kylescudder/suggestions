import { expect, test } from 'bun:test'
import { isAllowedAdminEmail, isVerifiedAdmin } from '../src/server/auth-policy'

// The environment normalizes ADMIN_EMAILS to trimmed lower case.
const admins = ['admin@example.com', 'second@example.com']

test('only a verified account on the admin list is an admin', () => {
  const user = (email: string, emailVerified = true) => ({
    email,
    emailVerified
  })
  expect(isVerifiedAdmin(user('admin@example.com'), admins)).toBe(true)
  expect(isVerifiedAdmin(user('  Second@Example.COM '), admins)).toBe(true)
  expect(isVerifiedAdmin(user('admin@example.com', false), admins)).toBe(false)
  expect(isVerifiedAdmin(user('outsider@example.com'), admins)).toBe(false)
  expect(isVerifiedAdmin(user('admin@example.com.evil.test'), admins)).toBe(
    false
  )
  expect(isVerifiedAdmin(null, admins)).toBe(false)
  expect(isVerifiedAdmin(undefined, admins)).toBe(false)
  expect(isVerifiedAdmin(user('admin@example.com'), [])).toBe(false)
})

test('the sign-in allowlist ignores case and surrounding spaces only', () => {
  expect(isAllowedAdminEmail(' ADMIN@example.com ', admins)).toBe(true)
  expect(isAllowedAdminEmail('admin@example.co', admins)).toBe(false)
  expect(isAllowedAdminEmail('', admins)).toBe(false)
})
