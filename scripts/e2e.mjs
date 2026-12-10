#!/usr/bin/env node
/**
 * End-to-end smoke test against a throwaway DSH profile.
 *
 * Boots `dsh web` with DSH_HOME under the repo, links this package into the
 * fresh profile, drives the real GUI in headless Chromium, and checks the
 * flows that unit tests cannot: tab routing, the frame bridge, annotation,
 * feedback prefill, carousel, design controls, boundary fixtures and the
 * tab-menu entry.
 *
 *   node scripts/e2e.mjs [--keep] [--port 3097]
 */
import { chromium } from 'playwright-core'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, relative, resolve, dirname, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const keep = args.includes('--keep')
const portIndex = args.indexOf('--port')
const port = portIndex >= 0 ? Number(args[portIndex + 1]) : 3097
const homeIndex = args.indexOf('--home')
const home = homeIndex >= 0 ? resolve(args[homeIndex + 1]) : join(root, '.test-home')
const profile = join(home, 'profiles', 'web')
const fixtures = join(root, 'fixtures')
const exampleDesign = join(root, 'designs', 'aurora-dashboard.design.html')
const tempDesign = join(fixtures, 'aurora-dashboard.design.html')
const tempCarousel = join(fixtures, 'carousel.design.html')
const artifacts = join(root, '.test-artifacts')
const dshBin = process.env.DSH_BIN ?? 'dsh'
const packageName = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name

const failures = []

/**
 * The bundled Aurora design is the documented example, so the e2e copies it
 * into the throwaway workspace alongside a generated carousel fixture. Both
 * temporary files are removed again in `main`'s finally block.
 */
const CAROUSEL_HTML = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <style>
      :root { font-family: ui-sans-serif, system-ui, sans-serif; }
      body { margin: 0; padding: 24px; background: #f6f7fb; color: #16181d; }
      .viz-carousel { height: 420px; }
      .viz-carousel > section { height: 100%; box-sizing: border-box; padding: 28px; border-radius: 18px; background: #fff; }
      h1 { margin: 0 0 8px; font-size: 28px; }
      p { margin: 0; color: #5f6675; }
    </style>
  </head>
  <body>
    <div class="viz-carousel" aria-label="Checkout designs">
      <section data-variant="Compact" aria-label="Compact checkout">
        <h1>Compact checkout</h1>
        <p>紧凑的结账布局，适合移动端。</p>
      </section>
      <section data-variant="Editorial" aria-label="Editorial checkout" hidden>
        <h1>Editorial checkout</h1>
        <p>更宽松的编辑式布局，适合桌面端。</p>
      </section>
    </div>
  </body>
</html>
`

function installExampleFixtures() {
  copyFileSync(exampleDesign, tempDesign)
  writeFileSync(tempCarousel, CAROUSEL_HTML)
}

function removeExampleFixtures() {
  rmSync(tempDesign, { force: true })
  rmSync(tempCarousel, { force: true })
}

function check(name, condition, detail = '') {
  if (condition) {
    process.stdout.write(`  ok   ${name}\n`)
  } else {
    failures.push(name)
    process.stdout.write(`  FAIL ${name}${detail ? ` — ${detail}` : ''}\n`)
  }
}

function log(message) {
  process.stdout.write(`e2e: ${message}\n`)
}

function prepareProfile() {
  rmSync(home, { recursive: true, force: true })
  mkdirSync(home, { recursive: true })
  const init = spawnSync(dshBin, ['web', '--help'], {
    cwd: root,
    env: { ...process.env, DSH_HOME: home },
    encoding: 'utf8',
  })
  if (init.status !== 0) {
    process.stderr.write(`e2e: could not initialize a profile: ${init.stderr}\n`)
    process.exit(1)
  }
  const nodeModules = join(profile, 'node_modules')
  mkdirSync(nodeModules, { recursive: true })
  symlinkSync(root, join(nodeModules, packageName), 'dir')
  const manifestPath = join(profile, 'package.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  manifest.dsh.profile.bundles.push(packageName)
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
}

function startServer() {
  const child = spawn(dshBin, ['web', '--no-open', '--port', String(port), '--host', '127.0.0.1'], {
    cwd: root,
    env: { ...process.env, DSH_HOME: home },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let output = ''
  const ready = new Promise((resolveReady, rejectReady) => {
    const timer = setTimeout(() => rejectReady(new Error(`server did not print a URL:\n${output}`)), 90_000)
    const onData = (chunk) => {
      output += String(chunk)
      const match = output.match(new RegExp(`http://127\\.0\\.0\\.1:${port}/\\?token=[A-Za-z0-9_-]+`))
      if (match) {
        clearTimeout(timer)
        resolveReady(match[0])
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    child.on('exit', (code) => rejectReady(new Error(`server exited (${code}):\n${output}`)))
  })
  return { child, ready }
}

async function stopServer(server) {
  if (!server) return
  server.child.kill('SIGTERM')
  await new Promise((resolveStop) => {
    const timer = setTimeout(() => {
      server.child.kill('SIGKILL')
      resolveStop()
    }, 8_000)
    server.child.once('exit', () => {
      clearTimeout(timer)
      resolveStop()
    })
  })
}

async function dismissOverlays(page) {
  for (const name of ['Continue']) {
    const button = page.getByRole('button', { name })
    if (await button.count()) {
      await button.first().click()
      await page.waitForTimeout(500)
    }
  }
  const close = page.getByRole('dialog').getByRole('button', { name: /close/i })
  if (await close.count()) {
    await close.first().click()
    await page.waitForTimeout(400)
  }
}

async function chooseWorkspace(page) {
  const chooser = page.getByRole('button', { name: 'Choose workspace' })
  if (!(await chooser.count())) return
  await chooser.last().click()
  await page.waitForTimeout(800)
  const dialog = page.getByRole('dialog')
  const target = relative(homedir(), fixtures)
  if (target.startsWith('..') || target === '') {
    throw new Error(`e2e: fixtures must live under $HOME to be selected in the browser picker (${fixtures})`)
  }
  for (const segment of target.split(sep)) {
    const row = dialog.getByText(segment, { exact: true }).first()
    await row.click()
    await page.waitForTimeout(500)
  }
  await dialog.getByRole('button', { name: 'Open' }).click()
  await page.waitForTimeout(2000)
}

async function openFile(page, name) {
  const filesTab = page.getByRole('tab', { name: 'Files' })
  if (await filesTab.count()) {
    await filesTab.first().click()
    await page.waitForTimeout(400)
  } else {
    const guide = page.getByText('Workspace files', { exact: true })
    if (await guide.count()) {
      await guide.click()
      await page.waitForTimeout(600)
    }
  }
  await page.getByText(name, { exact: true }).first().click()
  await page.locator('[data-dpr-root]').last().waitFor({ timeout: 15_000 })
  await page.waitForTimeout(1200)
}

async function main() {
  if (!existsSync(join(root, 'lib/client.js'))) {
    throw new Error('lib/client.js is missing; run `npm run build` first')
  }
  mkdirSync(artifacts, { recursive: true })
  log(`preparing a fresh profile under ${home}`)
  prepareProfile()
  installExampleFixtures()
  log('starting dsh web')
  const server = startServer()
  let browser
  try {
    const url = await server.ready
    log(`server ready on port ${port}`)
    browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(3500)
    await dismissOverlays(page)
    await chooseWorkspace(page)
    await dismissOverlays(page)
    await page.waitForTimeout(1500)

    const sidebar = page.getByRole('button', { name: 'Open right sidebar' })
    if (await sidebar.count()) await sidebar.click()
    await page.waitForTimeout(800)

    // 1. the documented Aurora example renders through the sandboxed frame
    await openFile(page, 'aurora-dashboard.design.html')
    check('design tab rendered', (await page.locator('[data-dpr-root]').count()) > 0)
    const frame = page.frameLocator('iframe.dp-frame[title="aurora-dashboard.design.html"]')
    await frame.locator('#aurora-app').waitFor({ timeout: 15_000 })
    check('frame bridge booted', true)
    check('frame theme applied', (await frame.locator('html').getAttribute('data-dsh-theme')) !== null)

    // 2. annotation + feedback prefill (plugin UI defaults to Chinese)
    await page.getByRole('button', { name: '标注' }).first().click()
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const cursor = await frame.locator('html').evaluate((element) => element.style.cursor)
      if (cursor === 'crosshair') break
      await page.waitForTimeout(100)
    }
    await frame.getByRole('button', { name: '查看今日报告' }).click({ force: true })
    await page.waitForTimeout(700)
    check('pick created a comment', (await page.locator('.dp-comment').count()) === 1)
    await page.locator('.dp-comment-note').first().fill('移动端把主按钮改成全宽。')
    check('send lives in the comment sheet', (await page.locator('.dp-toolbar .dp-send').count()) === 0)
    await page.locator('.dp-sheet').getByRole('button', { name: '发送到对话' }).click()
    await page.waitForTimeout(1500)
    const composer = await page.locator('[contenteditable="true"]').first().innerText().catch(() => '')
    check('feedback prefilled into the composer', composer.includes('设计稿预览') && composer.includes('全宽'))

    // 2b. the plugin has its own zh/en switch, defaulting to Chinese
    await page.locator('.dp-lang').selectOption('en')
    await page.waitForTimeout(500)
    check('language switch applies English', (await page.getByRole('button', { name: 'Comments' }).count()) > 0)
    await page.locator('.dp-lang').selectOption('zh')
    await page.waitForTimeout(500)
    check('language switch returns to Chinese', (await page.getByRole('button', { name: '批注' }).count()) > 0)

    // 2c. window.openai shim
    await frame.locator('body').evaluate(async () => {
      await globalThis.openai.setWidgetState({ tab: 'preview', count: 3 })
      await globalThis.openai.sendFollowUpMessage({ prompt: 'Please tighten the vertical rhythm.' })
    })
    await page.waitForTimeout(1200)
    const widgetStored = await page.evaluate(() =>
      Object.keys(window.sessionStorage).some((key) => key.startsWith('dsh.designPreview.widget:')),
    )
    check('openai widget state mirrored by the host', widgetStored)
    const composerAfter = await page.locator('[contenteditable="true"]').first().innerText().catch(() => '')
    check('openai follow-up reached the composer', composerAfter.includes('vertical rhythm'))

    // 3. carousel (generated test fixture; no longer a bundled example)
    await openFile(page, 'carousel.design.html')
    const carousel = page.frameLocator('iframe.dp-frame[title="carousel.design.html"]')
    check('carousel controls rendered', (await carousel.locator('[data-dsh-design-carousel]').count()) === 1)
    await carousel.getByRole('button', { name: '下一个变体' }).click()
    await page.waitForTimeout(700)
    check('carousel switched variant', (await page.locator('.dp-variant').innerText()) === 'Editorial')

    // 4. the Aurora example's Tweak panel changes the design (the tab stays open)
    await page.getByRole('tab', { name: /aurora-dashboard\.design\.html/ }).first().click()
    await page.waitForTimeout(800)
    const design = page.frameLocator('iframe.dp-frame[title="aurora-dashboard.design.html"]')
    await page.getByRole('button', { name: '设计控件' }).click()
    await page.waitForTimeout(400)
    const panelText = await page.locator('.dp-tweaks').innerText()
    check(
      'design controls are Chinese',
      panelText.includes('主题色') && panelText.includes('图表类型') && panelText.includes('复位'),
    )
    const before = (
      await design.locator('#aurora-app').evaluate((element) => element.style.getPropertyValue('--radius'))
    ).trim()
    const slider = page.locator('.dp-tweaks input[type=range]').first()
    await slider.focus()
    for (let index = 0; index < 3; index += 1) await slider.press('ArrowLeft')
    await page.waitForTimeout(700)
    const after = (
      await design.locator('#aurora-app').evaluate((element) => element.style.getPropertyValue('--radius'))
    ).trim()
    check('design control changed the frame', before !== after, `${before} -> ${after}`)
    await page.getByText('复位', { exact: true }).first().click()
    await page.waitForTimeout(600)
    const reset = (
      await design.locator('#aurora-app').evaluate((element) => element.style.getPropertyValue('--radius'))
    ).trim()
    check('design control reset', reset === before, `${reset} vs ${before}`)

    // 4b. every control kind applies to the design, and the design itself is interactive
    await page.locator('.dp-tweaks input[type=color]').first().fill('#ff0000')
    await page.waitForTimeout(500)
    check(
      'color control applies',
      (
        await design.locator('#aurora-app').evaluate((element) => element.style.getPropertyValue('--accent'))
      ).trim() === '#ff0000',
    )
    await page.locator('.dp-tweaks input[type=checkbox]').first().uncheck()
    await page.waitForTimeout(500)
    check(
      'toggle control applies',
      (await design.locator('#aurora-app').getAttribute('data-activity')) === 'off',
    )
    await page.locator('.dp-tweaks select').nth(3).selectOption('bar')
    await page.waitForTimeout(600)
    check('select control redraws the chart', (await design.locator('#au-chart-svg rect.au-bar').count()) > 0)
    await page.locator('.dp-tweaks select').last().selectOption('refunded')
    await page.waitForTimeout(500)
    check(
      'select control filters the orders',
      (await design.locator('#au-order-scope').innerText()).includes('已退款'),
    )
    await design.getByRole('tab', { name: '订单' }).click()
    await page.waitForTimeout(500)
    check(
      'design tabs are interactive',
      (await design.locator('#au-chart-title').innerText()).includes('订单'),
    )

    // 4c. a new file revision starts with a clean comment list
    appendFileSync(tempDesign, '\n<!-- revision 2 -->\n')
    await page.waitForTimeout(1500)
    check(
      'comments reset when the design changes',
      (await page.locator('.dp-comment').count()) === 0,
    )

    // 5. boundary fixtures: invalid UTF-8, a full document, relative assets
    await openFile(page, 'bad.design.html')
    await page.waitForTimeout(600)
    check(
      'invalid UTF-8 shows the decode error',
      (await page.locator('.dp-empty').last().innerText()).includes('UTF-8'),
    )
    check(
      'invalid UTF-8 reports not-utf8',
      (await page.locator('.dp-empty-code').last().innerText()).includes('not-utf8'),
    )

    await openFile(page, 'full.design.html')
    const full = page.frameLocator('iframe.dp-frame[title="full.design.html"]')
    await full.locator('#full-doc').waitFor({ timeout: 15_000 })
    check('full document renders', (await full.locator('#full-doc').innerText()).includes('Full document'))
    check(
      'full document script ran',
      (await full.locator('#full-status').getAttribute('data-booted')) === 'yes',
    )
    check('full document theme applied', (await full.locator('html').getAttribute('data-dsh-theme')) !== null)

    await openFile(page, 'relative.design.html')
    const relative = page.frameLocator('iframe.dp-frame[title="relative.design.html"]')
    await relative.locator('#relative-design').waitFor({ timeout: 15_000 })
    await page.waitForTimeout(900)
    check(
      'relative assets are reported',
      (await page.locator('.dp-banner').filter({ hasText: '相对资源' }).count()) === 1,
    )
    const fallback = page.getByRole('button', { name: '用内置 HTML 预览打开' })
    check('relative assets offer the built-in preview', (await fallback.count()) === 1)
    if (await fallback.count() === 1) {
      const beforeTabs = await page.getByRole('tab', { name: /relative\.design\.html/ }).count()
      await fallback.first().click()
      await page.waitForTimeout(1200)
      const afterTabs = await page.getByRole('tab', { name: /relative\.design\.html/ }).count()
      check('built-in preview opens from the relative banner', afterTabs === beforeTabs + 1)
    }

    // 6. tab-menu entry opens any html file as a design
    await page.getByRole('tab', { name: 'Files' }).first().click()
    await page.waitForTimeout(500)
    await page.getByText('plain.html', { exact: true }).first().click()
    await page.waitForTimeout(1800)
    await page.getByRole('tab', { name: /plain\.html/ }).first().click({ button: 'right' })
    await page.waitForTimeout(600)
    const item = page.getByRole('menuitem', { name: '以设计稿预览打开' })
    check('tab menu exposes the design entry', (await item.count()) === 1)
    if (await item.count()) {
      await item.click()
      await page.waitForTimeout(2000)
      check('menu opened the plain file as a design', (await page.locator('iframe.dp-frame[title="plain.html"]').count()) > 0)
    }

    check('no page errors', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 300))
    await page.screenshot({ path: join(artifacts, 'e2e-final.png') })
  } finally {
    await browser?.close()
    await stopServer(server)
    removeExampleFixtures()
    if (!keep) rmSync(home, { recursive: true, force: true })
  }
}

try {
  await main()
  if (failures.length > 0) {
    process.stderr.write(`\ne2e: ${failures.length} check(s) failed: ${failures.join(', ')}\n`)
    process.exit(1)
  }
  log('all checks passed')
} catch (error) {
  process.stderr.write(`e2e: ${error instanceof Error ? error.stack : String(error)}\n`)
  process.exit(1)
}
