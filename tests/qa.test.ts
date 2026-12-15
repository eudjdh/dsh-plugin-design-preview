// @vitest-environment node
/**
 * Tests for the host-side visual QA renderer and `design_preview_qa` tool.
 *
 * The renderer and tool are exercised with an injected fake browser launcher,
 * so no Chromium is needed for the unit suite. A browser integration block runs
 * when a Chromium executable is discoverable and is skipped otherwise.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  QA_CHROMIUM_ENV,
  QA_COLOR_SCHEMES,
  QA_DEFAULT_SETTLE_MS,
  QA_DEFAULT_TIMEOUT_MS,
  QA_TOOL_NAME,
  QA_VIEWPORTS,
  QA_VIEWPORT_PRESETS,
  QaBrowserUnavailableError,
  createQaTool,
  displayResourceUrl,
  pngDimensions,
  registerQaTool,
  renderDesignQa,
  renderQaContent,
  resolveChromiumExecutables,
  resolveDesignFile,
  resolveQaCacheDir,
  resolveQaViewport,
  summarizeQa,
  validateQaArgs,
  writeQaFallbackPng,
  type QaBrowser,
  type QaBrowserLauncher,
  type QaChecks,
  type QaColorScheme,
  type QaConsoleMessage,
  type QaContext,
  type QaContextOptions,
  type QaImageAttachmentRef,
  type QaLaunchOptions,
  type QaPage,
  type QaRequest,
  type QaResponse,
  type QaSaveImageAttachment,
  type QaScreenshotOptions,
  type QaToolDefinition,
  type QaToolDeps,
  type QaToolRegistry,
  type QaToolRunContext,
  type QaToolScope,
  type QaToolValue,
  type QaViewportPreset,
} from '../src/host/qa.ts'

// ---- Fake browser harness --------------------------------------------------

interface FakeConsoleEvent {
  type?: string
  text: string
  location?: { url?: string; lineNumber?: number }
}

interface FakeScript {
  console?: FakeConsoleEvent[]
  pageErrors?: unknown[]
  requestFailed?: Array<{ url: string; errorText?: string; resourceType?: string }>
  responses?: Array<{ url: string; status: number; resourceType?: string }>
  gotoError?: unknown
  evaluateError?: unknown
  screenshotError?: unknown
  inspection?: Partial<{
    innerWidth: number
    scrollWidth: number
    scrollHeight: number
    offenderCount: number
    offenders: Array<{ selector: string; right: number; width: number }>
    imageFailureCount: number
    imageFailures: Array<{ src: string; alt?: string; reason: 'failed' | 'pending' }>
  }>
  screenshot?: Uint8Array
  holdEvaluate?: boolean
}

interface FakeCalls {
  launch: QaLaunchOptions[]
  context: QaContextOptions[]
  initScripts: string[]
  goto: Array<{ url: string; options: { waitUntil: string; timeout: number } }>
  emulateMedia: Array<{ colorScheme: QaColorScheme }>
  evaluate: string[]
  screenshot: QaScreenshotOptions[]
  closes: string[]
}

/** Minimal valid PNG header with the given IHDR dimensions and a tag byte. */
function makePng(width: number, height: number, tag = 1): Uint8Array {
  const bytes = new Uint8Array(33)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0)
  const view = new DataView(bytes.buffer)
  view.setUint32(8, 13)
  bytes.set([0x49, 0x48, 0x44, 0x52], 12)
  view.setUint32(16, width)
  view.setUint32(20, height)
  bytes[24] = 8
  bytes[25] = 6
  bytes[32] = tag & 0xff
  return bytes
}

function createFakeHarness(script: FakeScript = {}) {
  const calls: FakeCalls = {
    launch: [],
    context: [],
    initScripts: [],
    goto: [],
    emulateMedia: [],
    evaluate: [],
    screenshot: [],
    closes: [],
  }
  let viewport = { width: 1280, height: 800 }
  let closeListener: (() => void) | undefined
  let markStarted: (() => void) | undefined
  let started = false
  const evaluateStarted = new Promise<void>((resolveStarted) => {
    markStarted = resolveStarted
  })
  const notifyClose = (): void => {
    closeListener?.()
  }

  const createPage = (): QaPage => {
    const listeners: Record<string, Array<(...args: any[]) => void>> = {
      console: [],
      pageerror: [],
      requestfailed: [],
      response: [],
    }
    const page = {
      on(event: string, listener: (...args: any[]) => void) {
        ;(listeners[event] ??= []).push(listener)
        return page
      },
      async goto(url: string, options: { waitUntil: 'load'; timeout: number }) {
        calls.goto.push({ url, options })
        for (const entry of script.console ?? []) {
          const location = entry.location
          const message: QaConsoleMessage = {
            type: () => entry.type ?? 'error',
            text: () => entry.text,
            ...(location !== undefined ? { location: () => location } : {}),
          }
          for (const listener of listeners.console ?? []) listener(message)
        }
        for (const error of script.pageErrors ?? []) {
          for (const listener of listeners.pageerror ?? []) listener(error)
        }
        for (const entry of script.requestFailed ?? []) {
          const request: QaRequest = {
            url: () => entry.url,
            resourceType: () => entry.resourceType ?? 'resource',
            failure: () => (entry.errorText === undefined ? null : { errorText: entry.errorText }),
          }
          for (const listener of listeners.requestfailed ?? []) listener(request)
        }
        for (const entry of script.responses ?? []) {
          const request: QaRequest = {
            url: () => entry.url,
            resourceType: () => entry.resourceType ?? 'resource',
          }
          const response: QaResponse = {
            url: () => entry.url,
            status: () => entry.status,
            request: () => request,
          }
          for (const listener of listeners.response ?? []) listener(response)
        }
        if (script.gotoError !== undefined) throw script.gotoError
      },
      async emulateMedia(options: { colorScheme: QaColorScheme }) {
        calls.emulateMedia.push(options)
      },
      async evaluate<T>(expression: string): Promise<T> {
        calls.evaluate.push(expression)
        if (!started) {
          started = true
          markStarted?.()
        }
        if (script.holdEvaluate === true) {
          await new Promise<void>((_, reject) => {
            closeListener = () => reject(new Error('Target page, context or browser has been closed'))
          })
        }
        if (script.evaluateError !== undefined) throw script.evaluateError
        const inspection = {
          innerWidth: viewport.width,
          scrollWidth: viewport.width,
          scrollHeight: viewport.height,
          offenderCount: 0,
          offenders: [],
          imageFailureCount: 0,
          imageFailures: [],
          ...(script.inspection ?? {}),
        }
        return inspection as T
      },
      async screenshot(options: QaScreenshotOptions) {
        calls.screenshot.push(options)
        if (script.screenshotError !== undefined) throw script.screenshotError
        return script.screenshot ?? makePng(viewport.width, viewport.height, 7)
      },
    }
    return page as unknown as QaPage
  }

  const browser: QaBrowser = {
    async newContext(options: QaContextOptions) {
      calls.context.push(options)
      viewport = { width: options.viewport.width, height: options.viewport.height }
      const context: QaContext = {
        async newPage() {
          return createPage()
        },
        async addInitScript(expression: string) {
          calls.initScripts.push(expression)
        },
        async close() {
          calls.closes.push('context')
          notifyClose()
        },
      }
      return context
    },
    async close() {
      calls.closes.push('browser')
      notifyClose()
    },
  }

  const launcher: QaBrowserLauncher = async (options: QaLaunchOptions) => {
    calls.launch.push(options)
    return browser
  }

  return { calls, launcher, evaluateStarted }
}

const renderBase = {
  path: '/workspace/designs/demo.design.html',
  workspace: '/workspace',
  displayPath: 'designs/demo.design.html',
}

function makeExec(overrides: Partial<QaToolRunContext> = {}): QaToolRunContext {
  return { signal: new AbortController().signal, ...overrides }
}

function abortErrorReason(message = 'aborted'): Error {
  const error = new Error(message)
  error.name = 'AbortError'
  return error
}

// ---- Temp workspace --------------------------------------------------------

let tempRoot = ''
let workspace = ''
let workspaceReal = ''
let outsideFile = ''
let symlinkOk = false
let defaultCacheDir = ''

beforeAll(async () => {
  tempRoot = await mkdtemp(join(tmpdir(), 'dsh-qa-test-'))
  workspace = join(tempRoot, 'workspace')
  await mkdir(join(workspace, 'designs'), { recursive: true })
  await mkdir(join(workspace, 'sub'), { recursive: true })
  await mkdir(join(workspace, 'dir.html'), { recursive: true })
  await mkdir(join(tempRoot, 'outside'), { recursive: true })
  defaultCacheDir = join(tempRoot, 'cache')
  await writeFile(join(workspace, 'designs', 'demo.design.html'), '<!doctype html><html><body>demo</body></html>')
  await writeFile(join(workspace, 'plain.html'), '<!doctype html><html><body>plain</body></html>')
  await writeFile(join(workspace, 'sub', 'other.design.html'), '<!doctype html><html><body>other</body></html>')
  await writeFile(join(workspace, 'notes.txt'), 'not html')
  // Self-contained browser fixtures: the suite stays hermetic (it also runs
  // from the check-dsh copy, which contains only src/tests/skill).
  await writeFile(
    join(workspace, 'clean.html'),
    '<!doctype html><html><head><meta charset="utf-8"><title>Clean</title><style>body{font-family:ui-sans-serif,system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:#f7f7f8;color:#16181d}</style></head><body><main><h1>Clean page</h1><p>No problems here.</p></main></body></html>',
  )
  await mkdir(join(workspace, 'broken'), { recursive: true })
  await writeFile(
    join(workspace, 'broken', 'relative.design.html'),
    '<div id="relative-design" style="font-family:ui-sans-serif,system-ui,sans-serif;padding:32px"><link rel="stylesheet" href="./missing.css" /><h1>Relative asset fixture</h1><p>This document references a sibling stylesheet.</p><img src="./missing.png" alt="Missing" width="40" height="40" /></div>',
  )
  await writeFile(
    join(workspace, 'designs', 'light-dark.html'),
    '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%}body{background:light-dark(#f7f7f8,#0a0c11);color:light-dark(#16181d,#eef1f8);font-family:ui-sans-serif,system-ui,sans-serif}</style></head><body><main style="padding:24px"><h1>Light dark scheme</h1><p>Paint depends on the used color scheme.</p></main></body></html>',
  )
  await writeFile(
    join(workspace, 'designs', 'long.html'),
    `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}main{display:flex;flex-direction:column;gap:12px;padding:12px}section{height:220px;border-radius:12px;background:light-dark(#eef1f7,#1b202b)}</style></head><body><main>${'<section>Section</section>'.repeat(12)}</main></body></html>`,
  )
  // A 1x1 transparent PNG for the lazy-loading browser fixture.
  const pixel = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  )
  await mkdir(join(workspace, 'lazy'), { recursive: true })
  await writeFile(join(workspace, 'lazy', 'pixel.png'), pixel)
  await writeFile(
    join(workspace, 'lazy', 'lazy.html'),
    '<!doctype html><html><body style="margin:0"><div style="height:3000px">spacer</div><img loading="lazy" src="./pixel.png" alt="Lazy pixel" width="20" height="20"></body></html>',
  )
  await writeFile(
    join(workspace, 'scheme-media.html'),
    '<!doctype html><html><head><style>html,body{margin:0;height:100%}body{background:#ffffff;color:#000000}@media (prefers-color-scheme: dark){body{background:#000000;color:#ffffff}}</style></head><body><p>media scheme</p></body></html>',
  )
  await writeFile(
    join(workspace, 'runtime-errors.html'),
    '<!doctype html><html><body><p>Runtime errors</p><script>console.error("qa console boom"); throw new Error("qa uncaught boom");</script></body></html>',
  )
  await writeFile(
    join(workspace, 'overflow.html'),
    '<!doctype html><html><head><style>html,body{margin:0}</style></head><body><div class="hero-card" style="width:480px;height:60px;background:#e44">Wide card</div><div style="overflow-x:hidden"><div class="clipped" style="width:640px;height:20px;background:#44e">Clipped decorative band</div></div></body></html>',
  )
  outsideFile = join(tempRoot, 'outside', 'outside.html')
  await writeFile(outsideFile, '<!doctype html><html><body>outside</body></html>')
  workspaceReal = await realpath(workspace)
  try {
    await symlink(outsideFile, join(workspace, 'link.html'))
    symlinkOk = true
  } catch {
    symlinkOk = false
  }
})

afterAll(async () => {
  if (tempRoot) await rm(tempRoot, { recursive: true, force: true })
})

// ---- Viewport, theme, and argument validation ------------------------------

describe('viewport, theme, and argument validation', () => {
  it('exposes the required viewport presets and color schemes', () => {
    expect(QA_VIEWPORTS).toEqual({
      desktop: { width: 1280, height: 800 },
      tablet: { width: 768, height: 1024 },
      mobile: { width: 390, height: 844 },
    })
    expect(QA_VIEWPORT_PRESETS).toEqual(['desktop', 'tablet', 'mobile'])
    expect(QA_COLOR_SCHEMES).toEqual(['light', 'dark'])
    expect(QA_TOOL_NAME).toBe('design_preview_qa')
    expect(QA_DEFAULT_TIMEOUT_MS).toBeGreaterThan(0)
    expect(QA_DEFAULT_SETTLE_MS).toBeGreaterThan(0)
  })

  it('resolves viewport presets and rejects unknown ones', () => {
    expect(resolveQaViewport('desktop')).toEqual({ preset: 'desktop', width: 1280, height: 800 })
    expect(resolveQaViewport('tablet')).toEqual({ preset: 'tablet', width: 768, height: 1024 })
    expect(resolveQaViewport('mobile')).toEqual({ preset: 'mobile', width: 390, height: 844 })
    expect(() => resolveQaViewport('watch')).toThrow(/viewport must be one of/)
  })

  it('fills defaults and trims path arguments', () => {
    expect(validateQaArgs({ path: '  designs/demo.design.html  ' })).toEqual({
      path: 'designs/demo.design.html',
      viewport: 'desktop',
      theme: 'light',
      fullPage: false,
    })
    expect(validateQaArgs({ path: 'a.html', viewport: 'mobile', theme: 'dark', fullPage: true })).toEqual({
      path: 'a.html',
      viewport: 'mobile',
      theme: 'dark',
      fullPage: true,
    })
  })

  it('rejects malformed arguments with actionable messages', () => {
    expect(() => validateQaArgs(null)).toThrow(/expects an object/)
    expect(() => validateQaArgs([])).toThrow(/expects an object/)
    expect(() => validateQaArgs({})).toThrow(/requires `path`/)
    expect(() => validateQaArgs({ path: '   ' })).toThrow(/requires `path`/)
    expect(() => validateQaArgs({ path: 'a.html', viewport: 'phone' })).toThrow(/viewport must be one of/)
    expect(() => validateQaArgs({ path: 'a.html', theme: 'sepia' })).toThrow(/theme must be "light" or "dark"/)
    expect(() => validateQaArgs({ path: 'a.html', fullPage: 'yes' })).toThrow(/`fullPage` must be a boolean/)
    expect(() => validateQaArgs({ path: 'a.html', extra: 1 })).toThrow(/does not accept `extra`/)
  })
})

// ---- Design file resolution ------------------------------------------------

describe('resolveDesignFile', () => {
  it('resolves workspace-relative paths and reports a slash-separated display path', async () => {
    const resolved = await resolveDesignFile('designs/demo.design.html', workspace)
    expect(resolved.path).toBe(join(workspaceReal, 'designs', 'demo.design.html'))
    expect(resolved.displayPath).toBe('designs/demo.design.html')
    expect(resolved.workspace).toBe(workspaceReal)
  })

  it('accepts absolute paths inside the workspace', async () => {
    const resolved = await resolveDesignFile(join(workspace, 'plain.html'), workspace)
    expect(resolved.path).toBe(join(workspaceReal, 'plain.html'))
    expect(resolved.displayPath).toBe('plain.html')
  })

  it('rejects paths outside the workspace and traversal', async () => {
    await expect(resolveDesignFile('../outside/outside.html', workspace)).rejects.toThrow(/inside the session workspace/)
    await expect(resolveDesignFile(outsideFile, workspace)).rejects.toThrow(/inside the session workspace/)
    await expect(resolveDesignFile('/etc/hosts', workspace)).rejects.toThrow(/inside the session workspace/)
  })

  it('rejects missing, non-HTML, and directory paths', async () => {
    await expect(resolveDesignFile('designs/missing.html', workspace)).rejects.toThrow(/not found/)
    await expect(resolveDesignFile('notes.txt', workspace)).rejects.toThrow(/must be \.html or \.htm/)
    await expect(resolveDesignFile('dir.html', workspace)).rejects.toThrow(/not a file/)
    await expect(resolveDesignFile('', workspace)).rejects.toThrow(/empty/)
  })

  it('rejects a symlink that escapes the workspace', async () => {
    if (!symlinkOk) return
    await expect(resolveDesignFile('link.html', workspace)).rejects.toThrow(/outside the session workspace/)
  })

  it('reports an unavailable workspace', async () => {
    await expect(resolveDesignFile('plain.html', join(tempRoot, 'no-such-workspace'))).rejects.toThrow(
      /session workspace .* is unavailable/,
    )
  })
})

// ---- PNG and URL helpers ---------------------------------------------------

describe('PNG dimensions and resource URL display', () => {
  it('reads dimensions from the PNG signature and IHDR chunk', () => {
    expect(pngDimensions(makePng(390, 844))).toEqual({ width: 390, height: 844 })
    expect(pngDimensions(makePng(1280, 800))).toEqual({ width: 1280, height: 800 })
  })

  it('returns undefined for non-PNG or truncated bytes', () => {
    expect(pngDimensions(new Uint8Array(4))).toBeUndefined()
    expect(pngDimensions(new Uint8Array(40))).toBeUndefined()
    const badSignature = makePng(10, 10)
    badSignature[1] = 0
    expect(pngDimensions(badSignature)).toBeUndefined()
    const badChunk = makePng(10, 10)
    badChunk[12] = 0
    expect(pngDimensions(badChunk)).toBeUndefined()
  })

  it('shortens local file URLs to workspace-relative paths and keeps remote URLs', () => {
    const workspaceUrl = `file://${workspaceReal}`
    expect(displayResourceUrl(`${workspaceUrl}/designs/demo.design.html`, workspaceReal)).toBe('designs/demo.design.html')
    expect(displayResourceUrl(`${workspaceUrl}/ass%20ets/a.css`, workspaceReal)).toBe('ass ets/a.css')
    expect(displayResourceUrl('https://example.test/a.js', workspaceReal)).toBe('https://example.test/a.js')
    expect(displayResourceUrl('file:///opt/elsewhere/font.woff2', workspaceReal)).toBe('file:///opt/elsewhere/font.woff2')
    expect(displayResourceUrl('', workspaceReal)).toBe('')
  })
})

// ---- Chromium executable discovery -----------------------------------------

describe('Chromium executable discovery', () => {
  it('honors DSH_DESIGN_PREVIEW_CHROMIUM as authoritative', () => {
    const override = '/custom/chrome'
    expect(
      resolveChromiumExecutables({
        env: { [QA_CHROMIUM_ENV]: override },
        platform: 'linux',
        homedir: '/home/u',
        exists: (path) => path === override,
        readdir: () => [],
      }),
    ).toEqual([{ path: override, source: 'env' }])
    expect(() =>
      resolveChromiumExecutables({
        env: { [QA_CHROMIUM_ENV]: '/missing/chrome' },
        platform: 'linux',
        homedir: '/home/u',
        exists: () => false,
        readdir: () => [],
      }),
    ).toThrow(QaBrowserUnavailableError)
  })

  it('prefers the Playwright headless shell for the expected revision, then other revisions', () => {
    const root = '/home/u/.cache/ms-playwright'
    const existing = new Set([
      join(root, 'chromium_headless_shell-1248', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
      join(root, 'chromium-1248', 'chrome-linux64', 'chrome'),
      join(root, 'chromium_headless_shell-1232', 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
      join(root, 'chromium-1232', 'chrome-linux64', 'chrome'),
    ])
    const candidates = resolveChromiumExecutables({
      env: {},
      platform: 'linux',
      homedir: '/home/u',
      exists: (path) => existing.has(path),
      readdir: (path) =>
        path === root
          ? ['chromium-1232', 'chromium-1248', 'chromium_headless_shell-1232', 'chromium_headless_shell-1248', 'ffmpeg-1013']
          : [],
      playwrightExecutablePath: join(root, 'chromium-1248', 'chrome-linux64', 'chrome'),
    })
    expect(candidates.map((candidate) => candidate.source)).toEqual([
      'playwright-headless-shell',
      'playwright-chromium',
      'playwright-headless-shell',
      'playwright-chromium',
    ])
    expect(candidates[0]?.path).toContain('chromium_headless_shell-1248')
    expect(candidates[1]?.path).toContain('chromium-1248')
    expect(candidates[2]?.path).toContain('chromium_headless_shell-1232')
    expect(candidates[3]?.path).toContain('chromium-1232')
  })

  it('honors PLAYWRIGHT_BROWSERS_PATH and falls back to system Chrome', () => {
    const root = '/custom/pw'
    const shell = join(root, 'chromium_headless_shell-1248', 'chrome-headless-shell-linux64', 'chrome-headless-shell')
    const system = '/usr/bin/google-chrome'
    const candidates = resolveChromiumExecutables({
      env: { PLAYWRIGHT_BROWSERS_PATH: root },
      platform: 'linux',
      homedir: '/home/u',
      exists: (path) => path === shell || path === system,
      readdir: (path) => (path === root ? ['chromium_headless_shell-1248'] : []),
    })
    expect(candidates).toEqual([
      { path: shell, source: 'playwright-headless-shell' },
      { path: system, source: 'system' },
    ])
  })

  it('builds macOS and Windows cache and system paths', () => {
    const macRoot = '/Users/u/Library/Caches/ms-playwright'
    const macShell = join(macRoot, 'chromium_headless_shell-1248', 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell')
    const macApp = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    const macCandidates = resolveChromiumExecutables({
      env: {},
      platform: 'darwin',
      homedir: '/Users/u',
      exists: (path) => path === macShell || path === macApp,
      readdir: (path) => (path === macRoot ? ['chromium_headless_shell-1248'] : []),
    })
    expect(macCandidates[0]).toEqual({ path: macShell, source: 'playwright-headless-shell' })
    expect(macCandidates).toContainEqual({ path: macApp, source: 'system' })

    const winRoot = join('C:\\Users\\u\\AppData\\Local', 'ms-playwright')
    const winShell = join(winRoot, 'chromium_headless_shell-1248', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')
    const winExists = new Set([winShell])
    let sawChromeExe = false
    const winCandidates = resolveChromiumExecutables({
      env: { LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' },
      platform: 'win32',
      homedir: 'C:\\Users\\u',
      exists: (path) => {
        if (path.endsWith('chrome.exe')) sawChromeExe = true
        return winExists.has(path)
      },
      readdir: (path) => (path === winRoot ? ['chromium_headless_shell-1248'] : []),
    })
    expect(winCandidates[0]).toEqual({ path: winShell, source: 'playwright-headless-shell' })
    expect(sawChromeExe).toBe(true)
  })

  it('returns no candidates when nothing is installed', () => {
    expect(
      resolveChromiumExecutables({
        env: {},
        platform: 'linux',
        homedir: '/home/u',
        exists: () => false,
        readdir: () => [],
      }),
    ).toEqual([])
  })
})

// ---- Renderer with a fake browser ------------------------------------------

describe('renderDesignQa with a fake launcher', () => {
  it('renders desktop/light by default and closes browser resources', async () => {
    const harness = createFakeHarness()
    const result = await renderDesignQa({ ...renderBase, launcher: harness.launcher })

    expect(harness.calls.launch).toHaveLength(1)
    expect(harness.calls.context).toEqual([
      { viewport: { width: 1280, height: 800 }, colorScheme: 'light', deviceScaleFactor: 1 },
    ])
    expect(harness.calls.initScripts).toHaveLength(1)
    expect(harness.calls.initScripts[0]).toContain(':root, :root * { color-scheme: light !important; }')
    expect(harness.calls.initScripts[0]).toContain("setAttribute('data-dsh-theme', scheme)")
    expect(harness.calls.goto).toEqual([
      {
        url: 'file:///workspace/designs/demo.design.html',
        options: { waitUntil: 'load', timeout: QA_DEFAULT_TIMEOUT_MS },
      },
    ])
    expect(harness.calls.emulateMedia).toEqual([{ colorScheme: 'light' }])
    expect(harness.calls.screenshot).toEqual([
      { type: 'png', fullPage: false, animations: 'disabled', caret: 'hide', timeout: QA_DEFAULT_TIMEOUT_MS },
    ])
    expect(harness.calls.closes).toEqual(['context', 'browser'])

    expect(result.ok).toBe(true)
    expect(result.viewport).toEqual({ preset: 'desktop', width: 1280, height: 800 })
    expect(result.theme).toBe('light')
    expect(result.fullPage).toBe(false)
    expect(result.pngWidth).toBe(1280)
    expect(result.pngHeight).toBe(800)
    expect(result.pageHeight).toBe(800)
    expect(result.checks).toEqual({
      consoleErrors: [],
      pageErrors: [],
      brokenResources: [],
      imageFailures: [],
      horizontalOverflow: { overflow: false, scrollWidth: 1280, viewportWidth: 1280, overflowPx: 0, offenders: [] },
      loadTimedOut: false,
      counts: { consoleErrors: 0, pageErrors: 0, brokenResources: 0, imageFailures: 0, overflowOffenders: 0 },
    })
    expect(result.png).toEqual(makePng(1280, 800, 7))
  })

  it('emulates mobile/dark and full-page capture', async () => {
    const fullPng = makePng(390, 2400, 3)
    const harness = createFakeHarness({
      inspection: { innerWidth: 390, scrollWidth: 390, scrollHeight: 2400 },
      screenshot: fullPng,
    })
    const result = await renderDesignQa({
      ...renderBase,
      viewport: 'mobile',
      theme: 'dark',
      fullPage: true,
      launcher: harness.launcher,
      timeoutMs: 5000,
      settleMs: 250,
    })

    expect(harness.calls.context).toEqual([
      { viewport: { width: 390, height: 844 }, colorScheme: 'dark', deviceScaleFactor: 1 },
    ])
    expect(harness.calls.initScripts[0]).toContain(':root, :root * { color-scheme: dark !important; }')
    expect(harness.calls.emulateMedia).toEqual([{ colorScheme: 'dark' }])
    expect(harness.calls.goto[0]?.options).toEqual({ waitUntil: 'load', timeout: 5000 })
    expect(harness.calls.screenshot).toEqual([
      { type: 'png', fullPage: true, animations: 'disabled', caret: 'hide', timeout: 5000 },
    ])
    expect(result.ok).toBe(true)
    expect(result.fullPage).toBe(true)
    expect(result.theme).toBe('dark')
    expect(result.pngWidth).toBe(390)
    expect(result.pngHeight).toBe(2400)
    expect(result.pageHeight).toBe(2400)
    expect(result.png).toEqual(fullPng)
  })

  it('collects console errors, page errors, broken resources, image failures, and overflow', async () => {
    const harness = createFakeHarness({
      console: [
        {
          type: 'error',
          text: 'boom',
          location: { url: 'file:///workspace/designs/demo.design.html', lineNumber: 12 },
        },
        { type: 'warning', text: 'ignored warning' },
        {
          type: 'error',
          text: 'boom',
          location: { url: 'file:///workspace/designs/demo.design.html', lineNumber: 12 },
        },
        {
          type: 'error',
          text: 'Failed to load resource: net::ERR_FILE_NOT_FOUND',
          location: { url: 'file:///workspace/missing.css', lineNumber: 0 },
        },
      ],
      pageErrors: [new Error('uncaught kaboom'), 'string page error', new Error('uncaught kaboom')],
      requestFailed: [
        { url: 'file:///workspace/missing.css', errorText: 'net::ERR_FILE_NOT_FOUND', resourceType: 'stylesheet' },
        { url: 'file:///workspace/missing.png', errorText: 'net::ERR_FILE_NOT_FOUND', resourceType: 'image' },
      ],
      responses: [
        { url: 'https://cdn.example.test/app.js', status: 404, resourceType: 'script' },
        { url: 'https://cdn.example.test/ok.js', status: 200, resourceType: 'script' },
      ],
      inspection: {
        innerWidth: 390,
        scrollWidth: 414,
        scrollHeight: 900,
        offenderCount: 3,
        offenders: [
          { selector: 'div.hero', right: 414, width: 400 },
          { selector: 'span.badge', right: 402, width: 20 },
        ],
        imageFailureCount: 3,
        imageFailures: [
          { src: './missing.png', alt: 'Missing', reason: 'failed' },
          { src: './slow.png', alt: '', reason: 'pending' },
          { src: 'file:///workspace/also-missing.png', reason: 'failed' },
        ],
      },
      screenshot: makePng(390, 844, 4),
    })
    const result = await renderDesignQa({ ...renderBase, viewport: 'mobile', launcher: harness.launcher })

    expect(result.ok).toBe(false)
    expect(result.checks.consoleErrors).toEqual([
      'boom (designs/demo.design.html:12)',
      'Failed to load resource: net::ERR_FILE_NOT_FOUND (missing.css)',
    ])
    expect(result.checks.counts.consoleErrors).toBe(2)
    expect(result.checks.pageErrors).toEqual(['uncaught kaboom', 'string page error'])
    expect(result.checks.counts.pageErrors).toBe(2)
    expect(result.checks.brokenResources).toEqual([
      { url: 'missing.css', reason: 'net::ERR_FILE_NOT_FOUND', resourceType: 'stylesheet' },
      { url: 'missing.png', reason: 'net::ERR_FILE_NOT_FOUND', resourceType: 'image' },
      { url: 'https://cdn.example.test/app.js', reason: 'HTTP 404', status: 404, resourceType: 'script' },
    ])
    expect(result.checks.counts.brokenResources).toBe(3)
    expect(result.checks.imageFailures).toEqual([
      { src: './missing.png', alt: 'Missing', reason: 'failed' },
      { src: './slow.png', reason: 'pending' },
      { src: 'also-missing.png', reason: 'failed' },
    ])
    expect(result.checks.counts.imageFailures).toBe(3)
    expect(result.checks.horizontalOverflow).toEqual({
      overflow: true,
      scrollWidth: 414,
      viewportWidth: 390,
      overflowPx: 24,
      offenders: [
        { selector: 'div.hero', right: 414, width: 400 },
        { selector: 'span.badge', right: 402, width: 20 },
      ],
    })
    expect(result.checks.counts.overflowOffenders).toBe(3)
    expect(result.checks.loadTimedOut).toBe(false)
    expect(result.pngWidth).toBe(390)
    expect(result.pngHeight).toBe(844)
  })

  it('caps listed errors while keeping totals', async () => {
    const consoleEvents = Array.from({ length: 14 }, (_, index) => ({
      type: 'error',
      text: `error ${index + 1}`,
    }))
    const harness = createFakeHarness({ console: consoleEvents })
    const result = await renderDesignQa({ ...renderBase, launcher: harness.launcher })
    expect(result.checks.consoleErrors).toHaveLength(10)
    expect(result.checks.consoleErrors[0]).toBe('error 1')
    expect(result.checks.consoleErrors[9]).toBe('error 10')
    expect(result.checks.counts.consoleErrors).toBe(14)
    expect(result.ok).toBe(false)
  })

  it('keeps the screenshot and checks when navigation times out', async () => {
    const timeout = new Error('page.goto: Timeout 15000ms exceeded.')
    timeout.name = 'TimeoutError'
    const harness = createFakeHarness({
      gotoError: timeout,
      console: [{ type: 'error', text: 'slow app error' }],
      inspection: { scrollWidth: 1280, scrollHeight: 1200 },
    })
    const result = await renderDesignQa({ ...renderBase, launcher: harness.launcher, timeoutMs: 15000 })
    expect(result.checks.loadTimedOut).toBe(true)
    expect(result.checks.consoleErrors).toEqual(['slow app error'])
    expect(result.ok).toBe(false)
    expect(result.pageHeight).toBe(1200)
    expect(harness.calls.screenshot).toHaveLength(1)
    expect(harness.calls.closes).toEqual(['context', 'browser'])
  })

  it('wraps hard navigation, inspection, and screenshot failures and still closes the browser', async () => {
    const gotoHarness = createFakeHarness({ gotoError: new Error('net::ERR_FILE_NOT_FOUND') })
    await expect(renderDesignQa({ ...renderBase, launcher: gotoHarness.launcher })).rejects.toThrow(
      /could not load designs\/demo\.design\.html: net::ERR_FILE_NOT_FOUND/,
    )
    expect(gotoHarness.calls.closes).toEqual(['context', 'browser'])

    const inspectHarness = createFakeHarness({ evaluateError: new Error('execution context was destroyed') })
    await expect(renderDesignQa({ ...renderBase, launcher: inspectHarness.launcher })).rejects.toThrow(
      /could not inspect designs\/demo\.design\.html/,
    )
    expect(inspectHarness.calls.closes).toEqual(['context', 'browser'])

    const shotHarness = createFakeHarness({ screenshotError: new Error('page crashed') })
    await expect(renderDesignQa({ ...renderBase, launcher: shotHarness.launcher })).rejects.toThrow(
      /could not capture designs\/demo\.design\.html/,
    )
    expect(shotHarness.calls.closes).toEqual(['context', 'browser'])
  })

  it('forwards an explicit executable path and environment to the launcher', async () => {
    const harness = createFakeHarness()
    await renderDesignQa({
      ...renderBase,
      launcher: harness.launcher,
      executablePath: '/opt/chrome',
      env: { [QA_CHROMIUM_ENV]: '/env/chrome' },
    })
    expect(harness.calls.launch).toEqual([
      { timeoutMs: QA_DEFAULT_TIMEOUT_MS, env: { [QA_CHROMIUM_ENV]: '/env/chrome' }, executablePath: '/opt/chrome', homedir: undefined },
    ])
  })

  it('does not launch a browser when the signal is already aborted', async () => {
    const harness = createFakeHarness()
    const controller = new AbortController()
    const reason = abortErrorReason('already aborted')
    controller.abort(reason)
    await expect(renderDesignQa({ ...renderBase, launcher: harness.launcher, signal: controller.signal })).rejects.toBe(reason)
    expect(harness.calls.launch).toHaveLength(0)
    expect(harness.calls.closes).toEqual([])
  })

  it('closes the browser and rejects when aborted mid-inspection', async () => {
    const harness = createFakeHarness({ holdEvaluate: true })
    const controller = new AbortController()
    const reason = abortErrorReason('cancelled by caller')
    const pending = renderDesignQa({ ...renderBase, launcher: harness.launcher, signal: controller.signal })
    await harness.evaluateStarted
    controller.abort(reason)
    await expect(pending).rejects.toBe(reason)
    expect(harness.calls.closes).toEqual(['context', 'browser'])
  })

  it('closes a browser that finishes launching after an abort', async () => {
    const harness = createFakeHarness()
    let releaseLaunch: (() => void) | undefined
    let markStarted: (() => void) | undefined
    const launchStarted = new Promise<void>((resolveStarted) => {
      markStarted = resolveStarted
    })
    const launcher: QaBrowserLauncher = async (options) => {
      markStarted?.()
      await new Promise<void>((resolveWait) => {
        releaseLaunch = resolveWait
      })
      return harness.launcher(options)
    }
    const controller = new AbortController()
    const reason = abortErrorReason('cancelled while launching')
    const pending = renderDesignQa({ ...renderBase, launcher, signal: controller.signal })
    await launchStarted
    controller.abort(reason)
    releaseLaunch?.()
    await expect(pending).rejects.toBe(reason)
    expect(harness.calls.context).toHaveLength(0)
    expect(harness.calls.closes).toEqual(['browser'])
  })
})

// ---- Summary and ContentBlocks ---------------------------------------------

function sampleChecks(overrides: Partial<QaChecks> = {}): QaChecks {
  return {
    consoleErrors: [],
    pageErrors: [],
    brokenResources: [],
    imageFailures: [],
    horizontalOverflow: { overflow: false, scrollWidth: 1280, viewportWidth: 1280, overflowPx: 0, offenders: [] },
    loadTimedOut: false,
    counts: { consoleErrors: 0, pageErrors: 0, brokenResources: 0, imageFailures: 0, overflowOffenders: 0 },
    ...overrides,
  }
}

function makeValue(overrides: Partial<QaToolValue> = {}): QaToolValue {
  return {
    file: 'designs/demo.design.html',
    viewport: 'desktop',
    width: 1280,
    height: 800,
    theme: 'light',
    fullPage: false,
    pageHeight: 800,
    screenshot: { width: 1280, height: 800, bytes: 2048 },
    ok: true,
    checks: sampleChecks(),
    ...overrides,
  }
}

describe('summarizeQa and renderQaContent', () => {
  it('summarizes a passing result and emits only a text block without an image', () => {
    const value = makeValue({
      image: { attachmentId: 'att-1', mediaType: 'image/png', bytes: 2048, width: 1280, height: 800, name: 'demo-desktop-light.png' },
    })
    const summary = summarizeQa(value)
    expect(summary).toContain('QA desktop light 1280x800 (viewport) of designs/demo.design.html: all checks passed.')
    expect(summary).toContain('Screenshot: 1280x800 PNG, 2.0 KiB; page height 800px.')
    expect(summary).not.toContain('FAILED')

    const withoutImage = renderQaContent(makeValue({ image: undefined }))
    expect(withoutImage).toHaveLength(1)
    expect(withoutImage[0]).toMatchObject({ type: 'text' })
  })

  it('lists every failing check, totals, overflow offenders, and load timeouts', () => {
    const checks = sampleChecks({
      consoleErrors: ['boom (designs/demo.design.html:12)', 'second error'],
      pageErrors: ['uncaught kaboom'],
      brokenResources: [
        { url: 'missing.css', reason: 'net::ERR_FILE_NOT_FOUND', resourceType: 'stylesheet' },
        { url: 'https://cdn.example.test/app.js', reason: 'HTTP 404', status: 404, resourceType: 'script' },
      ],
      imageFailures: [
        { src: './missing.png', alt: 'Missing', reason: 'failed' },
        { src: './slow.png', reason: 'pending' },
      ],
      horizontalOverflow: {
        overflow: true,
        scrollWidth: 414,
        viewportWidth: 390,
        overflowPx: 24,
        offenders: [{ selector: 'div.hero', right: 414, width: 400 }],
      },
      loadTimedOut: true,
      counts: { consoleErrors: 2, pageErrors: 1, brokenResources: 2, imageFailures: 2, overflowOffenders: 1 },
    })
    const value = makeValue({ viewport: 'mobile', width: 390, height: 844, theme: 'dark', fullPage: true, pageHeight: 900, ok: false, checks })
    const summary = summarizeQa(value)
    expect(summary).toContain('QA mobile dark 390x844 (full page) of designs/demo.design.html: FAILED')
    expect(summary).toContain('2 console errors')
    expect(summary).toContain('1 uncaught error')
    expect(summary).toContain('2 broken resources')
    expect(summary).toContain('2 image load failures')
    expect(summary).toContain('horizontal overflow 24px')
    expect(summary).toContain('page load timed out')
    expect(summary).toContain('Console errors (2):\n- boom (designs/demo.design.html:12)\n- second error')
    expect(summary).toContain('Uncaught page errors (1):\n- uncaught kaboom')
    expect(summary).toContain('Broken resources (2):\n- missing.css [stylesheet]: net::ERR_FILE_NOT_FOUND')
    expect(summary).toContain('- https://cdn.example.test/app.js [script]: HTTP 404')
    expect(summary).toContain('Image load failures (2):\n- ./missing.png (alt: "Missing"): failed to load\n- ./slow.png: still loading')
    expect(summary).toContain('Horizontal overflow: 24px (scrollWidth 414 > viewport 390).')
    expect(summary).toContain('Offending elements (1):\n- div.hero: right 414px, width 400px')
    expect(summary).toContain('Page load did not finish before the timeout; checks may be incomplete.')
    expect(summary).toContain('Screenshot: 1280x800 PNG, 2.0 KiB; page height 900px. Not attached.')
  })

  it('marks truncated lists explicitly', () => {
    const checks = sampleChecks({
      consoleErrors: Array.from({ length: 10 }, (_, index) => `error ${index + 1}`),
      horizontalOverflow: {
        overflow: true,
        scrollWidth: 500,
        viewportWidth: 390,
        overflowPx: 110,
        offenders: [{ selector: '.a', right: 500, width: 450 }],
      },
      counts: { consoleErrors: 14, pageErrors: 0, brokenResources: 0, imageFailures: 0, overflowOffenders: 3 },
    })
    const summary = summarizeQa(makeValue({ ok: false, checks }))
    expect(summary).toContain('Console errors (showing 10 of 14):')
    expect(summary).toContain('- … and 4 more')
    expect(summary).toContain('Offending elements (showing 1 of 3):')
    expect(summary).toContain('- … and 2 more')
  })

  it('names the host path when the screenshot was not attached', () => {
    const value = makeValue({
      image: undefined,
      imagePath: '/home/u/.dsh/cache/design-preview/qa/qa-demo-mobile-dark-abcd1234.png',
      note: 'attachment service unavailable',
    })
    const summary = summarizeQa(value)
    expect(summary).toContain(
      'Not attached (attachment service unavailable); PNG saved to /home/u/.dsh/cache/design-preview/qa/qa-demo-mobile-dark-abcd1234.png.',
    )
  })

  it('emits a text block followed by an ImageBlock carrying the attachment ref', () => {
    const value = makeValue({
      image: {
        attachmentId: 'att-42',
        mediaType: 'image/png',
        bytes: 2048,
        width: 390,
        height: 844,
        name: 'demo-mobile-dark.png',
        originalDimensions: { width: 390, height: 1688 },
      },
    })
    const blocks = renderQaContent(value)
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toEqual({ type: 'text', text: summarizeQa(value) })
    expect(blocks[1]).toEqual({
      type: 'image',
      attachment: {
        attachmentId: 'att-42',
        mediaType: 'image/png',
        bytes: 2048,
        width: 390,
        height: 844,
        name: 'demo-mobile-dark.png',
        originalDimensions: { width: 390, height: 1688 },
      },
    })
  })
})

// ---- Fallback storage and cache directory ----------------------------------

describe('fallback screenshot storage', () => {
  it('resolves the cache directory from DSH_HOME or the home directory', () => {
    expect(resolveQaCacheDir({ DSH_HOME: '/srv/dsh' }, '/home/u')).toBe(join('/srv/dsh', 'cache', 'design-preview', 'qa'))
    expect(resolveQaCacheDir({ DSH_HOME: '   ' }, '/home/u')).toBe(join('/home/u', '.dsh', 'cache', 'design-preview', 'qa'))
    expect(resolveQaCacheDir({}, '/home/u')).toBe(join('/home/u', '.dsh', 'cache', 'design-preview', 'qa'))
  })

  it('writes a deterministic PNG path and bytes', async () => {
    const png = makePng(390, 844, 5)
    const target = await writeQaFallbackPng({
      png,
      file: '/workspace/designs/demo.design.html',
      displayPath: 'designs/demo.design.html',
      viewport: 'mobile',
      theme: 'dark',
      cacheDir: join(tempRoot, 'fallback-cache'),
    })
    expect(target).toMatch(/qa-demo-mobile-dark-[0-9a-f]{8}\.png$/)
    expect(new Uint8Array(await readFile(target))).toEqual(png)
    const again = await writeQaFallbackPng({
      png,
      file: '/workspace/designs/demo.design.html',
      displayPath: 'designs/demo.design.html',
      viewport: 'mobile',
      theme: 'dark',
      cacheDir: join(tempRoot, 'fallback-cache'),
    })
    expect(again).toBe(target)
  })

  it('falls back to the OS temp directory when the configured cache directory cannot be created', async () => {
    const blocker = join(tempRoot, 'not-a-directory')
    await writeFile(blocker, 'this path is a file, so it cannot hold a directory')
    const png = makePng(390, 844, 6)
    const target = await writeQaFallbackPng({
      png,
      file: '/workspace/designs/fallback-temp.design.html',
      displayPath: 'designs/fallback-temp.design.html',
      viewport: 'mobile',
      theme: 'light',
      cacheDir: join(blocker, 'qa'),
    })
    expect(target.startsWith(join(tmpdir(), 'dsh-design-preview-qa'))).toBe(true)
    expect(new Uint8Array(await readFile(target))).toEqual(png)
    await rm(target, { force: true })
  })
})

// ---- Tool registration and execution ---------------------------------------

interface AttachmentsSpy {
  service: { saveImages(inputs: readonly QaSaveImageAttachment[]): Promise<readonly QaImageAttachmentRef[]> }
  calls: QaSaveImageAttachment[][]
}

function createAttachments(
  behavior?: (
    inputs: readonly QaSaveImageAttachment[],
  ) => Promise<readonly QaImageAttachmentRef[]> | readonly QaImageAttachmentRef[],
): AttachmentsSpy {
  const calls: QaSaveImageAttachment[][] = []
  return {
    calls,
    service: {
      async saveImages(inputs) {
        calls.push([...inputs])
        if (behavior) return await behavior(inputs)
        const first = inputs[0]
        if (!first) return []
        return [
          {
            attachmentId: 'att-1',
            mediaType: first.mediaType,
            bytes: first.data.byteLength,
            width: 390,
            height: 844,
            ...(first.name !== undefined ? { name: first.name } : {}),
          },
        ]
      },
    },
  }
}

interface DshValidator {
  assertSupportedJsonSchema(schema: unknown): void
  validateJsonSchemaValue(schema: unknown, value: unknown, path?: string): string[]
}

async function loadDshValidator(): Promise<DshValidator | undefined> {
  try {
    // Keep the specifier dynamic so TypeScript does not pull DSH's module
    // augmentations into the plugin program: they would change `ctx.get`
    // and `Context` types for the Host plugin sources.
    const specifier = ['@deepseek-ai', 'dsh-tools'].join('/')
    const mod = (await import(/* @vite-ignore */ specifier)) as unknown as Partial<DshValidator>
    if (typeof mod.assertSupportedJsonSchema !== 'function' || typeof mod.validateJsonSchemaValue !== 'function') {
      return undefined
    }
    return mod as DshValidator
  } catch {
    return undefined
  }
}

describe('design_preview_qa tool', () => {
  it('registers through a scope with tools, a { tools } object, and a bare registry', () => {
    const registered: QaToolDefinition[] = []
    let disposed = 0
    const registry: QaToolRegistry = {
      register(tool) {
        registered.push(tool)
        return () => {
          disposed += 1
        }
      },
    }
    const scope: QaToolScope = {
      tools: registry,
      get: (name) => (name === 'attachments' ? { saveImages: async () => [] } : undefined),
    }
    const dispose = registerQaTool(scope, {})
    expect(registered).toHaveLength(1)
    const tool = registered[0]
    expect(tool?.name).toBe('design_preview_qa')
    expect(tool?.description).toMatch(/visual QA checks/)
    expect(() => dispose()).not.toThrow()
    expect(disposed).toBe(1)

    registerQaTool({ tools: registry }, {})
    registerQaTool(registry, {})
    expect(registered).toHaveLength(3)

    const viaGetScope: QaToolScope = { get: (name) => (name === 'tools' ? registry : undefined) }
    registerQaTool(viaGetScope, {})
    expect(registered).toHaveLength(4)
    // A context-like object whose own `register` is unrelated to tools resolves
    // through `get('tools')` first.
    const contextLike = {
      register: () => {
        throw new Error('the context register must not be used')
      },
      get: (name: string) => (name === 'tools' ? registry : undefined),
    }
    registerQaTool(contextLike as unknown as QaToolScope, {})
    expect(registered).toHaveLength(5)
    expect(() => registerQaTool({} as QaToolScope, {})).toThrow(/no tools registry/)
  })

  it('declares the path parameter, defaults, and a presentation row', () => {
    const tool = createQaTool()
    expect(tool.name).toBe(QA_TOOL_NAME)
    expect(tool.parameters).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['path'],
    })
    const properties = tool.parameters.properties as Record<string, Record<string, unknown>>
    expect(properties.path).toMatchObject({ type: 'string' })
    expect(properties.viewport).toMatchObject({ type: 'string', enum: ['desktop', 'tablet', 'mobile'], default: 'desktop' })
    expect(properties.theme).toMatchObject({ type: 'string', enum: ['light', 'dark'], default: 'light' })
    expect(properties.fullPage).toMatchObject({ type: 'boolean', default: false })

    expect(tool.presentCall?.({ path: 'designs/demo.design.html', viewport: 'mobile', theme: 'dark' })).toEqual({
      card: 'generic',
      title: 'QA screenshot designs/demo.design.html (mobile, dark)',
      kind: 'read',
      locations: [{ path: 'designs/demo.design.html' }],
    })
    expect(tool.presentCall?.({ viewport: 'mobile' })).toBeUndefined()
  })

  it('executes through a registered tool, resolves workspace/attachments services, and renders text + image', async () => {
    const png = makePng(390, 844, 9)
    const harness = createFakeHarness({
      console: [{ type: 'error', text: 'demo error' }],
      inspection: { innerWidth: 390, scrollWidth: 390, scrollHeight: 900 },
      screenshot: png,
    })
    const attachments = createAttachments((inputs) => {
      const first = inputs[0]!
      return [
        {
          attachmentId: 'att-42',
          mediaType: first.mediaType,
          bytes: first.data.byteLength,
          width: 390,
          height: 844,
          name: first.name,
        },
      ]
    })
    const ensureCalls: Array<{ agent: unknown; signal: AbortSignal | undefined }> = []
    const services: Record<string, unknown> = {
      attachments: attachments.service,
      workingDirectory: {
        async ensure(agent: unknown, signal?: AbortSignal) {
          ensureCalls.push({ agent, signal })
          return workspaceReal
        },
      },
    }
    let registered: QaToolDefinition | undefined
    let disposed = false
    const registry: QaToolRegistry = {
      register(tool) {
        registered = tool
        return () => {
          disposed = true
        }
      },
    }
    const scope: QaToolScope = { tools: registry, get: (name) => services[name] }
    const dispose = registerQaTool(scope, { launch: harness.launcher })
    const tool = registered!

    const controller = new AbortController()
    const agent = { id: 'agent-1' }
    const exec = makeExec({ agent, signal: controller.signal })
    const rawValue = await tool.execute({ path: 'designs/demo.design.html', viewport: 'mobile', theme: 'dark' }, exec)
    const value = rawValue as QaToolValue

    expect(ensureCalls).toHaveLength(1)
    expect(ensureCalls[0]?.agent).toBe(agent)
    expect(ensureCalls[0]?.signal).toBe(controller.signal)

    expect(harness.calls.context).toEqual([
      { viewport: { width: 390, height: 844 }, colorScheme: 'dark', deviceScaleFactor: 1 },
    ])
    expect(attachments.calls).toHaveLength(1)
    expect(attachments.calls[0]).toHaveLength(1)
    expect(attachments.calls[0]?.[0]).toMatchObject({ mediaType: 'image/png', name: 'demo-mobile-dark.png' })
    expect(attachments.calls[0]?.[0]?.data).toEqual(png)

    expect(value.file).toBe('designs/demo.design.html')
    expect(value.viewport).toBe('mobile')
    expect(value.width).toBe(390)
    expect(value.height).toBe(844)
    expect(value.theme).toBe('dark')
    expect(value.fullPage).toBe(false)
    expect(value.pageHeight).toBe(900)
    expect(value.screenshot).toEqual({ width: 390, height: 844, bytes: png.byteLength })
    expect(value.ok).toBe(false)
    expect(value.checks.consoleErrors).toEqual(['demo error'])
    expect(value.image).toEqual({
      attachmentId: 'att-42',
      mediaType: 'image/png',
      bytes: png.byteLength,
      width: 390,
      height: 844,
      name: 'demo-mobile-dark.png',
    })
    expect(value.imagePath).toBeUndefined()
    expect(value.note).toBeUndefined()

    const blocks = tool.output.render({ path: 'designs/demo.design.html' }, value as never)
    expect(blocks).toHaveLength(2)
    expect(blocks[0]).toMatchObject({ type: 'text' })
    if (blocks[0]?.type === 'text') {
      expect(blocks[0].text).toContain('QA mobile dark 390x844 (viewport) of designs/demo.design.html: FAILED')
      expect(blocks[0].text).toContain('demo error')
    }
    expect(blocks[1]).toEqual({
      type: 'image',
      attachment: {
        attachmentId: 'att-42',
        mediaType: 'image/png',
        bytes: png.byteLength,
        width: 390,
        height: 844,
        name: 'demo-mobile-dark.png',
      },
    })

    dispose()
    expect(disposed).toBe(true)
  })

  it('captures a full page with originalDimensions carried through the attachment ref', async () => {
    const png = makePng(390, 3336, 11)
    const harness = createFakeHarness({
      inspection: { innerWidth: 390, scrollWidth: 390, scrollHeight: 3336 },
      screenshot: png,
    })
    const attachments = createAttachments((inputs) => {
      const first = inputs[0]!
      return [
        {
          attachmentId: 'att-full',
          mediaType: first.mediaType,
          bytes: first.data.byteLength,
          width: 390,
          height: 3336,
          name: first.name,
          originalDimensions: { width: 390, height: 3336 },
        },
      ]
    })
    const tool = createQaTool({
      launch: harness.launcher,
      workspace: workspaceReal,
      getService: (name) => (name === 'attachments' ? attachments.service : undefined),
      cacheDir: defaultCacheDir,
    })
    const rawValue = await tool.execute({ path: 'designs/demo.design.html', viewport: 'mobile', theme: 'dark', fullPage: true }, makeExec())
    const value = rawValue as QaToolValue
    expect(harness.calls.screenshot).toContainEqual({
      type: 'png',
      fullPage: true,
      animations: 'disabled',
      caret: 'hide',
      timeout: QA_DEFAULT_TIMEOUT_MS,
    })
    expect(value.ok).toBe(true)
    expect(value.pageHeight).toBe(3336)
    expect(value.screenshot).toEqual({ width: 390, height: 3336, bytes: png.byteLength })
    expect(value.image?.originalDimensions).toEqual({ width: 390, height: 3336 })
    const blocks = tool.output.render({}, value as never)
    expect(blocks[1]).toEqual({
      type: 'image',
      attachment: {
        attachmentId: 'att-full',
        mediaType: 'image/png',
        bytes: png.byteLength,
        width: 390,
        height: 3336,
        name: 'demo-mobile-dark.png',
        originalDimensions: { width: 390, height: 3336 },
      },
    })
  })

  it('falls back to a host path when the attachments service is unavailable', async () => {
    const png = makePng(1280, 800, 12)
    const harness = createFakeHarness({ screenshot: png })
    const cacheDir = join(tempRoot, 'cache-no-attachments')
    const tool = createQaTool({
      launch: harness.launcher,
      workspace: workspaceReal,
      cacheDir,
    })
    const rawValue = await tool.execute({ path: 'designs/demo.design.html' }, makeExec())
    const value = rawValue as QaToolValue
    expect(value.ok).toBe(true)
    expect(value.image).toBeUndefined()
    expect(value.note).toBe('attachment service unavailable')
    expect(value.imagePath).toBeDefined()
    expect(value.imagePath).toMatch(/qa-demo-desktop-light-[0-9a-f]{8}\.png$/)
    expect(value.imagePath?.startsWith(cacheDir)).toBe(true)
    expect(new Uint8Array(await readFile(value.imagePath!))).toEqual(png)

    const blocks = tool.output.render({}, value as never)
    expect(blocks).toHaveLength(1)
    expect(blocks[0]?.type).toBe('text')
    if (blocks[0]?.type === 'text') {
      expect(blocks[0].text).toContain('Not attached (attachment service unavailable); PNG saved to')
      expect(blocks[0].text).toContain(value.imagePath!)
    }
  })

  it('uses $DSH_HOME for the fallback cache when no cacheDir override is given', async () => {
    const png = makePng(390, 844, 13)
    const harness = createFakeHarness({ screenshot: png })
    const dshHome = join(tempRoot, 'dsh-home')
    const tool = createQaTool({
      launch: harness.launcher,
      workspace: workspaceReal,
      env: { DSH_HOME: dshHome },
    })
    const rawValue = await tool.execute({ path: 'designs/demo.design.html', viewport: 'mobile' }, makeExec())
    const value = rawValue as QaToolValue
    const expectedDir = join(dshHome, 'cache', 'design-preview', 'qa')
    expect(value.imagePath?.startsWith(expectedDir)).toBe(true)
    expect(existsSync(value.imagePath!)).toBe(true)
    expect(new Uint8Array(await readFile(value.imagePath!))).toEqual(png)
  })

  it('falls back to a host path when the attachment service rejects or returns nothing usable', async () => {
    const png = makePng(1280, 800, 14)
    const rejecting = createAttachments(() => Promise.reject(new Error('IMAGE_TOO_LARGE: image exceeds limit')))
    const rejectingTool = createQaTool({
      launch: createFakeHarness({ screenshot: png }).launcher,
      workspace: workspaceReal,
      getService: (name) => (name === 'attachments' ? rejecting.service : undefined),
      cacheDir: join(tempRoot, 'cache-reject'),
    })
    const rejectedValue = (await rejectingTool.execute({ path: 'designs/demo.design.html' }, makeExec())) as QaToolValue
    expect(rejectedValue.image).toBeUndefined()
    expect(rejectedValue.note).toContain('image attachment failed: IMAGE_TOO_LARGE')
    expect(rejectedValue.imagePath).toBeDefined()
    expect(existsSync(rejectedValue.imagePath!)).toBe(true)
    expect(rejectedValue.ok).toBe(true)

    const empty = createAttachments(() => [])
    const emptyTool = createQaTool({
      launch: createFakeHarness({ screenshot: png }).launcher,
      workspace: workspaceReal,
      getService: (name) => (name === 'attachments' ? empty.service : undefined),
      cacheDir: join(tempRoot, 'cache-empty'),
    })
    const emptyValue = (await emptyTool.execute({ path: 'designs/demo.design.html' }, makeExec())) as QaToolValue
    expect(emptyValue.image).toBeUndefined()
    expect(emptyValue.note).toBe('attachment service returned no usable image reference')
    expect(emptyValue.imagePath).toBeDefined()

    const malformed = createAttachments(() => [
      { attachmentId: '', mediaType: 'image/png', bytes: 0, width: 0, height: 0 } as QaImageAttachmentRef,
    ])
    const malformedTool = createQaTool({
      launch: createFakeHarness({ screenshot: png }).launcher,
      workspace: workspaceReal,
      getService: (name) => (name === 'attachments' ? malformed.service : undefined),
      cacheDir: join(tempRoot, 'cache-malformed'),
    })
    const malformedValue = (await malformedTool.execute({ path: 'designs/demo.design.html' }, makeExec())) as QaToolValue
    expect(malformedValue.image).toBeUndefined()
    expect(malformedValue.imagePath).toBeDefined()
  })

  it('resolves the workspace from explicit deps, workingDirectory, and the session header', async () => {
    const harness = createFakeHarness()
    const exec = makeExec({ agent: { id: 'agent-1' } })

    const explicit = createQaTool({ launch: harness.launcher, workspace: workspaceReal, cacheDir: defaultCacheDir })
    const explicitValue = (await explicit.execute({ path: 'plain.html' }, exec)) as QaToolValue
    expect(explicitValue.file).toBe('plain.html')

    const fromFunction = createQaTool({
      launch: harness.launcher,
      workspace: async () => workspaceReal,
      cacheDir: defaultCacheDir,
    })
    const functionValue = (await fromFunction.execute({ path: 'sub/other.design.html' }, exec)) as QaToolValue
    expect(functionValue.file).toBe('sub/other.design.html')

    const headerOnly = createQaTool({ launch: harness.launcher, cacheDir: defaultCacheDir })
    const agentWithHeader = { id: 'agent-2', session: { requestHeader: () => ({ cwd: workspaceReal }) } }
    const headerValue = (await headerOnly.execute({ path: 'plain.html' }, makeExec({ agent: agentWithHeader }))) as QaToolValue
    expect(headerValue.file).toBe('plain.html')

    const ensureCalls: unknown[] = []
    const fromService = createQaTool({
      launch: harness.launcher,
      cacheDir: defaultCacheDir,
      getService: (name) =>
        name === 'workingDirectory'
          ? {
              async ensure(agent: unknown) {
                ensureCalls.push(agent)
                return workspaceReal
              },
            }
          : undefined,
    })
    const serviceValue = (await fromService.execute({ path: 'designs/demo.design.html' }, exec)) as QaToolValue
    expect(serviceValue.file).toBe('designs/demo.design.html')
    expect(ensureCalls).toEqual([{ id: 'agent-1' }])

    const failingEnsure = createQaTool({
      launch: harness.launcher,
      cacheDir: defaultCacheDir,
      getService: (name) =>
        name === 'workingDirectory'
          ? {
              async ensure() {
                throw new Error('workspace disappeared')
              },
            }
          : undefined,
    })
    const recovered = (await failingEnsure.execute({ path: 'plain.html' }, makeExec({ agent: agentWithHeader }))) as QaToolValue
    expect(recovered.file).toBe('plain.html')
    await expect(failingEnsure.execute({ path: 'plain.html' }, exec)).rejects.toThrow(/workspace disappeared/)
  })

  it('rejects invalid arguments and unsafe paths before launching a browser', async () => {
    const harness = createFakeHarness()
    const tool = createQaTool({ launch: harness.launcher, workspace: workspaceReal, cacheDir: defaultCacheDir })
    const exec = makeExec()

    await expect(tool.execute({}, exec)).rejects.toThrow(/requires `path`/)
    await expect(tool.execute({ path: 'plain.html', viewport: 'phone' }, exec)).rejects.toThrow(/viewport must be one of/)
    await expect(tool.execute({ path: 'plain.html', theme: 'sepia' }, exec)).rejects.toThrow(/theme must be/)
    await expect(tool.execute({ path: 'plain.html', extra: true }, exec)).rejects.toThrow(/does not accept `extra`/)
    await expect(tool.execute({ path: '../outside/outside.html' }, exec)).rejects.toThrow(/inside the session workspace/)
    await expect(tool.execute({ path: outsideFile }, exec)).rejects.toThrow(/inside the session workspace/)
    await expect(tool.execute({ path: 'designs/missing.html' }, exec)).rejects.toThrow(/not found/)
    await expect(tool.execute({ path: 'notes.txt' }, exec)).rejects.toThrow(/must be \.html or \.htm/)
    await expect(tool.execute({ path: 'dir.html' }, exec)).rejects.toThrow(/not a file/)
    if (symlinkOk) {
      await expect(tool.execute({ path: 'link.html' }, exec)).rejects.toThrow(/outside the session workspace/)
    }
    expect(harness.calls.launch).toHaveLength(0)
  })

  it('propagates browser unavailability without writing a fallback PNG', async () => {
    const cacheDir = join(tempRoot, 'cache-unavailable')
    const tool = createQaTool({
      launch: async () => {
        throw new QaBrowserUnavailableError('no Chromium executable found')
      },
      workspace: workspaceReal,
      cacheDir,
    })
    await expect(tool.execute({ path: 'plain.html' }, makeExec())).rejects.toThrow(/no Chromium executable found/)
    expect(existsSync(cacheDir)).toBe(false)
  })

  it('honors a pre-aborted signal before launching', async () => {
    const harness = createFakeHarness()
    const tool = createQaTool({ launch: harness.launcher, workspace: workspaceReal, cacheDir: defaultCacheDir })
    const controller = new AbortController()
    const reason = abortErrorReason('cancelled')
    controller.abort(reason)
    await expect(tool.execute({ path: 'plain.html' }, makeExec({ signal: controller.signal }))).rejects.toBe(reason)
    expect(harness.calls.launch).toHaveLength(0)
  })

  it('returns a schema-valid value under the DSH tool output validator', async () => {
    const validator = await loadDshValidator()
    const harness = createFakeHarness({
      inspection: { innerWidth: 390, scrollWidth: 414, scrollHeight: 1200, offenderCount: 1, offenders: [{ selector: 'div.x', right: 414, width: 400 }] },
      requestFailed: [{ url: 'file:///workspace/missing.png', errorText: 'net::ERR_FILE_NOT_FOUND', resourceType: 'image' }],
      console: [{ type: 'error', text: 'oops' }],
      screenshot: makePng(390, 1200, 15),
    })
    const tool = createQaTool({
      launch: harness.launcher,
      workspace: workspaceReal,
      cacheDir: join(tempRoot, 'cache-schema'),
    })
    const exec = makeExec()
    const values: unknown[] = []
    values.push(await tool.execute({ path: 'designs/demo.design.html', viewport: 'mobile', theme: 'dark' }, exec))
    values.push(await tool.execute({ path: 'designs/demo.design.html', viewport: 'mobile', fullPage: true }, exec))
    if (validator) {
      expect(() => validator.assertSupportedJsonSchema(tool.output.schema)).not.toThrow()
      for (const value of values) {
        expect(validator.validateJsonSchemaValue(tool.output.schema, value)).toEqual([])
        expect(() => tool.output.render({}, value as never)).not.toThrow()
      }
    } else {
      // The structural DSH types stay valid even when the optional validator package is absent.
      expect(values).toHaveLength(2)
    }
    expect(tool.output.schema).toMatchObject({ type: 'object', additionalProperties: false })
  })
})

// ---- Real Chromium integration (skipped when Chromium is absent) -----------

interface ChromiumProbe {
  available: boolean
  executablePath?: string
  reason?: string
}

async function probeChromium(): Promise<ChromiumProbe> {
  try {
    const { chromium } = await import('playwright-core')
    let playwrightExecutablePath: string | undefined
    try {
      playwrightExecutablePath = chromium.executablePath()
    } catch {
      playwrightExecutablePath = undefined
    }
    const candidates = resolveChromiumExecutables({ env: process.env, playwrightExecutablePath })
    return { available: candidates.length > 0, executablePath: candidates[0]?.path }
  } catch (error) {
    return { available: false, reason: error instanceof Error ? error.message : String(error) }
  }
}

const chromiumProbe = await probeChromium()
const browserDescribe = chromiumProbe.available ? describe : describe.skip

browserDescribe('renderDesignQa in headless Chromium', () => {
  // Resolved lazily: describe callbacks run before beforeAll assigns workspaceReal.
  const browserBase = () => ({ workspace: workspaceReal, timeoutMs: 20_000, settleMs: 800 })

  it(
    'passes a clean document at desktop/light',
    { timeout: 60_000 },
    async () => {
      const result = await renderDesignQa({
        ...browserBase(),
        path: join(workspaceReal, 'clean.html'),
        displayPath: 'clean.html',
        viewport: 'desktop',
        theme: 'light',
      })
      expect(result.ok).toBe(true)
      expect(result.checks.consoleErrors).toEqual([])
      expect(result.checks.pageErrors).toEqual([])
      expect(result.checks.brokenResources).toEqual([])
      expect(result.checks.imageFailures).toEqual([])
      expect(result.checks.loadTimedOut).toBe(false)
      expect(result.checks.horizontalOverflow).toEqual({
        overflow: false,
        scrollWidth: 1280,
        viewportWidth: 1280,
        overflowPx: 0,
        offenders: [],
      })
      expect(result.checks.counts).toEqual({
        consoleErrors: 0,
        pageErrors: 0,
        brokenResources: 0,
        imageFailures: 0,
        overflowOffenders: 0,
      })
      expect(result.pngWidth).toBe(1280)
      expect(result.pngHeight).toBe(800)
      expect(pngDimensions(result.png)).toEqual({ width: 1280, height: 800 })
      expect(result.png.byteLength).toBeGreaterThan(1000)
      expect(result.pageHeight).toBeGreaterThanOrEqual(800)
    },
  )

  it(
    'reports broken resources, image failures, and console errors for missing assets',
    { timeout: 60_000 },
    async () => {
      const result = await renderDesignQa({
        ...browserBase(),
        path: join(workspaceReal, 'broken', 'relative.design.html'),
        displayPath: 'broken/relative.design.html',
        viewport: 'mobile',
        theme: 'dark',
        settleMs: 1_200,
      })
      expect(result.ok).toBe(false)
      expect(result.checks.loadTimedOut).toBe(false)
      expect(result.checks.consoleErrors.length).toBeGreaterThanOrEqual(1)
      expect(result.checks.consoleErrors.join('\n')).toContain('Failed to load resource')
      expect(result.checks.consoleErrors.join('\n')).toContain('broken/missing.css')
      expect(result.checks.pageErrors).toEqual([])

      const urls = result.checks.brokenResources.map((resource) => resource.url)
      expect(urls).toContain('broken/missing.css')
      expect(urls).toContain('broken/missing.png')
      const missingCss = result.checks.brokenResources.find((resource) => resource.url === 'broken/missing.css')
      const missingPng = result.checks.brokenResources.find((resource) => resource.url === 'broken/missing.png')
      expect(missingCss?.reason).toMatch(/ERR_FILE_NOT_FOUND/)
      expect(missingCss?.resourceType).toBe('stylesheet')
      expect(missingPng?.reason).toMatch(/ERR_FILE_NOT_FOUND/)
      expect(missingPng?.resourceType).toBe('image')
      expect(result.checks.counts.brokenResources).toBe(result.checks.brokenResources.length)

      expect(result.checks.imageFailures).toEqual([{ src: './missing.png', alt: 'Missing', reason: 'failed' }])
      expect(result.checks.horizontalOverflow.overflow).toBe(false)
      expect(result.checks.horizontalOverflow.viewportWidth).toBe(390)
      expect(result.pngWidth).toBe(390)
      expect(result.pngHeight).toBe(844)
      expect(pngDimensions(result.png)).toEqual({ width: 390, height: 844 })
    },
  )

  it(
    'captures console errors and uncaught page errors from page scripts',
    { timeout: 60_000 },
    async () => {
      const result = await renderDesignQa({
        ...browserBase(),
        path: join(workspaceReal, 'runtime-errors.html'),
        displayPath: 'runtime-errors.html',
        viewport: 'desktop',
        theme: 'light',
      })
      expect(result.ok).toBe(false)
      expect(result.checks.loadTimedOut).toBe(false)
      expect(result.checks.pageErrors.join('\n')).toContain('qa uncaught boom')
      expect(result.checks.counts.pageErrors).toBeGreaterThanOrEqual(1)
      expect(result.checks.consoleErrors.join('\n')).toContain('qa console boom')
      expect(result.checks.consoleErrors.join('\n')).toContain('runtime-errors.html')
      expect(result.checks.brokenResources).toEqual([])
      expect(result.checks.imageFailures).toEqual([])
      expect(result.checks.horizontalOverflow.overflow).toBe(false)
      expect(result.pngWidth).toBe(1280)
      expect(result.pngHeight).toBe(800)
    },
  )

  it(
    'detects horizontal overflow at the viewport width and reports only unclipped offenders',
    { timeout: 60_000 },
    async () => {
      const result = await renderDesignQa({
        ...browserBase(),
        path: join(workspaceReal, 'overflow.html'),
        displayPath: 'overflow.html',
        viewport: 'mobile',
        theme: 'light',
      })
      expect(result.ok).toBe(false)
      expect(result.checks.horizontalOverflow.overflow).toBe(true)
      expect(result.checks.horizontalOverflow.viewportWidth).toBe(390)
      expect(result.checks.horizontalOverflow.scrollWidth).toBe(480)
      expect(result.checks.horizontalOverflow.overflowPx).toBe(90)
      expect(result.checks.horizontalOverflow.offenders).toEqual([
        { selector: 'div.hero-card', right: 480, width: 480 },
      ])
      expect(result.checks.counts.overflowOffenders).toBe(1)
      expect(result.checks.consoleErrors).toEqual([])
      expect(result.checks.pageErrors).toEqual([])
      expect(result.checks.imageFailures).toEqual([])
      expect(result.pngWidth).toBe(390)
      expect(result.pngHeight).toBe(844)
    },
  )

  it(
    'forces light and dark color-scheme for light-dark() designs',
    { timeout: 60_000 },
    async () => {
      const request = {
        ...browserBase(),
        path: join(workspaceReal, 'designs', 'light-dark.html'),
        displayPath: 'designs/light-dark.html',
        viewport: 'desktop' as const,
      }
      const light = await renderDesignQa({ ...request, theme: 'light' })
      const dark = await renderDesignQa({ ...request, theme: 'dark' })

      for (const result of [light, dark]) {
        expect(result.ok).toBe(true)
        expect(result.checks.consoleErrors).toEqual([])
        expect(result.checks.pageErrors).toEqual([])
        expect(result.pngWidth).toBe(1280)
        expect(result.pngHeight).toBe(800)
      }
      // The fixture paints only through light-dark(); identical bytes would
      // mean forcing color-scheme never reached the document.
      expect(Buffer.compare(Buffer.from(light.png), Buffer.from(dark.png))).not.toBe(0)
    },
  )

  it(
    'emulates prefers-color-scheme media queries and loads lazy images for full-page captures',
    { timeout: 90_000 },
    async () => {
      const schemeBase = {
        ...browserBase(),
        path: join(workspaceReal, 'scheme-media.html'),
        displayPath: 'scheme-media.html',
        viewport: 'desktop' as const,
      }
      const light = await renderDesignQa({ ...schemeBase, theme: 'light' })
      const dark = await renderDesignQa({ ...schemeBase, theme: 'dark' })
      for (const result of [light, dark]) {
        expect(result.ok).toBe(true)
        expect(result.checks.consoleErrors).toEqual([])
        expect(result.pngWidth).toBe(1280)
        expect(result.pngHeight).toBe(800)
      }
      expect(Buffer.compare(Buffer.from(light.png), Buffer.from(dark.png))).not.toBe(0)

      const lazy = await renderDesignQa({
        ...browserBase(),
        settleMs: 1_500,
        path: join(workspaceReal, 'lazy', 'lazy.html'),
        displayPath: 'lazy/lazy.html',
        viewport: 'mobile',
        theme: 'light',
        fullPage: true,
      })
      expect(lazy.ok).toBe(true)
      expect(lazy.checks.imageFailures).toEqual([])
      expect(lazy.checks.brokenResources).toEqual([])
      expect(lazy.pageHeight).toBeGreaterThan(3000)
      expect(lazy.pngWidth).toBe(390)
      expect(lazy.pngHeight).toBeGreaterThan(3000)
    },
  )

  it(
    'captures a long responsive page at mobile full-page and tablet viewports',
    { timeout: 90_000 },
    async () => {
      const longDesign = {
        ...browserBase(),
        path: join(workspaceReal, 'designs', 'long.html'),
        displayPath: 'designs/long.html',
      }
      const full = await renderDesignQa({ ...longDesign, viewport: 'mobile', theme: 'dark', fullPage: true })
      expect(full.ok).toBe(true)
      expect(full.fullPage).toBe(true)
      expect(full.pngWidth).toBe(390)
      expect(full.pngHeight).toBeGreaterThan(844)
      expect(full.pageHeight).toBeGreaterThan(844)
      expect(pngDimensions(full.png)).toEqual({ width: full.pngWidth, height: full.pngHeight })
      expect(full.checks.horizontalOverflow).toEqual({
        overflow: false,
        scrollWidth: 390,
        viewportWidth: 390,
        overflowPx: 0,
        offenders: [],
      })

      const tablet = await renderDesignQa({ ...longDesign, viewport: 'tablet', theme: 'light' })
      expect(tablet.ok).toBe(true)
      expect(tablet.pngWidth).toBe(768)
      expect(tablet.pngHeight).toBe(1024)
      expect(tablet.pageHeight).toBeGreaterThan(1024)
      expect(tablet.checks.horizontalOverflow.overflow).toBe(false)
      expect(tablet.checks.horizontalOverflow.viewportWidth).toBe(768)
    },
  )
})
