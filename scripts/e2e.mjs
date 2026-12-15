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
 *   node scripts/e2e.mjs [--keep] [--port 3097] [--home <parent-directory>]
 */
import { chromium } from 'playwright-core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const keep = args.includes('--keep')
const portIndex = args.indexOf('--port')
const port = portIndex >= 0 ? Number(args[portIndex + 1]) : 3097
const homeIndex = args.indexOf('--home')
const parent = homeIndex >= 0 ? resolve(args[homeIndex + 1]) : root
const exampleDesign = join(root, 'designs', 'aurora-dashboard.design.html')
const artifacts = join(root, '.test-artifacts')
const dshBin = process.env.DSH_BIN ?? 'dsh'
const packageName = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).name

const failures = []

/**
 * The throwaway workspace contains copies of the checked-in fixtures alongside
 * the documented example and the generated carousel fixture.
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

function installFixtures(workspace) {
  mkdirSync(workspace, { recursive: true })
  for (const name of ['plain.html', 'bad.design.html', 'full.design.html', 'relative.design.html']) {
    copyFileSync(join(root, 'fixtures', name), join(workspace, name))
  }
  copyFileSync(exampleDesign, join(workspace, 'aurora-dashboard.design.html'))
  writeFileSync(join(workspace, 'carousel.design.html'), CAROUSEL_HTML)
  writeFileSync(
    join(workspace, 'script-error.design.html'),
    '<script>throw new Error("Preview setup failed")</script><p>Startup error fixture</p>',
  )
  writeFileSync(join(workspace, 'bridge-timeout.design.html'), '<p id="bridge-timeout">Bridge timeout fixture</p>')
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

function prepareProfile(profileHome, documents) {
  const init = spawnSync(dshBin, ['web', '--help'], {
    cwd: root,
    env: { ...process.env, DSH_HOME: profileHome },
    encoding: 'utf8',
  })
  if (init.status !== 0) {
    throw new Error(`could not initialize a profile: ${init.error ?? init.stderr}`)
  }
  const profile = join(profileHome, 'profiles', 'web')
  const nodeModules = join(profile, 'node_modules')
  mkdirSync(nodeModules, { recursive: true })
  symlinkSync(root, join(nodeModules, packageName), 'dir')
  const manifestPath = join(profile, 'package.json')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  manifest.dsh.profile.bundles.push(packageName)
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  writeFileSync(join(profile, 'cordis.patch.yml'), [
    '- id: workspace-controller',
    '  config:',
    `    documentsDirectory: ${JSON.stringify(documents)}`,
    '',
  ].join('\n'))
}

async function openFixtureChat(page) {
  await page.getByRole('button', { name: 'Account menu' }).click()
  await page.getByRole('menuitem', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.waitFor({ timeout: 10_000 })
  const general = page.getByRole('button', { name: 'General', exact: true })
  if (await general.count()) await general.first().click()
  await page.waitForTimeout(400)
  await settings.getByRole('button', { name: 'Import', exact: true }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Import DeepSeek chats' })
  await dialog.getByText('Upload ZIP file', { exact: true }).click()
  await dialog.locator('input[type="file"]').setInputFiles(join(root, 'fixtures', 'design-preview-chat.zip'))
  await dialog.getByRole('button', { name: 'Import', exact: true }).click()
  const session = page.getByText('Design Preview card fixture', { exact: true }).first()
  await session.waitFor({ timeout: 15_000 })
  if (await dialog.isVisible()) {
    await dialog.getByRole('button', { name: /close|done/i }).first().click()
  }
  const settingsClose = settings.getByRole('button', { name: /close/i })
  if (await settingsClose.count()) await settingsClose.first().click()
  await session.click()
}

function startServer(profileHome) {
  const child = spawn(dshBin, ['web', '--no-open', '--port', String(port), '--host', '127.0.0.1'], {
    cwd: root,
    env: { ...process.env, DSH_HOME: profileHome },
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
    child.once('error', (error) => {
      clearTimeout(timer)
      rejectReady(error)
    })
    child.once('exit', (code) => {
      clearTimeout(timer)
      rejectReady(new Error(`server exited (${code}):\n${output}`))
    })
  })
  return { child, ready }
}

async function stopServer(server) {
  if (!server?.child.pid || server.child.exitCode !== null || server.child.signalCode !== null) return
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
  const onboardingClose = page.getByRole('button', { name: 'Close', exact: true })
  if (await onboardingClose.count()) {
    await onboardingClose.first().click()
    await page.waitForTimeout(400)
  }
  const close = page.getByRole('dialog').getByRole('button', { name: /close/i })
  if (await close.count()) {
    await close.first().click()
    await page.waitForTimeout(400)
  }
}

async function expectValue(read, expected, description) {
  const deadline = Date.now() + 10_000
  let actual
  do {
    actual = await read()
    if (actual === expected) return
    await delay(100)
  } while (Date.now() < deadline)
  throw new Error(`${description}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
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
  await page.locator('[data-dpr-root]:visible').first().waitFor({ timeout: 15_000 })
  await page.waitForTimeout(1200)
}

async function main() {
  if (!existsSync(join(root, 'lib/client.js'))) {
    throw new Error('lib/client.js is missing; run `npm run build` first')
  }
  mkdirSync(artifacts, { recursive: true })
  const testDir = mkdtempSync(join(parent, '.test-home-'))
  const profileHome = join(testDir, 'dsh')
  const documents = join(testDir, 'documents')
  const workspace = join(documents, 'deepseek-harness', 'default-workspace')
  const tempDesign = join(workspace, 'aurora-dashboard.design.html')
  let server
  let browser
  try {
    log(`preparing a fresh profile under ${testDir}`)
    installFixtures(workspace)
    prepareProfile(profileHome, documents)
    log('starting dsh web')
    server = startServer(profileHome)
    const url = await server.ready
    log(`server ready on port ${port}`)
    browser = await chromium.launch()
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const pageErrors = []
    page.on('pageerror', (error) => pageErrors.push(error.message))

    await page.goto(url, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(3500)
    await dismissOverlays(page)
    await page.getByRole('treeitem', { name: 'Default workspace', exact: true }).first().waitFor({ timeout: 15_000 })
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
    const reportButton = frame.getByRole('button', { name: '查看今日报告' })
    const report = frame.getByRole('dialog', { name: '今日经营报告' })
    await reportButton.click()
    await report.waitFor()
    await report.getByRole('button', { name: '关闭' }).click()
    await report.waitFor({ state: 'hidden' })
    check('the primary action works in browse mode', true)
    await frame.getByRole('button', { name: '导出数据' }).click()
    const exportDialog = frame.getByRole('dialog', { name: '订单数据（CSV）' })
    await exportDialog.waitFor()
    check('the export action displays CSV data', (await exportDialog.getByRole('textbox').inputValue()).includes('#A-2481'))
    await exportDialog.getByRole('button', { name: '关闭' }).click()

    // 2. annotation + feedback prefill (plugin UI defaults to Chinese)
    await page.getByRole('button', { name: '标注' }).first().click()
    for (let attempt = 0; attempt < 30; attempt += 1) {
      const cursor = await frame.locator('html').evaluate((element) => element.style.cursor)
      if (cursor === 'crosshair') break
      await page.waitForTimeout(100)
    }
    await reportButton.click()
    await page.waitForTimeout(700)
    check('pick created a comment', (await page.locator('.dp-comment').count()) === 1)
    await page.locator('.dp-comment-note').first().fill('移动端把主按钮改成全宽。')
    check('send lives in the comment sheet', (await page.locator('.dp-toolbar .dp-send').count()) === 0)
    await page.locator('.dp-sheet').getByRole('button', { name: '发送到对话' }).click()
    await page.waitForTimeout(1500)
    const composer = await page.locator('[contenteditable="true"]').first().innerText().catch(() => '')
    check('feedback prefilled into the composer', composer.includes('设计稿预览') && composer.includes('全宽'))
    await page.locator('.dp-sheet').waitFor({ state: 'hidden' })
    await reportButton.click()
    await report.waitFor()
    await report.getByRole('button', { name: '关闭' }).click()
    check('the same action works after sending the comment', true)
    await reportButton.click()
    const auroraFrame = page.locator('iframe.dp-frame[title="aurora-dashboard.design.html"]')
    const priorFrame = await auroraFrame.getAttribute('src')
    await page.getByRole('button', { name: '重新加载', exact: true }).click()
    await expectValue(async () => (await auroraFrame.getAttribute('src')) !== priorFrame, true, 'manual reload rebuilt the frame')
    await frame.locator('#aurora-app').waitFor()
    await report.waitFor({ state: 'hidden' })
    check('manual reload reset the running design with unchanged HTML', true)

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
    await page.emulateMedia({ colorScheme: 'dark' })
    await carousel.locator('html[data-dsh-theme="dark"]').waitFor()
    await page.getByRole('button', { name: '手机', exact: true }).click()
    await page.getByRole('button', { name: '标注', exact: true }).click()
    await carousel.locator('html[style*="crosshair"]').waitFor()
    await carousel.getByRole('heading', { name: 'Editorial checkout' }).click()
    await page.locator('.dp-comment-note').waitFor()
    await page.locator('.dp-sheet').getByRole('button', { name: '关闭', exact: true }).click()
    await page.emulateMedia({ colorScheme: 'light' })
    await carousel.locator('html[data-dsh-theme="light"]').waitFor()
    await page.getByRole('button', { name: '铺满', exact: true }).click()
    await carousel.getByRole('button', { name: '上一个变体' }).click()
    await page.getByRole('button', { name: '桌面', exact: true }).click()
    await page.getByRole('button', { name: '批注', exact: true }).click()
    await page.locator('.dp-comment-index').click()
    await carousel.getByRole('heading', { name: 'Editorial checkout' }).waitFor()
    await carousel.locator('html[data-dsh-theme="dark"]').waitFor()
    await expectValue(
      () => page.locator('iframe.dp-frame[title="carousel.design.html"]').evaluate((iframe) => iframe.clientWidth),
      390,
      'locating restored the saved mobile viewport',
    )
    await page.getByRole('button', { name: '返回预览视图', exact: true }).click()
    await carousel.locator('html[data-dsh-theme="light"]').waitFor()
    await carousel.getByRole('heading', { name: 'Compact checkout' }).waitFor()
    check('locating restored the saved variant, mobile viewport and theme', true)
    const carouselComment = page.locator('.dp-comment')
    await carouselComment.locator('.dp-comment-note').fill('保留这条批注')
    await carousel.getByRole('heading', { name: 'Editorial checkout', includeHidden: true }).evaluate((element) => {
      element.textContent = 'Replaced heading'
    })
    await carouselComment.locator('.dp-comment-index').click()
    await carouselComment.getByText('当前视图中无法唯一定位这个元素。').waitFor()
    await carouselComment.getByRole('button', { name: '重新选点' }).click()
    await carousel.locator('html[style*="crosshair"]').waitFor()
    await carousel.getByRole('heading', { name: 'Replaced heading' }).click()
    await expectValue(() => carouselComment.locator('.dp-comment-note').inputValue(), '保留这条批注', 'reselection preserved the note')
    await carouselComment.getByText('Replaced heading', { exact: true }).waitFor()
    check('reselecting an unresolved annotation keeps its text', true)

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

    // 4c. Assert each document revision loaded before inspecting its comments.
    const preview = page.locator('[data-dpr-root]').filter({
      has: page.locator('iframe.dp-frame[title="aurora-dashboard.design.html"]'),
    })
    await preview.getByRole('button', { name: '批注', exact: true }).click()
    const comments = preview.locator('.dp-sheet .dp-comment')
    const note = comments.locator('.dp-comment-note')
    await expectValue(() => comments.count(), 1, 'original version has one comment')
    const originalNote = await note.inputValue()
    // Capture live control and widget state, then change both before locating.
    await design.locator('body').evaluate(async () => {
      window.addEventListener('openai:set_globals', (event) => {
        if (!Object.hasOwn(event.detail.globals, 'widgetState')) return
        document.body.dataset.fixtureFilter = event.detail.globals.widgetState?.filter ?? 'none'
      })
      await globalThis.openai.setWidgetState({ filter: 'marked' })
    })
    await preview.locator('.dp-sheet').getByRole('button', { name: '关闭', exact: true }).click()
    await preview.getByRole('button', { name: '标注', exact: true }).click()
    await design.locator('html[style*="crosshair"]').waitFor()
    await design.getByRole('button', { name: '查看今日报告' }).click()
    const secondComment = comments.last()
    await secondComment.locator('.dp-comment-note').fill('标注时只看已退款')
    await preview.locator('.dp-sheet').getByRole('button', { name: '关闭', exact: true }).click()
    await preview.getByRole('button', { name: '设计控件', exact: true }).click()
    await preview.locator('.dp-tweaks select').last().selectOption('all')
    await expectValue(async () => (await design.locator('#au-order-scope').innerText()).includes('全部状态'), true, 'the filter changed')
    await design.locator('body').evaluate(() => globalThis.openai.setWidgetState({ filter: 'changed' }))
    await preview.getByRole('button', { name: '批注', exact: true }).click()
    await secondComment.locator('.dp-comment-index').click()
    await expectValue(async () => (await design.locator('#au-order-scope').innerText()).includes('已退款'), true, 'locate restored the saved filter')
    await expectValue(() => design.locator('body').getAttribute('data-fixture-filter'), 'marked', 'locate published the saved widget state')
    await secondComment.getByRole('button', { name: '删除批注' }).click()
    await expectValue(() => comments.count(), 1, 'only the original note remains')
    await preview.getByRole('button', { name: '返回预览视图' }).click()
    await expectValue(async () => (await design.locator('#au-order-scope').innerText()).includes('全部状态'), true, 'return restored the previous filter')
    await expectValue(() => design.locator('body').getAttribute('data-fixture-filter'), 'changed', 'return restored the previous widget state')
    check('locate restored the Tweak filter and the authored widget state', true)

    await page.evaluate(() => {
      const originalSetItem = Storage.prototype.setItem
      window.restoreCommentStorage = () => { Storage.prototype.setItem = originalSetItem }
      Storage.prototype.setItem = function (key, value) {
        if (key.startsWith('dsh.designPreview.comment:')) throw new DOMException('Fixture quota', 'QuotaExceededError')
        return originalSetItem.call(this, key, value)
      }
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
        writeText() { return Promise.reject(new Error('Fixture clipboard is unavailable')) },
      } })
    })
    try {
      await note.fill('浏览器写入失败时仍可复制')
      const unsaved = preview.locator('.dp-banner').filter({ hasText: '部分改动仅保留在本页' })
      await unsaved.waitFor()
      await unsaved.getByRole('button', { name: '复制 Markdown' }).click()
      const markdown = preview.getByRole('textbox', { name: '批注 Markdown' })
      await expectValue(async () => (await markdown.inputValue()).includes('浏览器写入失败时仍可复制'), true, 'Markdown remains available for manual copy')
      await page.evaluate(() => window.restoreCommentStorage())
      await unsaved.getByRole('button', { name: '重试保存' }).click()
      await unsaved.waitFor({ state: 'hidden' })
      check('the storage warning exposes export and retry', true)
    } finally {
      await page.evaluate(() => {
        window.restoreCommentStorage()
        delete window.restoreCommentStorage
        delete navigator.clipboard
      })
    }
    await note.fill(originalNote)
    const original = readFileSync(tempDesign, 'utf8')
    const revised = original.replace('id="aurora-app"', 'id="aurora-app" data-e2e-revision="2"')
    if (revised === original) throw new Error('could not mark the Aurora fixture with its new revision')
    writeFileSync(tempDesign, revised)
    const app = design.locator('#aurora-app')
    await expectValue(() => app.getAttribute('data-e2e-revision'), '2', 'edited document loaded')
    await expectValue(() => comments.count(), 0, 'edited document has its own comment list')
    writeFileSync(tempDesign, original)
    await expectValue(() => app.getAttribute('data-e2e-revision'), null, 'original document loaded again')
    await expectValue(() => comments.count(), 1, 'original document restored its comment')
    check('original comment text survived the version change', (await note.inputValue()) === originalNote)

    // A failed read of a previously loaded file removes the running preview.
    const activePreview = page.locator('[data-dp-seat="tab"]:visible')
    writeFileSync(tempDesign, readFileSync(join(root, 'fixtures', 'bad.design.html')))
    try {
      const readError = activePreview.locator('.dp-empty-code').filter({ hasText: 'not-utf8' })
      await readError.waitFor({ timeout: 15_000 })
      await activePreview.locator('iframe.dp-frame').waitFor({ state: 'detached' })
      check('failed reload disables annotation and keeps the same file comments',
        !(await activePreview.getByRole('button', { name: '标注', exact: true }).isEnabled()) &&
        await activePreview.locator('.dp-comment .dp-comment-note').inputValue() === originalNote)
    } finally {
      writeFileSync(tempDesign, original)
    }
    await activePreview.getByRole('button', { name: '重试', exact: true }).click()
    await app.waitFor({ timeout: 15_000 })
    await expectValue(() => note.inputValue(), originalNote, 'original note is available after recovery')
    check('preview recovers after valid content returns', true)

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

    await page.evaluate((file) => {
      localStorage.setItem(`dsh.designPreview.comments:abs:${file}`, JSON.stringify({
        v: 1,
        comments: [{
          id: 'legacy-comment',
          kind: 'element',
          selector: '#full-doc',
          snapshot: { tag: 'main', text: 'Full document', classes: [], styles: {} },
          note: '旧版审阅内容',
          createdAt: 1,
        }],
      }))
    }, join(workspace, 'full.design.html'))
    await openFile(page, 'full.design.html')
    const full = page.frameLocator('iframe.dp-frame[title="full.design.html"]')
    await full.locator('#full-doc').waitFor({ timeout: 15_000 })
    check('full document renders', (await full.locator('#full-doc').innerText()).includes('Full document'))
    check(
      'full document script ran',
      (await full.locator('#full-status').getAttribute('data-booted')) === 'yes',
    )
    check('full document theme applied', (await full.locator('html').getAttribute('data-dsh-theme')) !== null)
    const fullPreview = page.locator('[data-dpr-root]').filter({ has: page.locator('iframe.dp-frame[title="full.design.html"]') })
    await fullPreview.getByRole('button', { name: '批注', exact: true }).click()
    await expectValue(() => fullPreview.locator('.dp-comment').count(), 0, 'the legacy comment is separate from the current list')
    await fullPreview.getByText('旧版批注（1）', { exact: true }).click()
    await fullPreview.getByText('旧版审阅内容', { exact: true }).waitFor()
    await fullPreview.getByRole('button', { name: '导入当前版本（1）' }).click()
    await expectValue(() => fullPreview.locator('.dp-comment-note').inputValue(), '旧版审阅内容', 'import restored the legacy comment')

    await openFile(page, 'script-error.design.html')
    const earlyError = page.locator('.dp-banner.is-error').filter({ hasText: 'Preview setup failed' })
    await earlyError.waitFor()
    check('a startup error before the bridge connects is visible', true)

    await page.evaluate(() => {
      const blockHello = (event) => {
        const frame = document.querySelector('iframe.dp-frame[title="bridge-timeout.design.html"]')
        if (frame && event.source === frame.contentWindow && event.data?.type === 'hello') event.stopImmediatePropagation()
      }
      window.addEventListener('message', blockHello, true)
      window.restoreBridge = () => window.removeEventListener('message', blockHello, true)
    })
    await openFile(page, 'bridge-timeout.design.html')
    const timeout = page.locator('.dp-banner').filter({ hasText: '标注和设计控件未连接。' })
    await timeout.waitFor({ timeout: 15_000 })
    await page.evaluate(() => window.restoreBridge())
    await timeout.getByRole('button', { name: '重试', exact: true }).click()
    await timeout.waitFor({ state: 'hidden' })
    await expectValue(() => page.getByRole('button', { name: '标注', exact: true }).isEnabled(), true, 'retry restored bridge readiness')
    check('bridge timeout gives a working retry', true)

    await openFile(page, 'relative.design.html')
    const relative = page.frameLocator('iframe.dp-frame[title="relative.design.html"]')
    await relative.locator('#relative-design').waitFor({ timeout: 15_000 })
    await page.waitForTimeout(900)
    check(
      'relative assets are reported',
      (await page.locator('.dp-banner').filter({ hasText: '相对资源' }).count()) === 1,
    )
    await page.getByText('查看资源路径', { exact: true }).click()
    await page.getByText('./missing.css', { exact: true }).waitFor()
    await page.getByText('./missing.png', { exact: true }).waitFor()
    await page.getByText('查看资源路径', { exact: true }).click()
    check('relative resource paths are visible in the diagnostics', true)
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

    // 7. Load a fixed assistant reply through DSH's regular chat import.
    await openFixtureChat(page)
    const card = page.locator('[data-dpr-card]').filter({ hasText: 'Fixture Aurora' })
    await card.waitFor({ timeout: 15_000 })
    const cardFrame = card.frameLocator('iframe.dp-frame')
    const cardReportButton = cardFrame.getByRole('button', { name: '查看今日报告' })
    const cardReport = cardFrame.getByRole('dialog', { name: '今日经营报告' })
    await cardReportButton.click()
    await cardReport.waitFor()
    await cardReport.getByRole('button', { name: '关闭', exact: true }).click()
    await card.getByRole('button', { name: '标注', exact: true }).click()
    await cardFrame.locator('html[style*="crosshair"]').waitFor()
    await cardReportButton.click()
    const cardNote = card.locator('.dp-comment-note').last()
    await cardNote.fill('从对话卡片写入的批注')
    await card.locator('.dp-sheet').getByRole('button', { name: '关闭', exact: true }).click()
    await cardFrame.locator('html[style*="crosshair"]').waitFor({ state: 'hidden' })
    await cardReportButton.click()
    await cardReport.waitFor()
    await cardReport.getByRole('button', { name: '关闭', exact: true }).click()
    await card.getByRole('button', { name: '在右栏打开', exact: true }).click()
    const cardSidebar = page.locator('[data-dp-seat="tab"]').filter({
      has: page.locator('iframe.dp-frame[title="aurora-dashboard.design.html"]'),
    })
    await cardSidebar.getByRole('button', { name: '批注', exact: true }).click()
    await expectValue(
      async () => (await cardSidebar.locator('.dp-comment-note').evaluateAll((notes) =>
        notes.map((note) => note.value),
      )).includes('从对话卡片写入的批注'),
      true,
      'the sidebar received the same comment as the inline card',
    )
    check('inline card renders, restores normal clicks and shares comments with the sidebar', true)

    const unexpectedErrors = pageErrors.filter((message) => message !== 'Preview setup failed')
    check('no unexpected page errors', unexpectedErrors.length === 0, unexpectedErrors.join(' | ').slice(0, 300))
    await page.screenshot({ path: join(artifacts, 'e2e-final.png') })
  } finally {
    try {
      await browser?.close()
    } finally {
      await stopServer(server)
      if (!keep) rmSync(testDir, { recursive: true, force: true })
    }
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
