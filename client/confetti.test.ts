import assert from 'node:assert/strict'
import { afterAll, afterEach, beforeAll, test } from 'bun:test'
import { Window } from 'happy-dom'
import { act, createElement } from 'react'
import type { Root } from 'react-dom/client'

const browser = new Window({ width: 1024, height: 768 })
const originalGlobals = new Map<string, PropertyDescriptor | undefined>()
let createRoot: typeof import('react-dom/client').createRoot
let Confetti: typeof import('../src/components/Confetti').Confetti
let root: Root | undefined

const wait = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms))
  })

beforeAll(async () => {
  const globals = {
    window: browser,
    document: browser.document,
    navigator: browser.navigator,
    HTMLElement: browser.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true
  }
  for (const [key, value] of Object.entries(globals)) {
    originalGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
    Object.defineProperty(globalThis, key, { configurable: true, value })
  }
  ;({ createRoot } = await import('react-dom/client'))
  ;({ Confetti } = await import('../src/components/Confetti'))
})

afterEach(async () => {
  await act(async () => root?.unmount())
  root = undefined
  Object.defineProperty(browser, 'innerHeight', {
    configurable: true,
    value: 768
  })
})

afterAll(async () => {
  for (const [key, descriptor] of originalGlobals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor)
    else delete (globalThis as Record<string, unknown>)[key]
  }
  await browser.happyDOM.close()
})

function render(onComplete: () => void, durationMs: number, count: number) {
  const container = browser.document.createElement('div')
  browser.document.body.append(container)
  root ??= createRoot(container as unknown as HTMLElement)
  return act(async () =>
    root!.render(
      createElement(Confetti, { isActive: true, onComplete, durationMs, count })
    )
  )
}

test('re-rendering with a new callback neither restarts confetti nor delays its end', async () => {
  const calls: string[] = []
  await render(() => calls.push('first'), 400, 20)
  await wait(150)
  // The form passes a fresh callback on every render, such as each keystroke.
  await render(() => calls.push('second'), 400, 20)
  await wait(100)
  await render(() => calls.push('third'), 400, 20)
  // Ends 400ms after it started, not 400ms after the last re-render.
  await wait(250)
  assert.deepEqual(calls, ['third'])
  await wait(400)
  assert.deepEqual(calls, ['third'])
})

test('confetti that falls off screen early reports completion exactly once', async () => {
  // A short window, so every piece is gone well before the duration ends.
  Object.defineProperty(browser, 'innerHeight', {
    configurable: true,
    value: 10
  })
  let calls = 0
  await render(() => calls++, 1500, 5)
  // Finished early, 500ms after the last piece left the screen...
  await wait(1200)
  assert.equal(calls, 1)
  // ...and the duration ending later does not report it again.
  await wait(700)
  assert.equal(calls, 1)
})

test('confetti removed before it ends never reports completion', async () => {
  let calls = 0
  await render(() => calls++, 300, 20)
  await wait(100)
  await act(async () => root?.unmount())
  root = undefined
  await wait(500)
  assert.equal(calls, 0)
})
