import { afterAll, describe, expect, test } from "bun:test"
import { createRequire } from "node:module"

import { GlobalRegistrator } from "@happy-dom/global-registrator"

import { fromRoot } from "../../../../../root"

const web = createRequire(fromRoot("web/next/package.json"))

// WHY: react-dom reads `window` as it loads, so the DOM is registered before anything imports it.
GlobalRegistrator.register()

const { createElement } = await import(web.resolve("react"))
const { flushSync } = await import(web.resolve("react-dom"))
const { createRoot } = await import(web.resolve("react-dom/client"))
const { BackgroundGradient, skipsGrain } =
  await import("../../../../../../web/next/src/components/marketing/background-gradient")

// WHY: React's scheduler still has a task queued after the last render, and it reads `window`, so the DOM stays up until that task has run.
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50))
  await GlobalRegistrator.unregister()
})

// Renderer strings as UNMASKED_RENDERER_WEBGL reports them.
describe("skipsGrain", () => {
  test("skips the grain on a software renderer", () => {
    for (const renderer of [
      "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)",
      "llvmpipe (LLVM 15.0.7, 256 bits)",
      "Software Rasterizer",
      "softpipe",
      "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)",
    ])
      expect(skipsGrain(renderer)).toBe(true)
  })

  test("runs the grain on a GPU", () => {
    for (const renderer of [
      "ANGLE (Apple, ANGLE Metal Renderer: Apple M5 Pro, Unspecified Version)",
      "ANGLE (NVIDIA, NVIDIA GeForce RTX 3080 Direct3D11 vs_5_0 ps_5_0, D3D11)",
      "Mali-G78",
    ])
      expect(skipsGrain(renderer)).toBe(false)
  })

  test("runs the grain when the renderer string is hidden", () => {
    expect(skipsGrain(null)).toBe(false)
  })
})

test("the grain asks for no frame at rest or in a hidden tab, then goes on from the frame it held", () => {
  const times: number[] = []
  let frame: FrameRequestCallback | null = null
  globalThis.requestAnimationFrame = (callback) => {
    frame = callback
    return 1
  }
  globalThis.cancelAnimationFrame = () => {
    frame = null
  }
  // WHY: happy-dom draws nothing, so both contexts answer every call, and the shader's clock is read from uniform1f
  const stub = (own: Record<string, unknown>) =>
    new Proxy(own, { get: (target, key: string) => target[key] ?? (() => true) })
  const gl = stub({
    getExtension: () => null,
    getUniformLocation: (_: unknown, name: string) => name,
    uniform1f: (name: string, value: number) => name === "u_time" && times.push(value),
  })
  const flat = stub({ getImageData: () => ({ data: [0, 0, 0, 0] }) })
  HTMLCanvasElement.prototype.getContext = ((kind: string) =>
    kind === "webgl2" ? gl : flat) as unknown as HTMLCanvasElement["getContext"]

  const root = createRoot(document.createElement("div"))
  const show = (resting: boolean) =>
    flushSync(() => root.render(createElement(BackgroundGradient, { resting })))
  const tick = (at: number) => {
    const next = frame!
    frame = null
    next(at)
    return times.at(-1)!
  }

  show(false)
  const before = tick(1000)
  show(true)
  expect(frame).toBeNull()
  show(false)
  expect(tick(601_000)).toBeCloseTo(before, 5)
  expect(tick(602_000)).toBeCloseTo(before + 1, 5)
  const hide = (hidden: boolean) => {
    Object.defineProperty(document, "hidden", { configurable: true, value: hidden })
    document.dispatchEvent(new Event("visibilitychange"))
  }
  hide(true)
  show(true)
  expect(frame).toBeNull()
  hide(false)
  show(false)
  expect(tick(1_202_000)).toBeCloseTo(before + 1, 5)
  flushSync(() => root.unmount())
})
