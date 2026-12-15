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
 * The review loop is exercised in the same profile:
 *   - the review-first UI drives the host `design-preview` session command
 *     (threads, resolve/reopen, drafts, versions, agent notes, annotation
 *     shapes and evidence);
 *   - a test-only probe plugin inserted through a `--patch` overlay registers
 *     the `e2e-tool` session command, which executes the real registered
 *     `design_preview` and `design_preview_qa` tools through
 *     `ctx.tools.execute` and writes their canonical value + rendered content
 *     blocks to a temp JSONL file. The browser submits that command from the
 *     composer, so the agent-side round-trip (including Chromium QA and image
 *     attachments) is verified without a model call.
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
const probeCommand = 'e2e-tool'
const reviewFixtureName = 'review-loop.design.html'
const reviewFixtureTitle = 'Review Loop Fixture'
const reviewChatTitle = 'Review loop fixture chat'
const qaIssuesFixtureName = 'qa-issues.design.html'
const reviewDesignPath = (workspace) => join(workspace, reviewFixtureName)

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

/**
 * The review-loop fixture. Every element the e2e targets has a unique id and
 * text so element picks, snapshots, diff matching and version restores stay
 * deterministic. `data-revision` is flipped in place to create a second real
 * content revision.
 */
const REVIEW_FIXTURE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Review loop fixture</title>
    <style>
      html, body { margin: 0; padding: 0; font-family: ui-sans-serif, system-ui, sans-serif; background: #f6f7fb; color: #16181d; }
      #review-app { max-width: 760px; margin: 0 auto; padding: 26px 24px; display: flex; flex-direction: column; gap: 12px; }
      h1 { margin: 0; font-size: 24px; }
      p { margin: 0; color: #5f6675; line-height: 1.45; }
      .row { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; margin-top: 6px; }
      button { padding: 10px 16px; border-radius: 10px; border: 0; background: #6c5ce7; color: #fff; font: inherit; cursor: pointer; }
      button.secondary { background: #eef1f7; color: #2b3040; }
      .chip { display: inline-flex; padding: 4px 10px; border-radius: 999px; background: #e6f6f1; color: #0f8a5f; font-size: 12px; }
      .card { padding: 14px; border: 1px solid #e5e8f0; border-radius: 12px; background: #fff; }
    </style>
  </head>
  <body>
    <main id="review-app" data-revision="1">
      <h1 id="review-title">Review loop fixture</h1>
      <p id="review-copy">A small page used by the end-to-end test for threads, resolve, agent notes, annotations and versions.</p>
      <div class="row">
        <button id="primary-action" type="button">Primary action</button>
        <button id="secondary-action" class="secondary" type="button">Secondary</button>
        <span id="status-chip" class="chip">Ready</span>
      </div>
      <section class="card">
        <p id="card-copy">A review target card with a distinct text snapshot.</p>
      </section>
    </main>
  </body>
</html>
`

/** A QA fixture that trips every structural check the QA tool reports. */
const QA_ISSUES_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>QA issues fixture</title>
    <style>
      html, body { margin: 0; padding: 0; }
      .wide { width: 1600px; height: 40px; background: #eef1f7; }
    </style>
  </head>
  <body>
    <div class="wide">Deliberately wider than the desktop viewport</div>
    <img src="./missing.png" alt="missing" />
    <script>
      console.error('QA fixture console error')
      throw new Error('QA fixture page error')
    </script>
  </body>
</html>
`

// ---- Minimal store-only ZIP writer for the generated review chat export ----

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[index] = value >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC32_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/** Build a valid uncompressed ZIP archive from name/UTF-8-string entries. */
function createZip(entries) {
  const localParts = []
  const centralParts = []
  let offset = 0
  for (const { name, content } of entries) {
    const nameBytes = Buffer.from(name, 'utf8')
    const data = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8')
    const checksum = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(0, 10)
    local.writeUInt16LE(0x21, 12)
    local.writeUInt32LE(checksum, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(nameBytes.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, nameBytes, data)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(0, 12)
    central.writeUInt16LE(0x21, 14)
    central.writeUInt32LE(checksum, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(nameBytes.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, nameBytes)
    offset += local.length + nameBytes.length + data.length
  }
  const centralDirectory = Buffer.concat(centralParts)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralDirectory.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)
  return Buffer.concat([...localParts, centralDirectory, end])
}

/**
 * Generate a second DSH chat export whose assistant reply shows the review
 * fixture. Importing it gives the review loop a real chat session (so the
 * composer and command rows are visible) without touching the checked-in
 * Aurora card fixture or needing a Files tab.
 */
function writeReviewChatZip(testDir) {
  const sessionId = '8a1f6c2e-3b7d-4c0a-9f2e-1d2a3b4c5d6e'
  const fence = [
    '```design-preview',
    `path: ${reviewFixtureName}`,
    `title: ${reviewFixtureTitle}`,
    'height: 640',
    '```',
  ].join('\n')
  const manifest = `${JSON.stringify({ export_format_version: 3 }, null, 2)}\n`
  const index = `${JSON.stringify([
    { id: sessionId, inserted_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' },
  ], null, 2)}\n`
  const session = `${JSON.stringify({
    id: sessionId,
    title: reviewChatTitle,
    current_message_id: 2,
    inserted_at: '2026-01-01T00:00:00Z',
    messages: [
      {
        id: 1,
        parent_id: null,
        role: 'USER',
        status: 'FINISHED',
        inserted_at: '2026-01-01T00:00:00Z',
        fragments: [{ type: 'REQUEST', content: 'Show the review loop fixture.' }],
      },
      {
        id: 2,
        parent_id: 1,
        role: 'ASSISTANT',
        status: 'FINISHED',
        inserted_at: '2026-01-01T00:00:00Z',
        fragments: [{ type: 'RESPONSE', content: fence }],
      },
    ],
  }, null, 2)}\n`
  const zipPath = join(testDir, 'review-loop-chat.zip')
  writeFileSync(zipPath, createZip([
    { name: 'manifest.json', content: manifest },
    { name: 'chat_session_index.json', content: index },
    { name: `chat_sessions/${sessionId}.json`, content: session },
  ]))
  return zipPath
}

/**
 * Test-only DSH plugin: a session command that executes a registered tool
 * through the real Host tool pipeline and records its canonical value and
 * rendered content blocks. It lives only in the throwaway profile's `--patch`
 * overlay.
 */
const PROBE_PLUGIN_SOURCE = `import { appendFileSync } from 'node:fs'

export const name = 'e2e-probe'
export const inject = ['commands', 'tools']

export function apply(ctx, config) {
  const output = config?.output
  ctx.commands.register({
    name: '${probeCommand}',
    description: 'E2E-only: execute a registered DSH tool and record its result.',
    input: { hint: '{"id":"...","tool":"design_preview","args":{...}}' },
    handler: async (invocation) => {
      const raw = invocation.rawInput.trim()
      let request
      try {
        request = JSON.parse(raw)
      } catch {
        return { kind: 'error', text: '${probeCommand}: invalid JSON' }
      }
      const id = String(request.id ?? Date.now())
      const tool = String(request.tool ?? '')
      const args = request.args ?? {}
      const record = { id, tool, args, startedAt: Date.now() }
      try {
        const batch = await ctx.tools.execute({
          calls: [{ type: 'tool-call', id: 'e2e-' + id, name: tool, arguments: JSON.stringify(args) }],
          signal: invocation.signal,
          agent: invocation.agent,
        })
        const result = batch.results?.[0]?.result
        record.finishedAt = Date.now()
        if (result) {
          record.isError = result.isError
          record.content = result.content
          if (result.isError) record.error = result.error
          else record.value = result.value
        } else {
          record.isError = true
          record.error = { message: 'tool batch returned no result' }
        }
      } catch (error) {
        record.finishedAt = Date.now()
        record.isError = true
        record.error = { message: String(error?.stack ?? error) }
      }
      if (output) appendFileSync(output, JSON.stringify(record) + '\\n')
      if (record.isError) {
        return { kind: 'error', text: '${probeCommand} ' + id + ' error: ' + String(record.error?.message ?? record.error).slice(0, 160) }
      }
      return { kind: 'success', text: '${probeCommand} ' + id + ' ok: ' + tool }
    },
  })
}
`

function installFixtures(workspace) {
  mkdirSync(workspace, { recursive: true })
  for (const name of ['plain.html', 'bad.design.html', 'full.design.html', 'relative.design.html']) {
    copyFileSync(join(root, 'fixtures', name), join(workspace, name))
  }
  copyFileSync(exampleDesign, join(workspace, 'aurora-dashboard.design.html'))
  writeFileSync(join(workspace, 'carousel.design.html'), CAROUSEL_HTML)
  writeFileSync(join(workspace, reviewFixtureName), REVIEW_FIXTURE_HTML)
  writeFileSync(join(workspace, qaIssuesFixtureName), QA_ISSUES_HTML)
  writeFileSync(
    join(workspace, 'script-error.design.html'),
    '<script>throw new Error("Preview setup failed")</script><p>Startup error fixture</p>',
  )
  writeFileSync(join(workspace, 'bridge-timeout.design.html'), '<p id="bridge-timeout">Bridge timeout fixture</p>')
}

/**
 * Write the test-only probe plugin next to the throwaway profile and return the
 * `--patch` overlay and result JSONL paths. The plugin gets its own package
 * directory so the DSH client-module registry does not mistake it for a second
 * copy of this plugin.
 */
function writeProbePlugin(testDir) {
  const probeDir = join(testDir, 'e2e-probe')
  mkdirSync(probeDir, { recursive: true })
  const output = join(testDir, 'probe-results.jsonl')
  writeFileSync(
    join(probeDir, 'package.json'),
    `${JSON.stringify({ name: 'e2e-probe', version: '1.0.0', private: true, type: 'module' }, null, 2)}\n`,
  )
  writeFileSync(join(probeDir, 'e2e-probe.mjs'), PROBE_PLUGIN_SOURCE)
  const patchFile = join(probeDir, 'e2e-probe.patch.yml')
  writeFileSync(
    patchFile,
    [
      '- insert:',
      '    - id: e2e-probe',
      "      name: './e2e-probe.mjs'",
      `      config: ${JSON.stringify({ output })}`,
      '',
    ].join('\n'),
  )
  return { patchFile, output }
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

/**
 * Import a DeepSeek chat ZIP through the DSH 0.3 settings UI and open the
 * imported session. The import result dialog ("Imported 1 session…" + Done) is
 * dismissed before the session list shows the new entry.
 */
async function importChatSession(page, zipPath, sessionTitle) {
  log(`importing chat export: ${sessionTitle}`)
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
  await dialog.locator('input[type="file"]').setInputFiles(zipPath)
  await dialog.getByRole('button', { name: 'Import', exact: true }).click()
  // DSH 0.3 reports the import result ("Imported 1 session into Default
  // workspace.") with a Done button; the imported session is listed once that
  // result is dismissed.
  const done = dialog.getByRole('button', { name: 'Done', exact: true })
  const imported = dialog.getByText(/Imported \d+ session/i)
  await Promise.race([
    done.waitFor({ timeout: 45_000 }).catch(() => {}),
    imported.waitFor({ timeout: 45_000 }).catch(() => {}),
  ])
  await page.waitForTimeout(300)
  if (await dialog.isVisible().catch(() => false)) {
    const closeImport = dialog.getByRole('button', { name: /^(Done|Close|关闭|完成)$/i })
    if (await closeImport.count()) await closeImport.first().click()
    await page.waitForTimeout(500)
    if (await dialog.isVisible().catch(() => false)) {
      const dialogClose = dialog.locator('button[aria-label="Close"]')
      if (await dialogClose.count()) await dialogClose.first().click()
    }
  }
  const settingsClose = settings.getByRole('button', { name: /close/i })
  if (await settingsClose.count()) await settingsClose.first().click()
  const session = page.getByText(sessionTitle, { exact: true }).first()
  try {
    await session.waitFor({ timeout: 10_000 })
  } catch {
    // DSH's session list can miss the import event while the Settings modal is
    // open; a page reload re-reads the workspace and lists the imported session.
    log(`session "${sessionTitle}" was not listed after import; reloading the app`)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(3500)
    await dismissOverlays(page)
    await page.getByRole('treeitem', { name: 'Default workspace', exact: true }).first().waitFor({ timeout: 15_000 })
    await dismissOverlays(page)
    await session.waitFor({ timeout: 20_000 })
  }
  await session.click()
}

async function openFixtureChat(page) {
  await importChatSession(page, join(root, 'fixtures', 'design-preview-chat.zip'), 'Design Preview card fixture')
}

/**
 * Import the generated review chat, open its card in the right sidebar, and
 * wait for the review-first tab to connect. Running the review in the tab keeps
 * it mounted while command rows accumulate in the chat.
 */
async function openReviewChat(page, zipPath) {
  await importChatSession(page, zipPath, reviewChatTitle)
  const card = page.locator('[data-dpr-card]').filter({ hasText: reviewFixtureTitle }).first()
  await card.waitFor({ timeout: 20_000 })
  await card.getByRole('button', { name: '在右栏打开', exact: true }).click()
  const reviewRoot = page.locator('[data-dp-seat="tab"]:visible').filter({
    has: page.locator(`iframe.dp-frame[title="${reviewFixtureName}"]`),
  })
  await reviewRoot.waitFor({ timeout: 15_000 })
  const frame = page.frameLocator(`iframe.dp-frame[title="${reviewFixtureName}"]`)
  await frame.locator('#review-app').waitFor({ timeout: 15_000 })
  await reviewRoot.locator('[data-dp-sync="online"]').waitFor({ timeout: 15_000 })
  await reviewRoot.locator('[data-dp-mode="review"]:not([disabled])').waitFor({ timeout: 15_000 })
  return { reviewRoot, frame }
}

function startServer(profileHome, patchFile) {
  const patchArgs = patchFile === undefined ? [] : ['--patch', patchFile]
  const child = spawn(dshBin, ['web', ...patchArgs, '--no-open', '--port', String(port), '--host', '127.0.0.1'], {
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
  const onboardingClose = page.locator('button[aria-label="Close"]:not([data-dockkit-tab-close])')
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
  await dismissOverlays(page)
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

// ---- Review-loop, tool and QA helpers -------------------------------------

function reviewStoreFile(profileHome) {
  return join(profileHome, 'cache', 'design-preview', 'reviews.json')
}

function readReviewStore(profileHome) {
  const file = reviewStoreFile(profileHome)
  if (!existsSync(file)) return { v: 1, designs: {} }
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return { v: 1, designs: {} }
  }
}

function reviewDesign(profileHome, designPath) {
  return readReviewStore(profileHome).designs?.[designPath]
}

/** Poll a read function until the predicate accepts its value. */
async function waitForCondition(read, predicate, description, timeoutMs = 12_000) {
  const deadline = Date.now() + timeoutMs
  let last
  do {
    try {
      last = await read()
    } catch {
      last = undefined
    }
    if (predicate(last)) return last
    await delay(120)
  } while (Date.now() < deadline)
  let detail = ''
  try {
    detail = JSON.stringify(last)?.slice(0, 400) ?? String(last)
  } catch {
    detail = String(last)
  }
  throw new Error(`${description}: condition not met; last=${detail}`)
}

/** Poll a read and return the first truthy value produced by `match`. */
async function waitForMatch(read, match, description, timeoutMs = 12_000) {
  const deadline = Date.now() + timeoutMs
  let last
  do {
    try {
      last = await read()
    } catch {
      last = undefined
    }
    let matched
    try {
      matched = await match(last)
    } catch {
      matched = undefined
    }
    if (matched) return matched
    await delay(120)
  } while (Date.now() < deadline)
  let detail = ''
  try {
    detail = JSON.stringify(last)?.slice(0, 400) ?? String(last)
  } catch {
    detail = String(last)
  }
  throw new Error(`${description}: no match; last=${detail}`)
}

function normalizeText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim()
}

async function readText(locator) {
  try {
    if ((await locator.count()) === 0) return ''
    return normalizeText(await locator.first().textContent())
  } catch {
    return ''
  }
}

/** Wait until a locator's normalized text includes a fragment. */
async function expectText(locator, includes, description, timeoutMs = 10_000) {
  return waitForCondition(() => readText(locator), (text) => text.includes(includes), description, timeoutMs)
}

/** Read every DSH command row currently in the chat DOM (title + summary). */
async function commandRows(page) {
  return page.locator('div[data-variant="others"]').evaluateAll((rows) =>
    rows.map((row) => ({
      text: (row.textContent ?? '').replace(/\s+/g, ' ').trim(),
      state: row.getAttribute('data-state') ?? '',
    })),
  )
}

async function waitForCommandRow(page, includes, description, timeoutMs = 15_000) {
  return waitForCondition(
    () => commandRows(page),
    (rows) => rows.some((row) => row.text.includes(includes)),
    description,
    timeoutMs,
  )
}

async function waitForProbeRecord(output, id, timeoutMs = 30_000) {
  return waitForCondition(
    () => {
      if (!existsSync(output)) return null
      const lines = readFileSync(output, 'utf8').split('\n').filter((line) => line.trim().length > 0)
      for (const line of lines) {
        try {
          const record = JSON.parse(line)
          if (record.id === id) return record
        } catch {
          // A partial line while the probe is writing; try again.
        }
      }
      return null
    },
    (record) => record !== null,
    `probe record ${id}`,
    timeoutMs,
  )
}

/**
 * Submit a slash command from the real chat composer. The composer preset
 * notice covers the editor on some sessions; clicking it steps it aside and
 * focuses the editor. Typing the command name then its arguments matches the
 * same path the plugin UI uses for `design-preview`.
 */
async function submitComposerLine(page, line) {
  const notice = page.getByRole('note').filter({ hasText: /switch modes|切换模式|会話を始める|会话模式/ })
  if ((await notice.count()) > 0 && (await notice.first().isVisible())) {
    await notice.first().click({ timeout: 3_000 }).catch(() => {})
    await page.waitForTimeout(250)
  }
  const composer = page.locator('[data-composer-input="true"]:visible').last()
  await composer.waitFor({ timeout: 10_000 })
  const box = await composer.boundingBox()
  await composer.click({ position: { x: 12, y: 8 }, timeout: 5_000 }).catch(async () => {
    if (box) await page.mouse.click(box.x + 12, box.y + 8)
    await composer.evaluate((element) => element.focus())
  })
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Backspace')
  await page.waitForTimeout(200)
  const match = /^\/([A-Za-z0-9_-]+)\s*/.exec(line)
  if (!match) throw new Error(`not a slash command: ${line.slice(0, 80)}`)
  await page.keyboard.type(`/${match[1]} `)
  await page.waitForTimeout(500)
  const rest = line.slice(match[0].length)
  if (rest.length > 0) await page.keyboard.insertText(rest)
  await page.waitForTimeout(450)
  // Close the slash menu if it exposed candidates for the argument text.
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(400)
}

/** Execute one registered tool through the e2e probe command and return its record. */
async function probeCall(page, probe, request, timeoutMs = 30_000) {
  await submitComposerLine(page, `/${probeCommand} ${JSON.stringify(request)}`)
  return waitForProbeRecord(probe.output, request.id, timeoutMs)
}

/** Ask the review surface to re-read host state immediately (window focus path). */
async function refreshReview(page) {
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.waitForTimeout(300)
}

function attachmentPathFor(profileHome, attachmentId) {
  const hash = String(attachmentId ?? '').replace(/^sha256:/, '')
  if (!/^[0-9a-f]{16,}$/i.test(hash)) return undefined
  return join(profileHome, 'attachments', 'v1', 'objects', hash.slice(0, 2), hash)
}

function pngInfo(bytes) {
  if (bytes.length < 24 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return undefined
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

/**
 * Exercise the P0/P1 review loop on the dedicated fixture: review-first UI,
 * drawn shapes and drafts, threads, resolve/reopen, agent tool round-trips
 * (including workspace-relative paths and omitted revisions), agent waiting,
 * a real content revision, and version history/diff/reopen/restore.
 */
async function runReviewLoop(page, opts) {
  const { profileHome, workspace, probe, reviewChatZip } = opts
  const reviewPath = reviewDesignPath(workspace)
  const relativePath = reviewFixtureName
  const reviewRoot = page.locator('[data-dp-seat="tab"]:visible').filter({
    has: page.locator(`iframe.dp-frame[title="${reviewFixtureName}"]`),
  })
  const frame = page.frameLocator(`iframe.dp-frame[title="${reviewFixtureName}"]`)
  const commentsSurface = reviewRoot.locator('[data-dp-surface="comments"]')
  const notesSurface = reviewRoot.locator('[data-dp-surface="notes"]')
  const versionsSurface = reviewRoot.locator('[data-dp-surface="versions"]')
  const commentCards = reviewRoot.locator('li.dp-comment[data-dp-comment]')
  const stateR1 = () => reviewDesign(profileHome, reviewPath)?.states?.[r1]

  await openReviewChat(page, reviewChatZip)
  await reviewRoot.waitFor({ timeout: 15_000 })
  await frame.locator('#review-app').waitFor({ timeout: 15_000 })
  await reviewRoot.locator('[data-dp-sync="online"]').waitFor({ timeout: 15_000 })
  await reviewRoot.locator('[data-dp-mode="review"]:not([disabled])').waitFor({ timeout: 15_000 })

  const firstEntry = await waitForCondition(
    () => reviewDesign(profileHome, reviewPath),
    (entry) => entry !== undefined && Object.keys(entry.states ?? {}).some((key) => key !== 'current'),
    'host review store initialized for the review fixture',
  )
  const r1 = Object.keys(firstEntry.states).find((key) => key !== 'current')
  if (!r1) throw new Error('could not determine the first review revision')
  await expectText(reviewRoot.locator('[data-dp-version-chip]'), 'v1', 'header version chip shows v1')
  await waitForCommandRow(page, 'design-preview', 'initial review-state command row', 10_000)
  check(
    'the review UI logs design-preview command rows in the chat',
    (await commandRows(page)).some((row) => row.text.startsWith('design-preview') && row.state === 'ok'),
  )

  // ---- review-first UI ----------------------------------------------------
  check(
    'review-first header shows title, version, context, review state and sync state',
    (await readText(reviewRoot.locator('.dp-header-title'))).includes('review-loop') &&
      (await readText(reviewRoot.locator('[data-dp-context]'))).includes('铺满') &&
      (await readText(reviewRoot.locator('[data-dp-context]'))).includes('浅色') &&
      (await reviewRoot.locator('.dp-review-state').getAttribute('data-dp-state')) === 'empty' &&
      (await readText(reviewRoot.locator('.dp-review-state'))).includes('还没有批注') &&
      (await readText(reviewRoot.locator('[data-dp-agent-note-empty]'))).includes('暂无代理备注') &&
      (await readText(reviewRoot.locator('[data-dp-sync="online"]'))).includes('已同步'),
  )
  check(
    'review-first UI starts in interaction mode with surfaces and no dock',
    (await reviewRoot.getAttribute('data-dp-panel')) === 'none' &&
      (await reviewRoot.getAttribute('data-dp-seat')) === 'tab' &&
      (await reviewRoot.locator('[data-dp-mode="interaction"]').getAttribute('aria-pressed')) === 'true' &&
      (await reviewRoot.locator('[data-dp-mode="review"]').getAttribute('aria-pressed')) === 'false' &&
      (await reviewRoot.locator('[data-dp-dock]').count()) === 0 &&
      (await reviewRoot.locator('[data-dp-surface-button]').count()) === 3 &&
      (await reviewRoot.locator('[data-dp-surface-button="comments"]').getAttribute('aria-label')) === '批注' &&
      (await reviewRoot.locator('[data-dp-surface-button="versions"]').getAttribute('aria-label')) === '版本' &&
      (await reviewRoot.locator('[data-dp-surface-button="notes"]').getAttribute('aria-label')) === '代理备注',
  )
  await reviewRoot.locator('[data-dp-mode="review"]').click()
  await reviewRoot.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })
  const dockTools = await reviewRoot
    .locator('[data-dp-dock] [data-dp-tool]')
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-dp-tool')))
  check(
    'Review mode reveals the annotation dock with point, box, arrow, freehand and screenshot',
    JSON.stringify(dockTools) === JSON.stringify(['point', 'box', 'arrow', 'freehand', 'screenshot']) &&
      (await reviewRoot.locator('[data-dp-mode="review"]').getAttribute('aria-pressed')) === 'true' &&
      (await reviewRoot.locator('[data-dp-tool="point"]').getAttribute('aria-pressed')) === 'true' &&
      (await readText(reviewRoot.locator('[data-dp-hint="point"]'))).includes('点击元素添加批注'),
  )
  await reviewRoot.locator('[data-dp-mode="interaction"]').click()
  await reviewRoot.locator('[data-dp-dock]').waitFor({ state: 'hidden', timeout: 5_000 })
  check(
    'Interaction mode hides the dock and restores normal design clicks',
    (await reviewRoot.locator('[data-dp-mode="interaction"]').getAttribute('aria-pressed')) === 'true' &&
      (await reviewRoot.locator('[data-dp-dock]').count()) === 0,
  )
  await reviewRoot.locator('[data-dp-mode="review"]').click()
  await reviewRoot.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })

  // ---- drawn shapes, drafts and annotated evidence ------------------------
  // The dock stays above the review sheet, so its buttons remain clickable
  // while a draft or panel is open (covered by the e2e after a draft pick).
  const dragOnPreview = async (tool, from, to) => {
    await reviewRoot.locator(`[data-dp-tool="${tool}"]`).click()
    await reviewRoot.locator(`.dp-shape-layer.is-drawing[data-tool="${tool}"]`).waitFor({ timeout: 5_000 })
    const box = await reviewRoot.locator('.dp-shape-layer.is-drawing').boundingBox()
    if (!box) throw new Error(`shape layer for ${tool} had no bounding box`)
    await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1])
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], { steps: 10 })
    await page.mouse.up()
    await page.waitForTimeout(400)
  }

  await dragOnPreview('box', [0.12, 0.08], [0.44, 0.26])
  await reviewRoot.locator('.dp-comment.is-draft[data-dp-draft]').waitFor({ timeout: 5_000 })
  check(
    'drawing a box creates a viewport draft and opens the comments surface',
    (await reviewRoot.locator('.dp-shape[data-shape="box"]').count()) === 1 &&
      (await readText(reviewRoot.locator('.dp-comment.is-draft .dp-shape-summary'))) === '框 ×1' &&
      (await reviewRoot.getAttribute('data-dp-panel')) === 'comments' &&
      (await commentsSurface.count()) === 1,
  )
  await dragOnPreview('arrow', [0.5, 0.08], [0.62, 0.2])
  await dragOnPreview('freehand', [0.7, 0.1], [0.84, 0.22])
  check(
    'box, arrow and freehand accumulate on one draft comment',
    (await reviewRoot.locator('.dp-shape[data-shape="box"]').count()) === 1 &&
      (await reviewRoot.locator('.dp-shape[data-shape="arrow"]').count()) === 1 &&
      (await reviewRoot.locator('.dp-shape[data-shape="freehand"]').count()) === 1 &&
      (await reviewRoot.locator('.dp-comment.is-draft .dp-shape-summary').getAttribute('data-dp-shapes')) === '3' &&
      (await readText(reviewRoot.locator('.dp-comment.is-draft .dp-shape-summary'))).includes('框 ×1 · 箭头 ×1 · 画笔 ×1'),
  )
  const draftState = await waitForCondition(
    () => stateR1(),
    (state) => (state?.presence?.drafts === 1 ? state : null),
    'host presence records the draft count',
  )
  check(
    'a draft stays out of the committed host comments until added',
    (draftState.comments ?? []).length === 0 && draftState.presence?.drafts === 1,
  )
  const draftCard = reviewRoot.locator('.dp-comment.is-draft[data-dp-draft]')
  await draftCard.locator('.dp-comment-note').fill('把主按钮改成全宽，并圈出强调区域')
  check(
    'draft card offers Add and Discard and Send includes the draft',
    (await draftCard.locator('[data-dp-action="add-draft"]').count()) === 1 &&
      (await draftCard.locator('[data-dp-action="discard-draft"]').count()) === 1 &&
      (await draftCard.locator('.dp-resolve').count()) === 0 &&
      (await draftCard.locator('.dp-comment-note').getAttribute('data-dp-draft-note')) !== null &&
      (await readText(commentsSurface.locator('.dp-foot-hint'))).includes('将发送 1 条待处理批注') &&
      (await readText(commentsSurface.locator('.dp-foot-hint'))).includes('发送时会自动加入草稿') &&
      (await commentsSurface.locator('.dp-send').isEnabled()),
  )
  await draftCard.locator('.dp-draft-add').click()
  await expectValue(() => reviewRoot.locator('.dp-comment.is-draft').count(), 0, 'the draft committed')
  const shapesComment = await waitForMatch(
    () => stateR1(),
    (state) => state?.comments?.find((comment) => comment.note === '把主按钮改成全宽，并圈出强调区域') ?? null,
    'shape comment synced to the host',
  )
  const shapesCommentId = shapesComment.id
  check(
    'Add commits the drawn evidence to the host review store',
    Array.isArray(shapesComment.shapes) &&
      shapesComment.shapes.map((shape) => shape.kind).join(',') === 'box,arrow,freehand' &&
      shapesComment.selector === 'body' &&
      shapesComment.view?.device === 'fill' &&
      shapesComment.view?.scheme === 'light' &&
      (shapesComment.createdBy ?? 'user') === 'user',
  )
  await expectValue(() => commentCards.count(), 1, 'one committed comment card')
  check(
    'committed shape comment shows evidence and review counts',
    (await readText(reviewRoot.locator('.dp-comment .dp-shape-summary'))).includes('框 ×1 · 箭头 ×1 · 画笔 ×1') &&
      (await reviewRoot.locator('.dp-comment [data-dp-evidence]').count()) === 1 &&
      (await readText(reviewRoot.locator('[data-dp-state-counts]'))).includes('1 待处理 · 0 已解决') &&
      (await reviewRoot.locator('.dp-review-state').getAttribute('data-dp-state')) === 'in-review',
  )

  const evidenceDialog = reviewRoot.locator('[data-dp-evidence-dialog]')
  await reviewRoot.locator('.dp-comment [data-dp-evidence]').first().click()
  await evidenceDialog.waitFor({ timeout: 5_000 })
  const evidenceSrc = await evidenceDialog.locator('[data-dp-evidence-image]').getAttribute('src')
  const downloadPromise = page.waitForEvent('download', { timeout: 10_000 }).catch(() => null)
  await evidenceDialog.locator('.dp-evidence-download-svg').click()
  const evidenceDownload = await downloadPromise
  check(
    'annotated evidence dialog renders SVG and downloads it',
    evidenceSrc?.startsWith('data:image/svg+xml') === true &&
      (await readText(evidenceDialog.locator('.dp-evidence-note'))).includes('沙箱') &&
      evidenceDownload !== null &&
      /-annotated\.svg$/.test(evidenceDownload.suggestedFilename()),
  )
  await evidenceDialog.locator('.dp-evidence-close').click()
  await evidenceDialog.waitFor({ state: 'hidden' })
  await reviewRoot.locator('[data-dp-tool="screenshot"]').click()
  await evidenceDialog.waitFor({ timeout: 5_000 })
  const screenshotSrc = await evidenceDialog.locator('[data-dp-evidence-image]').getAttribute('src')
  check(
    'the dock screenshot action opens the annotated image for the active comment',
    screenshotSrc?.startsWith('data:image/svg+xml') === true,
  )
  await evidenceDialog.locator('.dp-evidence-close').click()
  await evidenceDialog.waitFor({ state: 'hidden' })
  await reviewRoot.locator('[data-dp-tool="point"]').click()

  // ---- element picks, threads, resolve and reopen -------------------------
  await frame.locator('#primary-action').click()
  await reviewRoot.locator('.dp-comment.is-draft').waitFor({ timeout: 5_000 })
  await reviewRoot.locator('.dp-comment.is-draft .dp-comment-note').fill('主按钮需要更醒目')
  await reviewRoot.locator('.dp-draft-add').click()
  const primary = await waitForMatch(
    () => stateR1(),
    (state) => state?.comments?.find((comment) => comment.note === '主按钮需要更醒目') ?? null,
    'primary action comment synced',
  )
  await frame.locator('#secondary-action').click()
  await reviewRoot.locator('.dp-comment.is-draft').waitFor({ timeout: 5_000 })
  await reviewRoot.locator('.dp-comment.is-draft .dp-comment-note').fill('次要按钮移到右侧')
  await reviewRoot.locator('.dp-draft-add').click()
  const secondary = await waitForMatch(
    () => stateR1(),
    (state) => state?.comments?.find((comment) => comment.note === '次要按钮移到右侧') ?? null,
    'secondary action comment synced',
  )
  await expectValue(() => commentCards.count(), 3, 'three committed comments')
  check(
    'element picks commit the selected element, snapshot and captured view',
    primary.selector === '#primary-action' &&
      secondary.selector === '#secondary-action' &&
      primary.view?.scheme === 'light' &&
      secondary.snapshot?.text?.includes('Secondary') === true &&
      (await readText(reviewRoot.locator('[data-dp-state-counts]'))).includes('3 待处理 · 0 已解决'),
  )

  const primaryCard = reviewRoot.locator(`li.dp-comment[data-comment-id="${primary.id}"]`)
  const secondaryCard = reviewRoot.locator(`li.dp-comment[data-comment-id="${secondary.id}"]`)
  await primaryCard.locator('.dp-reply-input').fill('请把主按钮改成全宽。')
  await primaryCard.locator('.dp-reply-send').click()
  await expectText(primaryCard.locator('.dp-thread-reply[data-author="user"]'), '请把主按钮改成全宽。', 'user reply shown in the thread')
  const withUserReply = await waitForMatch(
    () => stateR1(),
    (state) => {
      const comment = state?.comments?.find((entry) => entry.id === primary.id)
      return comment?.thread?.length === 1 ? comment : null
    },
    'user reply synced to the host',
  )
  check(
    'a user reply is stored in the host thread as the user',
    withUserReply.thread[0].author === 'user' &&
      withUserReply.thread[0].text === '请把主按钮改成全宽。' &&
      (await readText(primaryCard.locator('.dp-reply-author'))) === '你',
  )

  const agentReply = await probeCall(page, probe, {
    id: 'agent-reply',
    tool: 'design_preview',
    args: {
      action: 'reply',
      designPath: relativePath,
      commentId: primary.id,
      text: '已把主按钮改成全宽，并调整了间距。',
    },
  })
  const agentReplyState = agentReply.value?.state
  check(
    'design_preview reply resolves the workspace path and omitted revision to the browser state',
    agentReply.isError === false &&
      agentReply.value?.ok === true &&
      agentReplyState?.revision === r1 &&
      agentReplyState?.designPath === reviewPath &&
      agentReplyState?.comments
        ?.find((comment) => comment.id === primary.id)
        ?.thread?.some((reply) => reply.author === 'agent' && reply.text === '已把主按钮改成全宽，并调整了间距。') === true,
  )
  await refreshReview(page)
  await expectText(
    primaryCard.locator('.dp-thread-reply[data-author="agent"]'),
    '已把主按钮改成全宽，并调整了间距。',
    'agent reply shown after refresh',
  )
  check(
    'agent reply appears in the review panel with the agent chip',
    (await readText(primaryCard.locator('.dp-chip-agent'))).includes('代理已回复') &&
      (await primaryCard.locator('.dp-thread-reply').count()) === 2,
  )

  await secondaryCard.locator('.dp-resolve').click()
  await secondaryCard.locator('.dp-resolve-note').fill('已把次要按钮移到右侧')
  await secondaryCard.locator('[data-dp-action="confirm-resolve"]').click()
  await expectValue(() => secondaryCard.getAttribute('data-resolved'), 'true', 'resolve applied in the UI')
  const userResolved = await waitForMatch(
    () => stateR1(),
    (state) => {
      const comment = state?.comments?.find((entry) => entry.id === secondary.id)
      return comment?.resolved === true ? comment : null
    },
    'resolve synced to the host',
  )
  check(
    'resolve records the user, note and counts',
    userResolved.resolvedBy === 'user' &&
      userResolved.resolvedNote === '已把次要按钮移到右侧' &&
      (await readText(secondaryCard.locator('.dp-resolved-info'))).includes('由你解决') &&
      (await readText(secondaryCard.locator('.dp-resolved-note'))).includes('已把次要按钮移到右侧') &&
      (await readText(reviewRoot.locator('[data-dp-state-counts]'))).includes('2 待处理 · 1 已解决') &&
      (await readText(reviewRoot.locator('[data-dp-filter="open"]'))).includes('待处理 (2)') &&
      (await readText(reviewRoot.locator('[data-dp-filter="resolved"]'))).includes('已解决 (1)'),
  )

  await secondaryCard.locator('.dp-reopen').click()
  await secondaryCard.locator('.dp-resolve-note').fill('移动端仍然重叠')
  await secondaryCard.locator('[data-dp-action="confirm-reopen"]').click()
  await expectValue(() => secondaryCard.getAttribute('data-resolved'), 'false', 'reopen applied in the UI')
  await expectText(secondaryCard.locator('.dp-thread-reply'), '移动端仍然重叠', 'reopen note shown in the thread')
  const userReopened = await waitForMatch(
    () => stateR1(),
    (state) => {
      const comment = state?.comments?.find((entry) => entry.id === secondary.id)
      return comment?.resolved === false && comment.thread?.some((reply) => reply.text === '移动端仍然重叠') ? comment : null
    },
    'reopen and its note synced to the host',
  )
  check(
    'reopen clears resolution and keeps the reopen note as a user reply',
    userReopened.resolved !== true &&
      userReopened.thread.some((reply) => reply.author === 'user' && reply.text === '移动端仍然重叠') &&
      (await secondaryCard.locator('[data-dp-resolved]').count()) === 0,
  )
  await reviewRoot.locator('[data-dp-filter="resolved"]').click()
  await expectText(commentsSurface.locator('.dp-empty-hint'), '没有已解决的批注。', 'resolved filter empty state')
  check('comment filters narrow the list', (await commentCards.count()) === 0)
  await reviewRoot.locator('[data-dp-filter="open"]').click()
  await expectValue(() => commentCards.count(), 3, 'open filter shows all three comments')
  await reviewRoot.locator('[data-dp-filter="all"]').click()
  await expectValue(() => commentCards.count(), 3, 'all filter shows all three comments')

  // ---- agent tools: read, versions, resolve, reopen, wait, note -----------
  const toolRead = await probeCall(page, probe, {
    id: 'tool-read',
    tool: 'design_preview',
    args: { action: 'read', designPath: relativePath },
  })
  check(
    'design_preview read resolves the workspace path to the browser state',
    toolRead.isError === false &&
      toolRead.value?.ok === true &&
      toolRead.value?.state?.revision === r1 &&
      toolRead.value?.state?.designPath === reviewPath &&
      toolRead.value?.state?.comments?.length === 3 &&
      toolRead.value?.state?.comments?.some((comment) => comment.shapes?.length === 3) === true,
  )
  const toolVersions = await probeCall(page, probe, {
    id: 'tool-versions',
    tool: 'design_preview',
    args: { action: 'versions', designPath: relativePath },
  })
  check(
    'design_preview versions lists the current revision',
    toolVersions.isError === false &&
      toolVersions.value?.ok === true &&
      toolVersions.value?.versions?.some((entry) => entry.revision === r1) === true,
  )

  const agentResolve = await probeCall(page, probe, {
    id: 'agent-resolve',
    tool: 'design_preview',
    args: { action: 'resolve', designPath: relativePath, commentIds: [secondary.id], note: '代理已处理次要按钮' },
  })
  check(
    'design_preview resolve with an omitted revision targets the current revision',
    agentResolve.isError === false &&
      agentResolve.value?.state?.revision === r1 &&
      agentResolve.value?.state?.comments?.find((comment) => comment.id === secondary.id)?.resolvedBy === 'agent' &&
      agentResolve.value?.state?.comments?.find((comment) => comment.id === secondary.id)?.resolvedNote === '代理已处理次要按钮',
  )
  await refreshReview(page)
  await expectValue(() => secondaryCard.getAttribute('data-resolved'), 'true', 'agent resolve shown in the UI')
  check(
    'agent resolution shows the agent attribution',
    (await readText(secondaryCard.locator('.dp-resolved-info'))).includes('由代理解决') &&
      (await readText(secondaryCard.locator('.dp-resolved-note'))).includes('代理已处理次要按钮'),
  )
  const agentReopen = await probeCall(page, probe, {
    id: 'agent-reopen',
    tool: 'design_preview',
    args: { action: 'resolve', designPath: relativePath, commentIds: [secondary.id], reopen: true },
  })
  const reopenResolved = agentReopen.value?.state?.comments?.find((comment) => comment.id === secondary.id)?.resolved
  check(
    'design_preview reopen clears the resolution on the current revision',
    agentReopen.isError === false &&
      reopenResolved === false,
    JSON.stringify({
      isError: agentReopen.isError,
      error: agentReopen.error,
      stateRevision: agentReopen.value?.state?.revision,
      reopenResolved,
      comments: agentReopen.value?.state?.comments?.map((comment) => [comment.id, comment.resolved]),
    }).slice(0, 600),
  )
  await refreshReview(page)
  await expectValue(() => secondaryCard.getAttribute('data-resolved'), 'false', 'agent reopen shown in the UI')

  // The wait action marks the design as listening; a user reply wakes it.
  const waitRequest = {
    id: 'agent-wait',
    tool: 'design_preview',
    args: { action: 'wait', designPath: relativePath, timeoutMs: 8_000 },
  }
  const waitStartedAt = Date.now()
  await submitComposerLine(page, `/${probeCommand} ${JSON.stringify(waitRequest)}`)
  await waitForCondition(() => stateR1(), (state) => state?.listening === true, 'agent wait marks the design as listening')
  await refreshReview(page)
  await reviewRoot.locator('.dp-banner[data-dp-agent-waiting]').waitFor({ timeout: 8_000 })
  check(
    'an agent wait surfaces the waiting state in the header and comments sheet',
    (await readText(reviewRoot.locator('.dp-banner[data-dp-agent-waiting]'))).includes('代理正在等待你的反馈') &&
      (await reviewRoot.locator('.dp-review-state').getAttribute('data-dp-state')) === 'agent-waiting' &&
      (await reviewRoot.locator('.dp-agent-waiting-inline').count()) >= 1,
  )
  await secondaryCard.locator('.dp-reply-input').fill('代理请继续处理')
  await secondaryCard.locator('.dp-reply-send').click()
  const waitRecord = await waitForProbeRecord(probe.output, 'agent-wait', 10_000)
  const waitElapsed = (waitRecord.finishedAt ?? Date.now()) - (waitRecord.startedAt ?? waitStartedAt)
  const waitThread = waitRecord.value?.state?.comments
    ?.find((comment) => comment.id === secondary.id)
    ?.thread?.map((reply) => reply.text) ?? []
  await waitForCondition(() => stateR1(), (state) => state?.listening !== true, 'agent wait clears the listening flag')
  await waitForMatch(
    () => secondaryCard.locator('.dp-thread-reply').allTextContents(),
    (texts) => texts.some((text) => normalizeText(text).includes('代理请继续处理')),
    'wake reply visible in the thread',
  )
  check(
    'a user reply wakes the waiting agent with the new state',
    waitRecord.isError === false &&
      waitRecord.value?.ok === true &&
      waitRecord.value?.waiting === false &&
      waitRecord.value?.state?.revision === r1 &&
      waitRecord.value?.state?.comments
        ?.find((comment) => comment.id === secondary.id)
        ?.thread?.some((reply) => reply.text === '代理请继续处理') === true &&
      waitElapsed < 7_000,
    JSON.stringify({
      elapsed: waitElapsed,
      isError: waitRecord.isError,
      error: waitRecord.error,
      waiting: waitRecord.value?.waiting,
      stateRevision: waitRecord.value?.state?.revision,
      thread: waitThread,
      secondaryId: secondary.id,
    }).slice(0, 700),
  )
  await refreshReview(page)
  await waitForCondition(
    () => reviewRoot.locator('.dp-banner[data-dp-agent-waiting]').count(),
    (count) => count === 0,
    'waiting banner clears after the wake',
    10_000,
  )
  check(
    'the waiting UI clears once the wait resolves',
    (await reviewRoot.locator('.dp-review-state').getAttribute('data-dp-state')) === 'in-review',
  )

  const agentNote = await probeCall(page, probe, {
    id: 'agent-note',
    tool: 'design_preview',
    args: {
      action: 'note',
      designPath: relativePath,
      text: '已把主按钮改成全宽，并补充了说明。',
      commentIds: [primary.id],
    },
  })
  const noteState = agentNote.value?.state
  check(
    'design_preview note records the agent note and resolves addressed comments',
    agentNote.isError === false &&
      noteState?.revision === r1 &&
      noteState?.agentNotes?.length === 1 &&
      noteState.agentNotes[0].text === '已把主按钮改成全宽，并补充了说明。' &&
      noteState.agentNotes[0].revision === r1 &&
      noteState.agentNotes[0].resolvedCommentIds?.includes(primary.id) === true &&
      noteState?.comments?.find((comment) => comment.id === primary.id)?.resolved === true &&
      noteState?.comments?.find((comment) => comment.id === primary.id)?.resolvedBy === 'agent',
  )
  await refreshReview(page)
  await expectText(
    reviewRoot.locator('[data-dp-agent-note-latest]'),
    '已把主按钮改成全宽，并补充了说明。',
    'latest agent note in the header',
  )
  await expectValue(() => primaryCard.getAttribute('data-resolved'), 'true', 'agent note resolve shown in the comment')
  check(
    'the agent note and resolution appear in the review UI',
    (await readText(primaryCard.locator('.dp-resolved-info'))).includes('由代理解决') &&
      (await readText(reviewRoot.locator('[data-dp-state-counts]'))).includes('2 待处理 · 1 已解决'),
  )
  await reviewRoot.locator('[data-dp-surface-button="notes"]').click()
  await notesSurface.waitFor({ timeout: 5_000 })
  const notesText = await readText(notesSurface)
  check(
    'agent notes surface lists the note with revision, latest and resolved context',
    (await notesSurface.locator('.dp-agent-note[data-current-revision="true"]').count()) === 1 &&
      notesText.includes('已把主按钮改成全宽，并补充了说明。') &&
      notesText.includes('最新') &&
      notesText.includes('解决了 1 条批注'),
  )
  await reviewRoot.locator('[data-dp-surface-button="comments"]').click()
  await commentsSurface.waitFor({ timeout: 5_000 })

  // ---- draft vs Send feedback ---------------------------------------------
  await dragOnPreview('arrow', [0.52, 0.06], [0.66, 0.16])
  const sendDraft = reviewRoot.locator('.dp-comment.is-draft[data-dp-draft]')
  await sendDraft.waitFor({ timeout: 5_000 })
  await sendDraft.locator('.dp-comment-note').fill('发送这条草稿')
  await waitForCondition(
    () => stateR1(),
    (state) => state?.presence?.drafts === 1 && state.comments?.length === 3,
    'draft stays out of committed host comments until Send',
  )
  check(
    'a drawn draft is not committed to the host before sending',
    (await stateR1()).comments.length === 3 &&
      (await readText(commentsSurface.locator('.dp-foot-hint'))).includes('发送时会自动加入草稿') &&
      (await commentsSurface.locator('.dp-send').isEnabled()),
  )
  await commentsSurface.locator('.dp-send').click()
  await commentsSurface.waitFor({ state: 'hidden', timeout: 10_000 })
  const composerText = normalizeText(await page.locator('[data-composer-input="true"]:visible').last().innerText())
  const sentComment = await waitForMatch(
    () => stateR1(),
    (state) => state?.comments?.find((comment) => comment.note === '发送这条草稿') ?? null,
    'sent draft committed and synced',
  )
  check(
    'Send feedback commits the draft and prefills the composer with open comments only',
    composerText.includes('发送这条草稿') &&
      composerText.includes('标注证据') &&
      composerText.includes('箭头') &&
      composerText.includes('把主按钮改成全宽') &&
      composerText.includes('次要按钮移到右侧') &&
      !composerText.includes('主按钮需要更醒目') &&
      sentComment.shapes?.some((shape) => shape.kind === 'arrow') === true &&
      (await stateR1()).comments.length === 4,
  )
  check(
    'Send feedback closes the sheet, leaves Review mode and updates the counts',
    (await reviewRoot.getAttribute('data-dp-panel')) === 'none' &&
      (await reviewRoot.locator('[data-dp-mode="interaction"]').getAttribute('aria-pressed')) === 'true' &&
      (await reviewRoot.locator('[data-dp-dock]').count()) === 0 &&
      (await readText(reviewRoot.locator('[data-dp-state-counts]'))).includes('3 待处理 · 1 已解决'),
  )

  // ---- real second revision ------------------------------------------------
  const r1Html = readFileSync(reviewPath, 'utf8')
  const r2Html = r1Html
    .replace('data-revision="1"', 'data-revision="2"')
    .replace('</main>', '      <p id="r2-note">Second revision</p>\n    </main>')
  if (r2Html === r1Html) throw new Error('could not build the second review fixture revision')
  writeFileSync(reviewPath, r2Html)
  await expectValue(() => frame.locator('#review-app').getAttribute('data-revision'), '2', 'second content revision loaded')
  const r2 = await waitForMatch(
    () => reviewDesign(profileHome, reviewPath),
    (entry) => {
      if (!entry) return null
      const keys = Object.keys(entry.states ?? {}).filter((key) => key !== 'current' && key !== r1)
      return keys.length === 1 ? keys[0] : null
    },
    'second revision state created in the host store',
  )
  await expectText(reviewRoot.locator('[data-dp-version-chip]'), 'v2', 'version chip moves to v2')
  await expectValue(() => commentCards.count(), 0, 'new revision starts with an empty comment list')
  check(
    'a content edit starts a new revision with its own revision state',
    (await reviewRoot.locator('.dp-review-state').getAttribute('data-dp-state')) === 'empty' &&
      (await reviewDesign(profileHome, reviewPath).versions?.some((entry) => entry.revision === r2)) === true,
  )
  await reviewRoot.locator('[data-dp-mode="review"]').click()
  await reviewRoot.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })
  await frame.locator('#status-chip').click()
  await reviewRoot.locator('.dp-comment.is-draft').waitFor({ timeout: 5_000 })
  await reviewRoot.locator('.dp-comment.is-draft .dp-comment-note').fill('第二版状态标签需要调整')
  await reviewRoot.locator('.dp-draft-add').click()
  const r2Comment = await waitForMatch(
    () => reviewDesign(profileHome, reviewPath)?.states?.[r2],
    (state) => state?.comments?.find((comment) => comment.note === '第二版状态标签需要调整') ?? null,
    'second revision comment synced',
  )
  check(
    'the second revision keeps its own comment',
    r2Comment.selector === '#status-chip' && r2Comment.revision === r2,
  )
  await reviewRoot.locator('[data-dp-action="close-panel"]').click()
  await commentsSurface.waitFor({ state: 'hidden' })
  await expectValue(
    () => reviewRoot.locator('[data-dp-mode="interaction"]').getAttribute('aria-pressed'),
    'true',
    'closing the comments sheet leaves Review mode',
  )

  writeFileSync(reviewPath, r1Html)
  await expectValue(() => frame.locator('#review-app').getAttribute('data-revision'), '1', 'original content revision restored')
  await expectText(reviewRoot.locator('[data-dp-version-chip]'), 'v1', 'version chip returns to v1')
  await waitForCondition(
    () => stateR1(),
    (state) => state?.comments?.length === 4,
    'original revision state kept in the host store',
  )
  // The comments sheet is closed after Send/R2; open it before counting cards.
  await reviewRoot.locator('[data-dp-surface-button="comments"]').click()
  await commentsSurface.waitFor({ timeout: 8_000 })
  await waitForCondition(
    () => commentCards.count(),
    (count) => count === 4,
    'original revision comments restored in the UI',
    15_000,
  )
  check(
    'returning to the first revision restores its comments and agent note',
    (await reviewRoot.locator('[data-dp-agent-note-latest]').count()) === 1 &&
      (await readText(reviewRoot.locator('[data-dp-agent-note-latest]'))).includes('已把主按钮改成全宽，并补充了说明。'),
  )
  const fixtureEntryBeforeOld = reviewDesign(profileHome, reviewPath)
  const keysForFixture = Object.keys(readReviewStore(profileHome).designs ?? {}).filter((key) => key.endsWith(`/${reviewFixtureName}`))
  check(
    'browser and tools share one design key with real revision states only',
    keysForFixture.length === 1 &&
      keysForFixture[0] === reviewPath &&
      !Object.keys(fixtureEntryBeforeOld.states).includes('current') &&
      fixtureEntryBeforeOld.versions.length === 2 &&
      fixtureEntryBeforeOld.versions.some((entry) => entry.revision === r1) &&
      fixtureEntryBeforeOld.versions.some((entry) => entry.revision === r2),
  )

  // ---- version history, diff, reopen and restore --------------------------
  const currentR1 = await waitForCondition(
    () => stateR1(),
    (state) => (state?.comments?.length === 4 ? state : null),
    'current revision state for the version diff',
  )
  const byNote = (note) => currentR1.comments.find((comment) => comment.note === note)
  const cPrimary = byNote('主按钮需要更醒目')
  const cSecondary = byNote('次要按钮移到右侧')
  const cleanOld = (current, patch) => {
    const clone = { ...current, ...patch }
    if (clone.resolved !== true) {
      delete clone.resolvedAt
      delete clone.resolvedBy
      delete clone.resolvedNote
    }
    if (!Array.isArray(clone.thread) || clone.thread.length === 0) delete clone.thread
    return clone
  }
  const oldComments = [
    cleanOld(cPrimary, { note: '旧说明：主按钮需要更醒目', resolved: false, thread: [] }),
    cleanOld(cSecondary, {
      resolved: true,
      resolvedAt: 1_000,
      resolvedBy: 'user',
      resolvedNote: '旧版本已解决',
      thread: [{ id: 'old-reply-1', author: 'user', text: '旧版本回复', createdAt: 1_000 }],
    }),
    {
      id: 'old-only-comment',
      kind: 'element',
      selector: '#card-copy',
      snapshot: {
        tag: 'p',
        text: 'A review target card with a distinct text snapshot.',
        classes: [],
        styles: {},
      },
      note: '旧版本遗留问题',
      createdAt: 1_000,
      view: { device: 'fill', width: 640, height: 520, scale: 1, fit: true, scheme: 'light' },
    },
  ]
  const oldPayload = { action: 'sync', designPath: relativePath, revision: 'e2e-old', comments: oldComments }
  await submitComposerLine(page, `/design-preview ${JSON.stringify(oldPayload)}`)
  const oldState = await waitForCondition(
    () => reviewDesign(profileHome, reviewPath)?.states?.['e2e-old'],
    (state) => (state?.comments?.length === 3 ? state : null),
    'older revision synced through the design-preview command',
  )
  const oldVersion = reviewDesign(profileHome, reviewPath).versions?.find((entry) => entry.revision === 'e2e-old')
  check(
    'the design-preview session command syncs an older revision from the composer',
    oldState.designPath === reviewPath &&
      oldState.comments.length === 3 &&
      oldState.comments.find((comment) => comment.id === cSecondary.id)?.resolved === true &&
      oldState.agentNotes.length === 0 &&
      oldVersion?.version === 3,
  )

  await refreshReview(page)
  await reviewRoot.locator('[data-dp-surface-button="versions"]').click()
  await versionsSurface.waitFor({ timeout: 5_000 })
  await refreshReview(page)
  await waitForCondition(
    () => reviewRoot.locator('[data-dp-version-row]').count(),
    (count) => count === 3,
    'versions surface lists all three revisions',
    15_000,
  )
  const versionOrder = await reviewRoot
    .locator('[data-dp-version-row]')
    .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-dp-version-row')))
  const versionLabels = await reviewRoot
    .locator('[data-dp-version-row] .dp-version-number')
    .evaluateAll((nodes) => nodes.map((node) => (node.textContent ?? '').replace(/\s+/g, ' ').trim()))
  const oldRowText = await readText(reviewRoot.locator('[data-dp-version-row="e2e-old"]'))
  const r2RowText = await readText(reviewRoot.locator(`[data-dp-version-row="${r2}"]`))
  const r1RowText = await readText(reviewRoot.locator(`[data-dp-version-row="${r1}"]`))
  check(
    'version history lists revisions newest first with the current one marked',
    JSON.stringify(versionOrder) === JSON.stringify(['e2e-old', r2, r1]) &&
      JSON.stringify(versionLabels) === JSON.stringify(['v3', 'v2', 'v1']) &&
      (await reviewRoot.locator(`[data-dp-version-row="${r1}"]`).getAttribute('data-current')) === 'true' &&
      r1RowText.includes('当前') &&
      r1RowText.includes('4 条批注 · 1 已解决') &&
      r2RowText.includes('1 条批注 · 0 已解决') &&
      oldRowText.includes('3 条批注 · 1 已解决'),
  )

  await reviewRoot.locator('[data-dp-version-open="e2e-old"]').click()
  const oldDetail = reviewRoot.locator('[data-dp-version-detail="e2e-old"]')
  await oldDetail.waitFor({ timeout: 8_000 })
  await expectText(oldDetail.locator('.dp-version-banner-label'), '正在查看 v3（只读）', 'older version banner')
  await expectText(oldDetail.locator('.dp-version-counts'), '3 条批注 · 1 已解决', 'older version counts')
  await waitForCondition(() => oldDetail.locator('[data-dp-diff]').count(), (count) => count === 1, 'version diff rendered')
  const diffGroups = await oldDetail.locator('[data-diff-group]').evaluateAll((groups) =>
    groups.map((group) => ({
      kind: group.getAttribute('data-diff-group'),
      text: (group.textContent ?? '').replace(/\s+/g, ' ').trim(),
    })),
  )
  const groupByKind = Object.fromEntries(diffGroups.map((group) => [group.kind, group.text]))
  check(
    'version diff covers added, removed, resolved, reopened, replied, edited and notes',
    diffGroups.length === 7 &&
      (groupByKind.added ?? '').includes('当前版本新增 2 条') &&
      (groupByKind.removed ?? '').includes('当前版本没有的待处理批注 1 条') &&
      (groupByKind.resolved ?? '').includes('相较此版本解决 1 条') &&
      (groupByKind.reopened ?? '').includes('重新打开 1 条') &&
      (groupByKind.replied ?? '').includes('新增 3 条回复') &&
      (groupByKind.edited ?? '').includes('1 条批注修改') &&
      (groupByKind.notes ?? '').includes('1 条代理备注'),
  )
  const secondaryVersionRow = oldDetail.locator(`.dp-version-comment[data-comment-id="${cSecondary.id}"]`)
  check(
    'version detail lists its comments and offers reopening a resolved one',
    (await oldDetail.locator('.dp-version-comment').count()) === 3 &&
      (await secondaryVersionRow.getAttribute('data-resolved')) === 'true' &&
      (await secondaryVersionRow.locator('.dp-version-reopen').count()) === 1 &&
      (await oldDetail.locator(`.dp-version-comment[data-comment-id="${cPrimary.id}"]`).getAttribute('data-resolved')) === 'false',
  )
  await secondaryVersionRow.locator('.dp-version-reopen').click()
  await waitForCondition(
    () => reviewDesign(profileHome, reviewPath)?.states?.['e2e-old'],
    (state) => state?.comments?.find((comment) => comment.id === cSecondary.id)?.resolved === false,
    'reopen-in-version synced to the host',
  )
  await expectValue(
    () => oldDetail.locator(`.dp-version-comment[data-comment-id="${cSecondary.id}"]`).getAttribute('data-resolved'),
    'false',
    'reopen-in-version reflected in the detail',
  )
  await expectText(oldDetail.locator('.dp-version-counts'), '3 条批注 · 0 已解决', 'older version counts after reopen')
  check(
    'reopening a resolved comment in an older version updates that revision only',
    (await oldDetail.locator('.dp-version-reopen').count()) === 0 &&
      (await oldDetail.locator('[data-diff-group="reopened"]').count()) === 0 &&
      (await stateR1()).comments.find((comment) => comment.id === cSecondary.id)?.resolved === false,
  )
  await oldDetail.locator('[data-dp-action="restore-version"]').waitFor({ timeout: 5_000 })
  await oldDetail.locator('[data-dp-action="restore-version"]').click()
  await commentsSurface.waitFor({ timeout: 8_000 })
  await expectText(reviewRoot.locator('.dp-toast'), '已把 1 条批注带回当前版本', 'restore toast')
  const restored = await waitForMatch(
    () => stateR1(),
    (state) => state?.comments?.find((comment) => comment.note === '旧版本遗留问题') ?? null,
    'restored old comment synced to the current revision',
  )
  const restoredCard = reviewRoot.locator(`li.dp-comment[data-comment-id="${restored.id}"]`)
  await restoredCard.waitFor({ timeout: 8_000 })
  const restoredNote = await restoredCard.locator('.dp-comment-note').inputValue()
  check(
    'restore brings open old comments into the current revision',
    restoredNote === '旧版本遗留问题' &&
      restored.selector === '#card-copy' &&
      restored.revision === r1 &&
      restored.resolved !== true &&
      (await readText(reviewRoot.locator('[data-dp-state-counts]'))).includes('4 待处理 · 1 已解决'),
  )
  await reviewRoot.locator('[data-dp-action="close-panel"]').click()
  await commentsSurface.waitFor({ state: 'hidden' })
  await reviewRoot.locator('[data-dp-surface-button="versions"]').click()
  await versionsSurface.waitFor({ timeout: 5_000 })
  await refreshReview(page)
  await reviewRoot.locator(`[data-dp-version-open="${r1}"]`).click()
  const currentDetail = reviewRoot.locator(`[data-dp-version-detail="${r1}"]`)
  await currentDetail.waitFor({ timeout: 8_000 })
  check(
    'viewing the current revision in version history is read-only',
    (await readText(currentDetail.locator('.dp-version-readonly'))).includes('版本历史为只读') &&
      (await currentDetail.locator('[data-dp-action="restore-version"]').count()) === 0,
  )
  await currentDetail.locator('.dp-version-back').click()
  await reviewRoot.locator('[data-dp-action="close-panel"]').click()
  await versionsSurface.waitFor({ state: 'hidden' })

  // Browser UI calls are logged as DSH command rows; the chat is never empty.
  const commandLog = await commandRows(page)
  const designPreviewRows = commandLog.filter((row) => row.text.startsWith('design-preview'))
  check(
    'review UI calls are logged as design-preview command rows in the chat',
    designPreviewRows.length >= 1 &&
      designPreviewRows.some((row) => row.state === 'ok' && row.text.includes('"ok":true')),
  )
  await page.screenshot({ path: join(artifacts, 'e2e-review-loop.png') })
  return { r1, r2, reviewPath }
}

/**
 * Exercise the `design_preview_qa` agent tool through the probe command: one
 * clean Aurora run and one fixture that trips every structural check. Verifies
 * the canonical value, the rendered text + ImageBlock content, and that the
 * PNG attachment object exists in the DSH attachment store.
 */
async function runQaChecks(page, opts) {
  const { profileHome, probe } = opts
  const qaGood = await probeCall(
    page,
    probe,
    {
      id: 'qa-aurora',
      tool: 'design_preview_qa',
      args: { path: 'aurora-dashboard.design.html', viewport: 'desktop', theme: 'light' },
    },
    60_000,
  )
  const good = qaGood.value
  const goodBlocks = qaGood.content ?? []
  const goodTextBlock = goodBlocks.find((block) => block.type === 'text')
  const goodImageBlock = goodBlocks.find((block) => block.type === 'image')
  const goodPath = attachmentPathFor(profileHome, good?.image?.attachmentId)
  const goodBytes = goodPath !== undefined && existsSync(goodPath) ? readFileSync(goodPath) : undefined
  const goodPng = goodBytes === undefined ? undefined : pngInfo(goodBytes)
  check(
    'design_preview_qa renders Aurora with all checks passing',
    qaGood.isError === false &&
      good?.ok === true &&
      good?.file === 'aurora-dashboard.design.html' &&
      good?.viewport === 'desktop' &&
      good?.width === 1280 &&
      good?.height === 800 &&
      good?.theme === 'light' &&
      good?.pageHeight >= 800 &&
      good?.screenshot?.width === 1280 &&
      good?.screenshot?.height === 800 &&
      good?.screenshot?.bytes > 10_000 &&
      good?.checks?.counts?.consoleErrors === 0 &&
      good?.checks?.counts?.pageErrors === 0 &&
      good?.checks?.counts?.brokenResources === 0 &&
      good?.checks?.counts?.imageFailures === 0 &&
      good?.checks?.horizontalOverflow?.overflow === false &&
      good?.checks?.loadTimedOut === false,
  )
  check(
    'QA output renders a text report and an attached PNG image block',
    goodBlocks.length === 2 &&
      goodTextBlock?.type === 'text' &&
      normalizeText(goodTextBlock.text).includes('all checks passed') &&
      goodTextBlock.text.includes('Screenshot: 1280x800 PNG') &&
      goodImageBlock?.type === 'image' &&
      goodImageBlock.attachment?.mediaType === 'image/png' &&
      goodImageBlock.attachment?.attachmentId === good?.image?.attachmentId &&
      goodImageBlock.attachment?.width === 1280 &&
      goodImageBlock.attachment?.height === 800 &&
      good?.image?.mediaType === 'image/png' &&
      good?.image?.bytes === good?.screenshot?.bytes &&
      goodPng?.width === 1280 &&
      goodPng?.height === 800 &&
      goodBytes?.length === good?.screenshot?.bytes,
  )
  check(
    'the QA screenshot attachment object exists in the DSH attachment store',
    goodPath !== undefined && goodBytes !== undefined && goodPng !== undefined && existsSync(goodPath),
  )

  const qaBad = await probeCall(
    page,
    probe,
    {
      id: 'qa-issues',
      tool: 'design_preview_qa',
      args: { path: qaIssuesFixtureName, viewport: 'desktop', theme: 'light' },
    },
    60_000,
  )
  const bad = qaBad.value
  const badBlocks = qaBad.content ?? []
  const badText = normalizeText(badBlocks.find((block) => block.type === 'text')?.text ?? '')
  const badImageBlock = badBlocks.find((block) => block.type === 'image')
  const badPath = attachmentPathFor(profileHome, bad?.image?.attachmentId)
  const badBytes = badPath !== undefined && existsSync(badPath) ? readFileSync(badPath) : undefined
  const badPng = badBytes === undefined ? undefined : pngInfo(badBytes)
  check(
    'design_preview_qa reports console, page, resource, image and overflow failures',
    qaBad.isError === false &&
      bad?.ok === false &&
      bad?.file === qaIssuesFixtureName &&
      bad?.checks?.counts?.consoleErrors >= 1 &&
      bad?.checks?.consoleErrors?.some((entry) => entry.includes('QA fixture console error')) === true &&
      bad?.checks?.counts?.pageErrors >= 1 &&
      bad?.checks?.pageErrors?.some((entry) => entry.includes('QA fixture page error')) === true &&
      bad?.checks?.counts?.brokenResources >= 1 &&
      bad?.checks?.brokenResources?.some((entry) => String(entry.url).includes('missing.png')) === true &&
      bad?.checks?.counts?.imageFailures >= 1 &&
      bad?.checks?.horizontalOverflow?.overflow === true &&
      bad?.checks?.horizontalOverflow?.overflowPx > 0 &&
      bad?.checks?.horizontalOverflow?.scrollWidth > bad?.checks?.horizontalOverflow?.viewportWidth &&
      bad?.checks?.horizontalOverflow?.offenders?.some((entry) => entry.selector.includes('wide')) === true &&
      bad?.checks?.loadTimedOut === false,
  )
  check(
    'QA failure output still includes the report and the attached screenshot',
    badText.includes('FAILED') &&
      badText.includes('Console errors') &&
      badText.includes('Uncaught page errors') &&
      badText.includes('Broken resources') &&
      badText.includes('Image load failures') &&
      badText.includes('Horizontal overflow') &&
      badImageBlock?.type === 'image' &&
      badImageBlock.attachment?.attachmentId === bad?.image?.attachmentId &&
      badPng?.width === 1280 &&
      badPng?.height === 800 &&
      badBytes?.length === bad?.screenshot?.bytes,
  )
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
  const probe = writeProbePlugin(testDir)
  const reviewChatZip = writeReviewChatZip(testDir)
  let server
  let browser
  try {
    log(`preparing a fresh profile under ${testDir}`)
    installFixtures(workspace)
    prepareProfile(profileHome, documents)
    log('starting dsh web')
    server = startServer(profileHome, probe.patchFile)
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
    await dismissOverlays(page)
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
    // Writing the valid file can also trigger a live reload before the retry
    // click; either path must bring the running preview back.
    const retryPreview = activePreview.getByRole('button', { name: '重试', exact: true })
    if (await retryPreview.count()) {
      await retryPreview.first().click({ timeout: 5_000 }).catch(() => {})
    }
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

    // 7. the review loop, host review/tool round-trips, versions and QA
    log('review loop and QA')
    await runReviewLoop(page, { profileHome, workspace, probe, reviewChatZip })
    await runQaChecks(page, { profileHome, workspace, probe })

    // 8. Load a fixed assistant reply through DSH's regular chat import.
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
  } catch (error) {
    if (browser !== undefined) {
      for (const context of browser.contexts()) {
        for (const [index, openPage] of context.pages().entries()) {
          await openPage.screenshot({ path: join(artifacts, `e2e-failure-${index}.png`) }).catch(() => {})
        }
      }
    }
    throw error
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
