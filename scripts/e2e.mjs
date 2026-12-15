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
 *   - the same probe answers `session-stats` from the live Session event log
 *     so the non-logging review-read path can be asserted independently of
 *     chat virtualization.
 *   - stable key UI states are compared against PNG baselines in
 *     `scripts/e2e-baselines/` (pixel tolerance + diff-ratio tolerance);
 *     failures write actual/baseline/diff artifacts under `.test-artifacts/`.
 *
 *   node scripts/e2e.mjs [--keep] [--port 3097] [--home <parent-directory>]
 *                        [--update-baselines]
 */
import { chromium } from 'playwright-core'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn, spawnSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { createHash } from 'node:crypto'
import { deflateSync, inflateSync } from 'node:zlib'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const keep = args.includes('--keep')
const updateBaselines = args.includes('--update-baselines') || process.env.E2E_UPDATE_BASELINES === '1'
const portIndex = args.indexOf('--port')
const port = portIndex >= 0 ? Number(args[portIndex + 1]) : 3097
const homeIndex = args.indexOf('--home')
const parent = homeIndex >= 0 ? resolve(args[homeIndex + 1]) : root
const exampleDesign = join(root, 'designs', 'aurora-dashboard.design.html')
const artifacts = join(root, '.test-artifacts')
const baselineDir = join(root, 'scripts', 'e2e-baselines')
const screenshotArtifacts = join(artifacts, 'screenshots')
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
      body { background: #ffffff; color: #111111; font-family: Arial, sans-serif; }
      #low-contrast { color: #777777; font-size: 16px; margin: 8px 0; }
      #tiny-btn { box-sizing: border-box; width: 20px; height: 20px; padding: 0; border: 0; background: #111111; color: #ffffff; font-size: 12px; }
      @font-face { font-family: "QA Missing"; src: local("Nonexistent QA Font 98765"); }
      .missing-font { font-family: "QA Missing", Arial, sans-serif; font-size: 16px; }
    </style>
  </head>
  <body>
    <div class="wide">Deliberately wider than the desktop viewport</div>
    <p id="low-contrast">Low contrast fixture text</p>
    <button id="tiny-btn" type="button" aria-label="Tiny">x</button>
    <img id="missing-alt" src="./qa-ok.png" />
    <p id="missing-font" class="missing-font">Missing font fixture text</p>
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
      if (request.action === 'session-stats') {
        const record = { id, tool: 'session-stats', action: 'session-stats', startedAt: Date.now() }
        try {
          const session = invocation.agent?.session
          const events = session ? await session.readEvents() : []
          const commands = {}
          const lifecycle = {}
          const commandRows = []
          for (const event of events) {
            if (event?.type !== 'command/run' && event?.type !== 'command/done') continue
            const name = String(event.data?.name ?? event.data?.commandId ?? 'unknown')
            const bucket = event.type === 'command/run' ? commands : lifecycle
            bucket[name] = (bucket[name] ?? 0) + 1
            if (event.type === 'command/run' && name === 'design-preview') {
              commandRows.push({
                seq: event.seq ?? null,
                at: event.at ?? event.timestamp ?? event.time ?? null,
                commandId: event.data?.commandId ?? null,
                args: typeof event.data?.args === 'string' ? event.data.args : JSON.stringify(event.data?.args ?? null),
                source: event.data?.source ?? null,
              })
            }
          }
          record.value = {
            sessionId: String(session?.id ?? ''),
            eventCount: events.length,
            commands,
            lifecycle,
            commandRows,
          }
          record.isError = false
        } catch (error) {
          record.isError = true
          record.error = { message: String(error?.stack ?? error) }
        }
        record.finishedAt = Date.now()
        if (output) appendFileSync(output, JSON.stringify(record) + '\\n')
        if (record.isError) {
          return { kind: 'error', text: '${probeCommand} ' + id + ' error: ' + String(record.error?.message ?? record.error).slice(0, 160) }
        }
        return { kind: 'success', text: '${probeCommand} ' + id + ' ok: session-stats' }
      }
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
  // A tiny valid PNG so the missing-alt image check does not also fail loading.
  const qaOk = Buffer.alloc(8 * 8 * 3)
  for (let pixel = 0; pixel < 64; pixel += 1) {
    qaOk[pixel * 3] = 0x2e
    qaOk[pixel * 3 + 1] = 0xb8
    qaOk[pixel * 3 + 2] = 0x8a
  }
  writeFileSync(join(workspace, 'qa-ok.png'), encodePngRgb(8, 8, qaOk))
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
  // Keep the Escape targeted at the composer: review shortcuts ignore typing
  // targets, while a window-level Escape would close an open review panel.
  await composer.press('Escape').catch(() => {})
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

/** Ask the probe for live Session command-event counts (test-only). */
async function probeSessionStats(page, probe, id, timeoutMs = 20_000) {
  await submitComposerLine(page, `/${probeCommand} ${JSON.stringify({ id, action: 'session-stats' })}`)
  const record = await waitForProbeRecord(probe.output, id, timeoutMs)
  if (record.isError) throw new Error(`session-stats failed: ${JSON.stringify(record.error)}`)
  return record.value
}

function designPreviewCommandCount(stats) {
  return Number(stats?.commands?.['design-preview'] ?? 0)
}

/**
 * Read the live Session's `design-preview` command/run count until two
 * consecutive samples agree (so debounced writes/presence have settled).
 */
async function stablePreviewCommandCount(page, probe, label, gapMs = 900) {
  let previous = -1
  let last
  for (let attempt = 0; attempt < 8; attempt += 1) {
    last = await probeSessionStats(page, probe, `${label}-${attempt}`)
    const count = designPreviewCommandCount(last)
    if (count === previous) {
      return { count, stats: last, rows: Array.isArray(last?.commandRows) ? last.commandRows : [] }
    }
    previous = count
    await delay(gapMs)
  }
  return {
    count: designPreviewCommandCount(last),
    stats: last,
    rows: Array.isArray(last?.commandRows) ? last.commandRows : [],
  }
}

/** Design-preview command rows recorded between two session-stats samples. */
function previewRowsBetween(before, after) {
  const beforeRows = Array.isArray(before?.rows) ? before.rows : []
  const afterRows = Array.isArray(after?.rows) ? after.rows : []
  const lastSeq = beforeRows.length > 0 ? beforeRows[beforeRows.length - 1].seq : null
  if (typeof lastSeq === 'number') {
    return afterRows.filter((row) => typeof row.seq === 'number' && row.seq > lastSeq)
  }
  return afterRows.slice(beforeRows.length)
}

/** Render new command rows compactly for failure details / debug logs. */
function previewRowAction(row) {
  try {
    return String(JSON.parse(row.args ?? '{}').action ?? '')
  } catch {
    return ''
  }
}

/** New rows that are mirror-backed reads (state/versions); writes are allowed. */
function previewStateRows(rows) {
  return rows.filter((row) => previewRowAction(row) === 'state' || previewRowAction(row) === 'versions')
}

function describePreviewRows(rows) {
  return rows
    .map((row) => {
      let action = previewRowAction(row)
      let revision = ''
      try {
        const parsed = JSON.parse(row.args ?? '{}')
        revision = parsed.revision ? `@${parsed.revision}` : ''
      } catch {
        // keep the raw action fallback below
      }
      if (action.length === 0) action = String(row.args ?? '').slice(0, 60)
      return `${row.at ?? row.seq ?? '?'}:${action}${revision}`
    })
    .join(', ')
}

/** Workspace mirror path next to the design (see task-5). */
function reviewMirrorPath(designPath) {
  const base = designPath.split('/').at(-1)
  return join(dirname(designPath), '.design-preview', `${base}.review.json`)
}

function readJsonFile(file) {
  if (!existsSync(file)) return undefined
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}

// ---- Lightweight PNG decode/diff + baseline regression ---------------------

function decodePng(buffer) {
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error('not a PNG')
  }
  let offset = 8
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  let interlace = 0
  const idat = []
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset)
    const type = buffer.toString('ascii', offset + 4, offset + 8)
    const dataStart = offset + 8
    if (type === 'IHDR') {
      width = buffer.readUInt32BE(dataStart)
      height = buffer.readUInt32BE(dataStart + 4)
      bitDepth = buffer[dataStart + 8]
      colorType = buffer[dataStart + 9]
      interlace = buffer[dataStart + 12]
    } else if (type === 'IDAT') {
      idat.push(buffer.subarray(dataStart, dataStart + length))
    } else if (type === 'IEND') {
      break
    }
    offset = dataStart + length + 4
  }
  if (bitDepth !== 8 || interlace !== 0) throw new Error(`unsupported PNG (bitDepth ${bitDepth}, interlace ${interlace})`)
  const channels = colorType === 2 ? 3 : colorType === 6 ? 4 : colorType === 0 ? 1 : colorType === 4 ? 2 : 0
  if (channels === 0) throw new Error(`unsupported PNG color type ${colorType}`)
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * channels
  const data = Buffer.alloc(height * stride)
  let cursor = 0
  for (let y = 0; y < height; y += 1) {
    const filter = raw[cursor]
    cursor += 1
    const row = y * stride
    const previous = (y - 1) * stride
    for (let x = 0; x < stride; x += 1) {
      const byte = raw[cursor]
      cursor += 1
      const left = x >= channels ? data[row + x - channels] : 0
      const up = y > 0 ? data[previous + x] : 0
      const upLeft = y > 0 && x >= channels ? data[previous + x - channels] : 0
      let value
      switch (filter) {
        case 0:
          value = byte
          break
        case 1:
          value = byte + left
          break
        case 2:
          value = byte + up
          break
        case 3:
          value = byte + ((left + up) >> 1)
          break
        case 4: {
          const estimate = left + up - upLeft
          const distanceLeft = Math.abs(estimate - left)
          const distanceUp = Math.abs(estimate - up)
          const distanceUpLeft = Math.abs(estimate - upLeft)
          const predictor =
            distanceLeft <= distanceUp && distanceLeft <= distanceUpLeft
              ? left
              : distanceUp <= distanceUpLeft
                ? up
                : upLeft
          value = byte + predictor
          break
        }
        default:
          throw new Error(`unsupported PNG filter ${filter}`)
      }
      data[row + x] = value & 0xff
    }
  }
  return { width, height, channels, data }
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const typeBytes = Buffer.from(type, 'ascii')
  const checksum = Buffer.alloc(4)
  checksum.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0)
  return Buffer.concat([length, typeBytes, data, checksum])
}

/** Encode an RGB buffer as a filter-0 PNG (used for diff artifacts). */
function encodePngRgb(width, height, rgb) {
  const stride = width * 3
  const raw = Buffer.alloc(height * (stride + 1))
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 2
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

/** Compare two PNG buffers pixel-by-pixel with a channel and ratio tolerance. */
function comparePng(actualBuffer, baselineBuffer, options = {}) {
  const channelTolerance = options.channelTolerance ?? 12
  const maxDiffRatio = options.maxDiffRatio ?? 0.003
  const actual = decodePng(actualBuffer)
  const baseline = decodePng(baselineBuffer)
  if (actual.width !== baseline.width || actual.height !== baseline.height) {
    return {
      ok: false,
      reason: 'dimension-mismatch',
      actual: { width: actual.width, height: actual.height },
      baseline: { width: baseline.width, height: baseline.height },
      channelTolerance,
      maxDiffRatio,
    }
  }
  const total = actual.width * actual.height
  const diffRgb = options.diff === true ? Buffer.alloc(total * 3) : undefined
  let changed = 0
  let maxChannelDiff = 0
  let sum = 0
  const readRgb = (image, index) => {
    const offset = index * image.channels
    if (image.channels >= 3) return [image.data[offset], image.data[offset + 1], image.data[offset + 2]]
    const gray = image.data[offset]
    return [gray, gray, gray]
  }
  for (let index = 0; index < total; index += 1) {
    const [ar, ag, ab] = readRgb(actual, index)
    const [br, bg, bb] = readRgb(baseline, index)
    const dr = Math.abs(ar - br)
    const dg = Math.abs(ag - bg)
    const db = Math.abs(ab - bb)
    const delta = Math.max(dr, dg, db)
    sum += dr + dg + db
    if (delta > maxChannelDiff) maxChannelDiff = delta
    if (delta > channelTolerance) {
      changed += 1
      if (diffRgb) {
        diffRgb[index * 3] = 255
        diffRgb[index * 3 + 1] = 32
        diffRgb[index * 3 + 2] = 32
      }
    } else if (diffRgb) {
      const gray = Math.round(((ar + ag + ab) / 3) * 0.35)
      diffRgb[index * 3] = gray
      diffRgb[index * 3 + 1] = gray
      diffRgb[index * 3 + 2] = gray
    }
  }
  const diffRatio = total === 0 ? 1 : changed / total
  return {
    ok: diffRatio <= maxDiffRatio,
    reason: diffRatio <= maxDiffRatio ? 'within-tolerance' : 'pixel-diff',
    width: actual.width,
    height: actual.height,
    totalPixels: total,
    changedPixels: changed,
    diffRatio,
    meanAbsChannelDiff: total === 0 ? 0 : sum / (total * 3),
    maxChannelDiff,
    channelTolerance,
    maxDiffRatio,
    diffRgb,
  }
}

const baselineCaptures = new Map()

function baselineManifestPath() {
  return join(baselineDir, 'manifest.json')
}

function readBaselineManifest() {
  const file = baselineManifestPath()
  if (!existsSync(file)) return { version: 1, states: [] }
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'))
    return parsed && Array.isArray(parsed.states) ? parsed : { version: 1, states: [] }
  } catch {
    return { version: 1, states: [] }
  }
}

function writeBaselineManifest() {
  if (!updateBaselines) return
  const manifest = {
    version: 1,
    generator: 'scripts/e2e.mjs --update-baselines',
    viewport: '1440x900',
    states: [...baselineCaptures.values()].sort((left, right) => left.name.localeCompare(right.name)),
  }
  mkdirSync(baselineDir, { recursive: true })
  writeFileSync(baselineManifestPath(), `${JSON.stringify(manifest, null, 2)}\n`)
}

/**
 * Capture one stable UI state and either update or compare its baseline PNG.
 * Comparison uses a per-channel tolerance and a maximum fraction of changed
 * pixels; on mismatch, actual/baseline/diff PNGs and metrics go to
 * `.test-artifacts/screenshots/`.
 */
async function captureScreenshotBaseline(page, name, options = {}) {
  await page.evaluate(() => (document.fonts ? document.fonts.ready : undefined)).catch(() => {})
  await page.waitForTimeout(options.settleMs ?? 350)
  const screenshotOptions = { type: 'png', animations: 'disabled', caret: 'hide' }
  const actual = options.locator
    ? await options.locator.screenshot(screenshotOptions)
    : await page.screenshot({ ...screenshotOptions, fullPage: options.fullPage === true })
  const info = pngInfo(actual)
  const channelTolerance = options.channelTolerance ?? 12
  const maxDiffRatio = options.maxDiffRatio ?? 0.003
  const file = `${name}.png`
  const baselinePath = join(baselineDir, file)
  if (updateBaselines) {
    mkdirSync(baselineDir, { recursive: true })
    writeFileSync(baselinePath, actual)
    baselineCaptures.set(name, {
      name,
      file,
      width: info?.width ?? 0,
      height: info?.height ?? 0,
      bytes: actual.length,
      sha256: createHash('sha256').update(actual).digest('hex'),
      channelTolerance,
      maxDiffRatio,
    })
    check(`screenshot baseline updated: ${name}`, info !== undefined, `${info?.width}x${info?.height}`)
    return true
  }
  const manifest = readBaselineManifest()
  const entry = manifest.states?.find((state) => state.name === name)
  if (!entry || !existsSync(baselinePath)) {
    check(`screenshot regression: ${name}`, false, `missing baseline ${file}; run node scripts/e2e.mjs --update-baselines`)
    return false
  }
  const baseline = readFileSync(baselinePath)
  const result = comparePng(actual, baseline, {
    channelTolerance: entry.channelTolerance ?? channelTolerance,
    maxDiffRatio: entry.maxDiffRatio ?? maxDiffRatio,
    diff: true,
  })
  if (!result.ok) {
    mkdirSync(screenshotArtifacts, { recursive: true })
    writeFileSync(join(screenshotArtifacts, `${name}-actual.png`), actual)
    writeFileSync(join(screenshotArtifacts, `${name}-baseline.png`), baseline)
    if (result.diffRgb !== undefined && result.width !== undefined && result.height !== undefined) {
      writeFileSync(join(screenshotArtifacts, `${name}-diff.png`), encodePngRgb(result.width, result.height, result.diffRgb))
      delete result.diffRgb
    }
    writeFileSync(join(screenshotArtifacts, `${name}-diff.json`), `${JSON.stringify({ name, ...result }, null, 2)}\n`)
    check(
      `screenshot regression: ${name}`,
      false,
      result.reason === 'dimension-mismatch'
        ? `dimensions ${result.actual.width}x${result.actual.height} vs baseline ${result.baseline.width}x${result.baseline.height}`
        : `${(result.diffRatio * 100).toFixed(3)}% pixels changed (max ${(result.maxDiffRatio * 100).toFixed(3)}%), mean Δ ${result.meanAbsChannelDiff.toFixed(2)}; artifacts in .test-artifacts/screenshots/`,
    )
    return false
  }
  check(
    `screenshot regression: ${name}`,
    true,
    `${result.width}x${result.height}, ${(result.diffRatio * 100).toFixed(3)}% changed`,
  )
  return true
}

/**
 * Exercise the v0.6 Tweak studio on the Aurora tab: undo/redo, reset-all and
 * per-group reset, dual range/number and color/hex inputs, JSON export/import,
 * URL share round-trip, compare/A-B snapshots, capture into a comment and
 * restore through locate, plus focus/Escape keyboard behaviour.
 */
async function runTweakStudioChecks(page, opts) {
  const { profileHome, workspace } = opts
  const auroraPath = join(workspace, 'aurora-dashboard.design.html')
  const auroraRoot = page.locator('[data-dp-seat="tab"]:visible').filter({
    has: page.locator('iframe.dp-frame[title="aurora-dashboard.design.html"]'),
  })
  const frame = page.frameLocator('iframe.dp-frame[title="aurora-dashboard.design.html"]')
  const app = frame.locator('#aurora-app')
  const studio = auroraRoot.locator('[data-dp-tweak-studio]')
  const trigger = page.getByRole('button', { name: '设计控件' }).first()
  const compact = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  await page.getByRole('tab', { name: /aurora-dashboard\.design\.html/ }).first().click()
  await auroraRoot.waitFor({ timeout: 15_000 })
  await frame.locator('#aurora-app').waitFor({ timeout: 15_000 })
  await page.waitForTimeout(700)

  // Leave any review surface/mode opened by earlier checks.
  if ((await auroraRoot.getAttribute('data-dp-panel')) !== 'none') {
    const close = auroraRoot.locator('[data-dp-action="close-panel"]')
    if ((await close.count()) > 0) await close.first().click().catch(() => {})
    await page.waitForTimeout(300)
  }
  if ((await auroraRoot.locator('[data-dp-mode="interaction"]').getAttribute('aria-pressed')) !== 'true') {
    await auroraRoot.locator('[data-dp-mode="interaction"]').click().catch(() => {})
    await page.waitForTimeout(300)
  }

  const openStudio = async () => {
    await trigger.click()
    await studio.waitFor({ timeout: 8_000 })
    await page.waitForTimeout(200)
  }
  const closeStudio = async () => {
    const closeButton = studio.locator('[data-dp-action="close-studio"]')
    if ((await closeButton.count()) > 0) await closeButton.first().click()
    await studio.waitFor({ state: 'hidden', timeout: 5_000 })
    await page.waitForTimeout(150)
  }
  await openStudio()
  const resetAll = studio.locator('[data-dp-action="reset-all"]')
  if (await resetAll.isEnabled()) await resetAll.click()
  await waitForCondition(
    () => studio.locator('[data-dp-tweak-changed]').getAttribute('data-dp-tweak-changed'),
    (value) => value === '0',
    'Tweak studio reset to authored defaults',
  )
  await closeStudio()
  await openStudio()

  const radiusId = await studio.locator('[data-dp-tweak-range]').first().getAttribute('data-dp-tweak-range')
  const colorId = await studio.locator('[data-dp-tweak-color]').first().getAttribute('data-dp-tweak-color')
  if (!radiusId || !colorId) throw new Error('Tweak studio did not expose the Aurora radius/accent controls')
  const radiusRange = studio.locator(`[data-dp-tweak-range="${radiusId}"]`)
  const radiusNumber = studio.locator(`[data-dp-tweak-number="${radiusId}"]`)
  const accentColor = studio.locator(`[data-dp-tweak-color="${colorId}"]`)
  const accentHex = studio.locator(`[data-dp-tweak-hex="${colorId}"]`)
  const radius = async () => (await app.evaluate((element) => element.style.getPropertyValue('--radius'))).trim()
  const accent = async () => (await app.evaluate((element) => element.style.getPropertyValue('--accent'))).trim()
  const changedCount = async () => Number(await studio.locator('[data-dp-tweak-changed]').getAttribute('data-dp-tweak-changed'))
  const historyState = async () => ({
    index: Number(await studio.locator('[data-dp-history-index]').getAttribute('data-dp-history-index')),
    length: Number(await studio.locator('[data-dp-history-length]').getAttribute('data-dp-history-length')),
  })
  const waitRadius = (expected) =>
    waitForCondition(radius, (value) => value === expected, `Aurora --radius is ${expected}`)
  const waitAccent = (expected) =>
    waitForCondition(accent, (value) => value === expected, `Aurora --accent is ${expected}`)
  const blurActive = () => page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined))

  // ---- structure, focus and baseline --------------------------------------
  check(
    'Tweak studio opens with all controls, groups and clean history',
    compact(await studio.getAttribute('class')).includes('dp-tweaks') &&
      (await studio.getAttribute('role')) === 'dialog' &&
      (await studio.locator('[data-dp-tweak-count]').getAttribute('data-dp-tweak-count')) === '21' &&
      (await studio.locator('[data-dp-tweak-group]').count()) === 3 &&
      (await changedCount()) === 0 &&
      JSON.stringify(await historyState()) === JSON.stringify({ index: 0, length: 1 }) &&
      (await studio.locator('[data-dp-action="undo"]').isDisabled()) &&
      (await studio.locator('[data-dp-action="redo"]').isDisabled()) &&
      (await radius()) === '18px' &&
      (await accent()) === '#6c5ce7',
  )
  await captureScreenshotBaseline(page, 'tweak-studio', { locator: auroraRoot })
  const focusInsideStudio = await page.evaluate(() => {
    const active = document.activeElement
    const root = document.querySelector('[data-dp-tweak-studio]')
    return active !== null && root !== null && (active === root || root.contains(active))
  })
  check('opening the Tweak studio moves focus into the dialog', focusInsideStudio)
  await page.keyboard.press('Escape')
  await studio.waitFor({ state: 'hidden', timeout: 5_000 })
  const focusReturned = await page.evaluate(() => {
    const active = document.activeElement
    if (!(active instanceof HTMLElement)) return false
    return (active.textContent ?? '').includes('设计控件') || (active.getAttribute('aria-label') ?? '').includes('设计控件')
  })
  check('Escape closes the Tweak studio and returns focus to its trigger', focusReturned)
  await openStudio()
  const trapPrepared = await page.evaluate(() => {
    const root = document.querySelector('[data-dp-tweak-studio]')
    if (root === null) return false
    const focusable = [...root.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
      (element) => element.getClientRects().length > 0,
    )
    if (focusable.length < 2) return false
    focusable[focusable.length - 1].focus()
    return true
  })
  await page.keyboard.press('Tab')
  const trapHeld = await page.evaluate(() => {
    const root = document.querySelector('[data-dp-tweak-studio]')
    if (root === null) return false
    const focusable = [...root.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter(
      (element) => element.getClientRects().length > 0,
    )
    return focusable.length > 0 && document.activeElement === focusable[0]
  })
  check('Tab wraps inside the Tweak studio focus trap', trapPrepared && trapHeld)
  await blurActive()

  // ---- undo / redo (buttons and keyboard) ---------------------------------
  await radiusNumber.fill('8')
  await waitRadius('8px')
  const afterNumber = await historyState()
  check(
    'number input updates the slider, frame and undo history',
    (await radiusRange.inputValue()) === '8' &&
      (await radius()) === '8px' &&
      (await changedCount()) === 1 &&
      afterNumber.index === 1 &&
      afterNumber.length === 2 &&
      !(await studio.locator('[data-dp-action="undo"]').isDisabled()) &&
      (await studio.locator('[data-dp-action="redo"]').isDisabled()),
  )
  await studio.locator('[data-dp-action="undo"]').click()
  await waitRadius('18px')
  check(
    'undo button restores the previous value and enables redo',
    (await radius()) === '18px' &&
      (await changedCount()) === 0 &&
      JSON.stringify(await historyState()) === JSON.stringify({ index: 0, length: 2 }) &&
      (await studio.locator('[data-dp-action="undo"]').isDisabled()) &&
      !(await studio.locator('[data-dp-action="redo"]').isDisabled()),
  )
  await studio.locator('[data-dp-action="redo"]').click()
  await waitRadius('8px')
  check(
    'redo button reapplies the undone change',
    (await radius()) === '8px' &&
      (await changedCount()) === 1 &&
      !(await studio.locator('[data-dp-action="undo"]').isDisabled()),
  )
  await blurActive()
  await page.keyboard.press('Control+z')
  await waitRadius('18px')
  check('Ctrl+Z undoes inside the studio', (await radius()) === '18px' && (await changedCount()) === 0)
  await blurActive()
  await page.keyboard.press('Control+Shift+z')
  await waitRadius('8px')
  check('Shift+Ctrl+Z redoes inside the studio', (await radius()) === '8px' && (await changedCount()) === 1)
  await resetAll.click()
  await waitRadius('18px')
  await closeStudio()
  await openStudio()

  // ---- coalesced range changes and dual input -----------------------------
  await radiusRange.focus()
  for (let step = 0; step < 3; step += 1) await radiusRange.press('ArrowRight')
  await waitRadius('21px')
  const coalesced = await historyState()
  check(
    'rapid range changes coalesce into one undo step',
    (await radiusRange.inputValue()) === '21' &&
      (await radiusNumber.inputValue()) === '21' &&
      coalesced.index === 1 &&
      coalesced.length === 2 &&
      (await changedCount()) === 1,
    JSON.stringify(coalesced),
  )
  await studio.locator('[data-dp-action="undo"]').click()
  await waitRadius('18px')
  check(
    'one undo reverts the whole coalesced drag and keeps both inputs in sync',
    (await radiusRange.inputValue()) === '18' &&
      (await radiusNumber.inputValue()) === '18' &&
      (await changedCount()) === 0,
  )
  await radiusNumber.fill('12')
  await waitRadius('12px')
  check('number input drives the range slider', (await radiusRange.inputValue()) === '12')
  await radiusRange.focus()
  await radiusRange.press('ArrowLeft')
  await radiusRange.press('ArrowLeft')
  await waitRadius('10px')
  check(
    'range input drives the number field',
    (await radiusNumber.inputValue()) === '10' && (await radiusRange.inputValue()) === '10',
  )
  await resetAll.click()
  await waitRadius('18px')
  check('reset all restores every control', (await changedCount()) === 0 && (await radiusNumber.inputValue()) === '18')

  // ---- dual color / hex input ---------------------------------------------
  await accentHex.fill('#00aa88')
  await waitAccent('#00aa88')
  check(
    'hex input updates the color picker and the frame',
    (await accentColor.inputValue()).toLowerCase() === '#00aa88' &&
      (await accent()) === '#00aa88' &&
      (await changedCount()) === 1,
  )
  await accentColor.fill('#ff0000')
  await waitAccent('#ff0000')
  check(
    'color picker updates the hex field and the frame',
    (await accentHex.inputValue()).toLowerCase() === '#ff0000' && (await accent()) === '#ff0000',
  )
  await resetAll.click()
  await waitAccent('#6c5ce7')

  // ---- per-group reset vs reset all ---------------------------------------
  const firstGroupId = await studio.locator('[data-dp-tweak-group]').first().getAttribute('data-dp-tweak-group')
  await radiusNumber.fill('6')
  await waitRadius('6px')
  await studio.locator('[data-dp-tweak-select]').nth(3).selectOption('bar')
  await waitForCondition(() => frame.locator('#au-chart-svg rect.au-bar').count(), (count) => count > 0, 'chart type bar applied')
  const statusSelect = studio.locator('[data-dp-tweak-select]').last()
  await statusSelect.selectOption('refunded')
  await waitForCondition(
    () => frame.locator('#au-order-scope').innerText(),
    (text) => text.includes('已退款'),
    'order status filter applied',
  )
  await studio.locator(`[data-dp-action="reset-group"][data-dp-group="${firstGroupId}"]`).click()
  await waitRadius('18px')
  check(
    'per-group reset restores only that group',
    (await radius()) === '18px' &&
      (await studio.locator('[data-dp-tweak-select]').nth(3).inputValue()) === 'bar' &&
      (await statusSelect.inputValue()) === 'refunded' &&
      (await changedCount()) === 2,
  )
  await resetAll.click()
  await waitForCondition(
    () => studio.locator('[data-dp-tweak-changed]').getAttribute('data-dp-tweak-changed'),
    (value) => value === '0',
    'reset all clears changes across groups',
  )
  await waitForCondition(
    () => frame.locator('#au-order-scope').innerText(),
    (text) => text.includes('全部状态'),
    'reset all restores the order filter in the frame',
  )
  await waitForCondition(
    () => studio.locator('[data-dp-tweak-select]').nth(3).inputValue(),
    (value) => value === 'area',
    'reset all restores the chart type selector',
  )
  check(
    'reset all clears changes across groups',
    (await studio.locator('[data-dp-tweak-select]').nth(3).inputValue()) === 'area' &&
      (await statusSelect.inputValue()) === 'all' &&
      (await frame.locator('#au-order-scope').innerText()).includes('全部状态'),
  )

  // ---- compare against authored defaults and A/B snapshots ----------------
  await radiusNumber.fill('10')
  await waitRadius('10px')
  await studio.locator('[data-dp-action="compare"]').click()
  await waitForCondition(() => studio.locator('[data-dp-section="compare"]').count(), (count) => count === 1, 'compare section open')
  const compareText = await readText(studio.locator('[data-dp-section="compare"]'))
  const diffItem = studio.locator(`[data-dp-diff-item="${radiusId}"]`)
  check(
    'compare lists changed controls against authored defaults',
    compareText.includes('1 项与默认值不同') &&
      (await diffItem.count()) === 1 &&
      (await diffItem.locator('[data-dp-diff-default]').getAttribute('data-dp-diff-default')) === '18' &&
      (await diffItem.locator('[data-dp-diff-current]').getAttribute('data-dp-diff-current')) === '10',
  )
  await studio.locator('[data-dp-action="show-defaults"]').click()
  await waitForCondition(() => studio.getAttribute('data-dp-preview-defaults'), (value) => value === 'true', 'defaults preview active')
  await waitRadius('18px')
  check(
    'show defaults previews authored values and pauses editing',
    (await radius()) === '18px' &&
      (await studio.locator('[data-dp-preview-banner]').count()) === 1 &&
      (await studio.locator('[data-dp-action="show-defaults"]').getAttribute('aria-pressed')) === 'true' &&
      (await radiusNumber.isDisabled()),
  )
  await studio.locator('[data-dp-action="preview-exit"]').click()
  await waitForCondition(() => studio.getAttribute('data-dp-preview-defaults'), (value) => value === null, 'defaults preview exited')
  await waitRadius('10px')
  check('exiting defaults preview restores the current values', (await radius()) === '10px' && !(await radiusNumber.isDisabled()))
  await studio.locator('[data-dp-action="capture-a"]').click()
  await studio.locator('[data-dp-snapshot-a]').waitFor({ timeout: 5_000 })
  await radiusNumber.fill('22')
  await waitRadius('22px')
  check(
    'A/B snapshot compares the captured state with the current one',
    (await studio.locator('[data-dp-snapshot-a]').count()) === 1 &&
      (await studio.locator(`[data-dp-diff-ab-item="${radiusId}"]`).count()) === 1 &&
      (await readText(studio.locator('[data-dp-snapshot-a]'))).includes('22'),
  )
  await studio.locator('[data-dp-action="apply-a"]').click()
  await waitRadius('10px')
  check('applying snapshot A restores the captured values', (await radius()) === '10px')
  await studio.locator('[data-dp-action="clear-a"]').click()
  check('clearing snapshot A removes the A/B comparison', (await studio.locator('[data-dp-snapshot-a]').count()) === 0)
  await resetAll.click()
  await waitRadius('18px')

  // ---- JSON export/import --------------------------------------------------
  await radiusNumber.fill('10')
  await waitRadius('10px')
  await accentHex.fill('#00aa88')
  await waitAccent('#00aa88')
  await studio.locator('[data-dp-action="json"]').click()
  await waitForCondition(() => studio.locator('[data-dp-section="json"]').count(), (count) => count === 1, 'JSON section open')
  const jsonTextarea = studio.locator('[data-dp-tweak-json-text]')
  const exportedText = await jsonTextarea.inputValue()
  const exported = JSON.parse(exportedText)
  check(
    'JSON export contains version, design and every Tweak control',
    exported.v === 1 &&
      typeof exported.design === 'string' &&
      exported.design.includes('aurora-dashboard') &&
      exported.tweaks?.[radiusId] === 10 &&
      exported.tweaks?.[colorId] === '#00aa88' &&
      Object.keys(exported.tweaks ?? {}).length === 21,
  )
  const jsonDownloadPromise = page.waitForEvent('download', { timeout: 10_000 }).catch(() => null)
  await studio.locator('[data-dp-action="download-json"]').click()
  const jsonDownload = await jsonDownloadPromise
  let downloadedJson
  if (jsonDownload !== null) {
    try {
      downloadedJson = JSON.parse(readFileSync(await jsonDownload.path(), 'utf8'))
    } catch {
      downloadedJson = undefined
    }
  }
  check(
    'JSON download writes the current design-controls document',
    jsonDownload !== null &&
      /aurora-dashboard-tweaks\.json$/.test(jsonDownload.suggestedFilename()) &&
      downloadedJson?.v === 1 &&
      downloadedJson?.tweaks?.[radiusId] === 10 &&
      downloadedJson?.tweaks?.[colorId] === '#00aa88',
  )
  await studio.locator('[data-dp-action="copy-json"]').click()
  await expectText(studio.locator('[data-dp-json-message]'), '已复制 JSON', 'JSON copy message')
  const clipboardJson = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')
  check(
    'copy JSON copies the exported document to the clipboard',
    clipboardJson.length > 0 && JSON.parse(clipboardJson).tweaks?.[radiusId] === 10,
  )
  await jsonTextarea.fill('not-json')
  await studio.locator('[data-dp-action="apply-json"]').click()
  await expectText(studio.locator('[data-dp-json-message]'), 'JSON 格式无效。', 'invalid JSON message')
  check('invalid JSON is rejected without changing the design', (await radius()) === '10px' && (await accent()) === '#00aa88')
  await jsonTextarea.fill(JSON.stringify({ version: 1, controls: { __unknown_control__: 1 } }))
  await studio.locator('[data-dp-action="apply-json"]').click()
  await expectText(studio.locator('[data-dp-json-message]'), 'JSON 中没有匹配的控件。', 'unknown-only JSON message')
  check('JSON with no matching controls leaves the design unchanged', (await radius()) === '10px')
  const clampPayload = {
    version: 1,
    controls: { [radiusId]: 99, [colorId]: '#00aa88', __unknown_control__: true },
  }
  await jsonTextarea.fill(JSON.stringify(clampPayload))
  await studio.locator('[data-dp-action="apply-json"]').click()
  await waitRadius('28px')
  await expectText(studio.locator('[data-dp-json-message]'), '已应用 2 项，忽略 1 项。', 'JSON apply summary')
  check(
    'JSON import applies known controls, clamps ranges and ignores unknown keys',
    (await radius()) === '28px' &&
      (await accent()) === '#00aa88' &&
      (await changedCount()) === 2,
  )
  await studio.locator('[data-dp-action="refresh-json"]').click()
  const refreshed = JSON.parse(await jsonTextarea.inputValue())
  check(
    'refreshing the JSON text reflects the clamped values',
    refreshed.v === 1 && refreshed.tweaks?.[radiusId] === 28 && refreshed.tweaks?.[colorId] === '#00aa88',
  )
  await resetAll.click()
  await waitRadius('18px')

  // ---- URL share link round-trip ------------------------------------------
  await radiusNumber.fill('10')
  await waitRadius('10px')
  await accentHex.fill('#00aa88')
  await waitAccent('#00aa88')
  await studio.locator('[data-dp-action="url"]').click()
  await waitForCondition(() => studio.locator('[data-dp-section="url"]').count(), (count) => count === 1, 'URL section open')
  const urlInput = studio.locator('[data-dp-tweak-url]')
  const sharedUrl = await urlInput.inputValue()
  const decodeTweakUrl = (href) => {
    const hash = new URL(href).hash.replace(/^#/, '')
    const part = hash.split('&').find((item) => item.startsWith('dp-tweak='))
    if (part === undefined) return undefined
    const raw = decodeURIComponent(part.slice('dp-tweak='.length))
    const json = raw.startsWith('{')
      ? raw
      : Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    return JSON.parse(json)
  }
  const payload = decodeTweakUrl(sharedUrl)
  check(
    'share link encodes the changed Tweak state in the URL hash',
    sharedUrl.startsWith('http://127.0.0.1') &&
      page.url().includes('#dp-tweak=') &&
      payload?.v === 1 &&
      payload?.d === 'aurora-dashboard.design.html' &&
      payload?.c?.[radiusId] === 10 &&
      payload?.c?.[colorId] === '#00aa88',
  )
  const savedHash = new URL(sharedUrl).hash
  await studio.locator('[data-dp-action="copy-link"]').click()
  await expectText(studio.locator('[data-dp-url-message]'), '已复制链接并写入地址栏', 'copy-link message')
  const clipboardLink = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')
  check(
    'copy link writes the share hash to the address bar and clipboard',
    clipboardLink === sharedUrl && page.url().includes('#dp-tweak='),
  )
  await resetAll.click()
  await waitRadius('18px')
  await waitAccent('#6c5ce7')
  await studio.locator('[data-dp-action="clear-link"]').click()
  await expectText(studio.locator('[data-dp-url-message]'), '已从 URL 移除控件状态', 'clear-link message')
  check('removing the link clears the Tweak hash from the address bar', !page.url().includes('dp-tweak='))
  await page.evaluate((hash) => {
    window.location.hash = `keep=1&${hash.replace(/^#/, '')}`
  }, savedHash)
  await waitRadius('10px')
  await waitAccent('#00aa88')
  await expectText(auroraRoot.locator('.dp-toast'), '已从链接恢复 2 项设计控件', 'URL restore toast')
  await waitForCondition(
    () => studio.locator('[data-dp-tweak-changed]').getAttribute('data-dp-tweak-changed'),
    (value) => value === '2',
    'studio reflects the restored Tweak state',
  )
  check(
    'opening a shared link restores the encoded Tweak state',
    (await radius()) === '10px' &&
      (await accent()) === '#00aa88' &&
      (await changedCount()) === 2 &&
      new URL(page.url()).hash.includes('keep=1') &&
      new URL(page.url()).hash.includes('dp-tweak='),
    JSON.stringify({
      radius: await radius(),
      accent: await accent(),
      changed: await changedCount(),
      hash: new URL(page.url()).hash.slice(0, 120),
    }),
  )
  await studio.locator('[data-dp-action="clear-link"]').click()
  await page.evaluate(() => window.history.replaceState(null, '', window.location.pathname + window.location.search))
  await resetAll.click()
  await waitRadius('18px')
  await page.evaluate(() => {
    window.location.hash = 'dp-tweak=not-a-valid-payload'
  })
  await page.waitForTimeout(800)
  check(
    'an invalid Tweak link is ignored without changing the design',
    (await radius()) === '18px' && (await accent()) === '#6c5ce7' && (await changedCount()) === 0,
  )
  await studio.locator('[data-dp-action="clear-link"]').click()
  await page.evaluate(() => window.history.replaceState(null, '', window.location.pathname + window.location.search))
  await closeStudio()

  // ---- capture into a comment and restore through locate ------------------
  await auroraRoot.locator('[data-dp-mode="review"]').click()
  await auroraRoot.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })
  await frame.getByRole('button', { name: '查看今日报告' }).click()
  await auroraRoot.locator('.dp-comment.is-draft').waitFor({ timeout: 5_000 })
  await auroraRoot.locator('.dp-comment.is-draft .dp-comment-note').fill('Tweak capture target')
  await auroraRoot.locator('.dp-draft-add').click()
  const captureComment = await waitForMatch(
    () => reviewDesign(profileHome, auroraPath),
    (entry) => {
      for (const state of Object.values(entry?.states ?? {})) {
        const found = state?.comments?.find((comment) => comment.note === 'Tweak capture target')
        if (found) return found
      }
      return null
    },
    'Tweak capture target comment synced to the host',
  )
  await openStudio()
  const captureTarget = await readText(studio.locator('[data-dp-capture-target]'))
  check(
    'the studio exposes the active comment as capture target',
    captureTarget.includes('批注') && !(await studio.locator('[data-dp-action="capture"]').isDisabled()),
    captureTarget,
  )
  await radiusNumber.fill('10')
  await waitRadius('10px')
  await accentHex.fill('#00aa88')
  await waitAccent('#00aa88')
  await studio.locator('[data-dp-action="capture"]').click()
  await expectText(auroraRoot.locator('.dp-toast'), '已把当前设计控件捕获到', 'capture toast')
  const capturedComment = await waitForMatch(
    () => reviewDesign(profileHome, auroraPath),
    (entry) => {
      for (const state of Object.values(entry?.states ?? {})) {
        const found = state?.comments?.find((comment) => comment.id === captureComment.id)
        const controls = found?.interaction?.controls ?? []
        if (controls.some((control) => control.value === 10) && controls.some((control) => control.value === '#00aa88')) {
          return found
        }
      }
      return null
    },
    'captured Tweak state synced into the comment',
  )
  check(
    'capture to comment stores the current Tweak values on the comment',
    Array.isArray(capturedComment.interaction?.controls) &&
      capturedComment.interaction.controls.length > 0 &&
      capturedComment.interaction.controls.some((control) => control.value === 10) &&
      capturedComment.interaction.controls.some((control) => control.value === '#00aa88'),
  )
  await radiusNumber.fill('24')
  await waitRadius('24px')
  await accentHex.fill('#ff0000')
  await waitAccent('#ff0000')
  await closeStudio()
  await auroraRoot.locator('[data-dp-surface-button="comments"]').click()
  await auroraRoot.locator('[data-dp-surface="comments"]').waitFor({ timeout: 5_000 })
  const captureCard = auroraRoot.locator(`li.dp-comment[data-comment-id="${captureComment.id}"]`)
  await captureCard.locator('.dp-comment-index').click()
  await waitRadius('10px')
  await waitAccent('#00aa88')
  check(
    'locating the comment restores the captured Tweak values',
    (await radius()) === '10px' && (await accent()) === '#00aa88',
  )
  await auroraRoot.locator('[data-dp-action="close-panel"]').click()
  await auroraRoot.locator('[data-dp-surface="comments"]').waitFor({ state: 'hidden' })
  await openStudio()
  const noTargetText = await readText(studio.locator('[data-dp-capture-target]'))
  check(
    'capture is disabled when no draft or comment is selected',
    noTargetText.includes('未选中目标') && (await studio.locator('[data-dp-action="capture"]').isDisabled()),
    noTargetText,
  )
  await resetAll.click()
  await waitRadius('18px')
  await closeStudio()
  // Leave Review/saved-view state and wait out the capture toast before the
  // design-depth screenshots (a saved-view banner or toast must not be baked
  // into the screens prototype baseline).
  const followPreview = auroraRoot.getByRole('button', { name: '返回预览视图' })
  if ((await followPreview.count()) > 0) {
    await followPreview.click().catch(() => {})
    await page.waitForTimeout(250)
  }
  await auroraRoot.locator('.dp-toast').waitFor({ state: 'hidden', timeout: 6_000 }).catch(() => {})
  await page.evaluate(() => window.history.replaceState(null, '', window.location.pathname + window.location.search))
}

/**
 * Exercise design depth on the multi-screen Aurora demo: screens navigator,
 * in-frame click-through prototype history and back, review-mode prototype
 * guard, component state selector + retry, tokens panel (CSS/attribute/Tweak
 * rows, edit, JSON export/import/reset) and screen/state capture + locate.
 */
async function runDesignDepthChecks(page, opts) {
  const { profileHome, workspace } = opts
  const auroraPath = join(workspace, 'aurora-dashboard.design.html')
  const auroraRoot = page.locator('[data-dp-seat="tab"]:visible').filter({
    has: page.locator('iframe.dp-frame[title="aurora-dashboard.design.html"]'),
  })
  const frame = page.frameLocator('iframe.dp-frame[title="aurora-dashboard.design.html"]')
  const app = frame.locator('#aurora-app')
  const screensBar = auroraRoot.locator('[data-dp-screens]')
  const stateSelector = auroraRoot.locator('[data-dp-states-selector]')
  const stateSelect = auroraRoot.locator('[data-dp-state-select]')
  const tokensButton = auroraRoot.locator('[data-dp-action="tokens"]')
  const tokensPanel = auroraRoot.locator('[data-dp-tokens-panel]')
  const activeScreen = () => screensBar.getAttribute('data-dp-screen-active')
  const screenCount = () => readText(auroraRoot.locator('[data-dp-screen-count]'))
  const waitScreen = (id) => waitForCondition(activeScreen, (value) => value === id, `active screen is ${id}`)
  const waitState = (value) =>
    waitForCondition(() => app.getAttribute('data-dp-state'), (state) => state === value, `Aurora state is ${value}`)
  const screenHidden = (id) => frame.locator(`#aurora-app [data-dp-screen="${id}"]`).getAttribute('hidden')
  const computedToken = (name) =>
    frame.locator('html').evaluate((element, token) => getComputedStyle(element).getPropertyValue(token).trim(), name)

  await screensBar.waitFor({ timeout: 15_000 })
  await stateSelector.waitFor({ timeout: 10_000 })
  await tokensButton.waitFor({ timeout: 10_000 })
  // Normalize: interaction mode, no open sheet/tokens panel, dashboard + default state.
  if ((await auroraRoot.getAttribute('data-dp-panel')) !== 'none') {
    const close = auroraRoot.locator('[data-dp-action="close-panel"]')
    if ((await close.count()) > 0) await close.first().click().catch(() => {})
    await page.waitForTimeout(250)
  }
  if ((await auroraRoot.locator('[data-dp-mode="interaction"]').getAttribute('aria-pressed')) !== 'true') {
    await auroraRoot.locator('[data-dp-mode="interaction"]').click().catch(() => {})
    await page.waitForTimeout(250)
  }
  if ((await tokensPanel.count()) > 0) {
    await tokensPanel.locator('[data-dp-token-action="close"]').click().catch(() => {})
    await tokensPanel.waitFor({ state: 'hidden' }).catch(() => {})
  }
  if ((await activeScreen()) !== 'dashboard') {
    await screensBar.locator('[data-dp-screen-item="dashboard"]').click()
    await waitScreen('dashboard')
  }
  if ((await stateSelect.inputValue()) !== 'default') {
    await stateSelect.selectOption('default')
    await waitState('default')
  }
  const residualFollowPreview = auroraRoot.getByRole('button', { name: '返回预览视图' })
  if ((await residualFollowPreview.count()) > 0) {
    await residualFollowPreview.click().catch(() => {})
    await page.waitForTimeout(250)
  }
  await auroraRoot.locator('.dp-toast').waitFor({ state: 'hidden', timeout: 6_000 }).catch(() => {})

  // ---- screens navigator + in-frame prototype + back ----------------------
  const screenItems = await screensBar.locator('[data-dp-screen-item]').evaluateAll((nodes) =>
    nodes.map((node) => ({
      id: node.getAttribute('data-dp-screen-item'),
      label: (node.textContent ?? '').replace(/\s+/g, ' ').trim(),
      pressed: node.getAttribute('aria-pressed'),
    })),
  )
  check(
    'the screens navigator lists Aurora screens and starts on the dashboard',
    JSON.stringify(screenItems.map((item) => `${item.id}:${item.label}`)) ===
      JSON.stringify(['dashboard:总览', 'orders:订单', 'analytics:分析']) &&
      screenItems.find((item) => item.id === 'dashboard')?.pressed === 'true' &&
      (await screensBar.getAttribute('data-dp-screens-layout')) === 'switch' &&
      (await screenCount()) === '1 / 3' &&
      (await screensBar.locator('[data-dp-screen-back]').isDisabled()) &&
      (await screensBar.locator('[data-dp-screen-prev]').isDisabled()) &&
      !(await screensBar.locator('[data-dp-screen-next]').isDisabled()) &&
      (await screenHidden('dashboard')) === null &&
      (await screenHidden('orders')) !== null &&
      (await screenHidden('analytics')) !== null,
  )
  await frame.locator('[data-dp-screen="dashboard"] [data-dp-goto="orders"]').first().click()
  await waitScreen('orders')
  await waitForCondition(
    () => frame.locator('#au-all-orders-body tr').count(),
    (count) => count > 0,
    'orders screen table rendered',
  )
  check(
    'a prototype click from the dashboard opens the orders screen',
    (await screenCount()) === '2 / 3' &&
      (await screenHidden('orders')) === null &&
      (await screenHidden('dashboard')) !== null &&
      !(await screensBar.locator('[data-dp-screen-back]').isDisabled()) &&
      (await frame.locator('#au-all-orders-body tr').count()) >= 8,
  )
  await frame.locator('[data-dp-screen="orders"] [data-dp-goto="analytics"]').first().click()
  await waitScreen('analytics')
  check(
    'prototype links continue to analytics and enable the back history',
    (await screenCount()) === '3 / 3' &&
      (await screenHidden('analytics')) === null &&
      (await screenHidden('orders')) !== null &&
      (await frame.locator('.au-channel-bars li').count()) >= 4 &&
      (await screensBar.locator('[data-dp-screen-next]').isDisabled()) &&
      !(await screensBar.locator('[data-dp-screen-back]').isDisabled()),
  )
  await captureScreenshotBaseline(page, 'screens-prototype', { locator: auroraRoot })
  await screensBar.locator('[data-dp-screen-back]').click()
  await waitScreen('orders')
  check(
    'prototype back returns to the previous screen',
    (await screenCount()) === '2 / 3' &&
      (await screenHidden('orders')) === null &&
      (await screenHidden('analytics')) !== null &&
      !(await screensBar.locator('[data-dp-screen-back]').isDisabled()),
  )
  await screensBar.locator('[data-dp-screen-back]').click()
  await waitScreen('dashboard')
  check(
    'prototype back returns to the dashboard and disables at history start',
    (await screenCount()) === '1 / 3' &&
      (await screenHidden('dashboard')) === null &&
      (await screensBar.locator('[data-dp-screen-back]').isDisabled()),
  )
  await screensBar.locator('[data-dp-screen-item="orders"]').click()
  await waitScreen('orders')
  await screensBar.locator('[data-dp-screen-next]').click()
  await waitScreen('analytics')
  check(
    'screen items and next/prev drive the frame and count',
    (await screenCount()) === '3 / 3' &&
      (await screensBar.locator('[data-dp-screen-item="analytics"]').getAttribute('aria-pressed')) === 'true' &&
      (await frame.locator('#aurora-app [data-dp-screen="analytics"]').getAttribute('data-dp-screen-active')) === 'true' &&
      (await frame.locator('#aurora-app [data-dp-screen="orders"]').getAttribute('data-dp-screen-active')) === 'false' &&
      (await screensBar.locator('[data-dp-screen-next]').isDisabled()) &&
      !(await screensBar.locator('[data-dp-screen-prev]').isDisabled()),
  )
  await screensBar.locator('[data-dp-screen-prev]').click()
  await waitScreen('orders')
  await screensBar.locator('[data-dp-screen-prev]').click()
  await waitScreen('dashboard')
  check(
    'previous returns to the first screen and disables there',
    (await screenCount()) === '1 / 3' &&
      (await screensBar.locator('[data-dp-screen-prev]').isDisabled()) &&
      (await screenHidden('dashboard')) === null,
  )

  // Existing interactions keep working on the new orders screen.
  await screensBar.locator('[data-dp-screen-item="orders"]').click()
  await waitScreen('orders')
  await frame.locator('[data-dp-screen="orders"] [data-au-order-filter="done"]').click()
  await waitForCondition(
    () => frame.locator('#au-page-scope').innerText(),
    (text) => text.includes('已完成'),
    'orders screen status filter applied',
  )
  check(
    'the orders screen keeps its filter interaction',
    (await frame.locator('#au-all-orders-body tr').count()) >= 1 &&
      (await frame.locator('[data-dp-screen="orders"] [data-au-order-filter="done"]').getAttribute('aria-pressed')) === 'true',
  )
  await frame.locator('[data-dp-screen="orders"] [data-au-order-filter="all"]').click()
  await waitForCondition(
    () => frame.locator('#au-page-scope').innerText(),
    (text) => text.includes('全部状态'),
    'orders screen status filter reset',
  )

  // In Review mode a prototype link must be annotated, never navigate.
  await screensBar.locator('[data-dp-screen-item="dashboard"]').click()
  await waitScreen('dashboard')
  await auroraRoot.locator('[data-dp-mode="review"]').click()
  await auroraRoot.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })
  await frame.locator('[data-dp-screen="dashboard"] a[data-dp-goto="analytics"]').filter({ hasText: '查看渠道分析' }).click()
  await auroraRoot.locator('.dp-comment.is-draft').waitFor({ timeout: 5_000 })
  check(
    'in Review mode a prototype link is annotated instead of navigating',
    (await activeScreen()) === 'dashboard' &&
      (await screenCount()) === '1 / 3' &&
      (await screenHidden('analytics')) !== null &&
      (await auroraRoot.locator('.dp-comment.is-draft').count()) === 1,
  )
  await auroraRoot.locator('.dp-draft-discard').click()
  await auroraRoot.locator('[data-dp-action="close-panel"]').click()
  await auroraRoot.locator('[data-dp-surface="comments"]').waitFor({ state: 'hidden' })
  await page.waitForTimeout(300)

  // ---- component states ----------------------------------------------------
  const stateOptions = await stateSelect.locator('option').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('value')))
  check(
    'the state selector exposes the Aurora component states',
    JSON.stringify(stateOptions) === JSON.stringify(['default', 'loading', 'empty', 'error']) &&
      (await stateSelector.getAttribute('data-dp-state-active')) === 'default' &&
      (await app.getAttribute('data-dp-state')) === 'default' &&
      (await frame.locator('#au-state-banner').getAttribute('hidden')) !== null,
  )
  await stateSelect.selectOption('error')
  await waitState('error')
  await expectText(frame.locator('#au-state-banner-text'), '数据加载失败，请重试。', 'error state banner text')
  check(
    'selecting the error state re-renders the design and shows the banner',
    (await stateSelector.getAttribute('data-dp-state-active')) === 'error' &&
      (await frame.locator('#au-state-banner').getAttribute('data-dp-state-banner')) === 'error' &&
      (await frame.locator('#au-state-banner').isVisible()) &&
      !(await frame.locator('#au-state-retry').isHidden()) &&
      (await frame.locator('#au-orders-body').innerText()).includes('订单加载失败，请重试'),
  )
  await frame.locator('#au-state-retry').click()
  await waitState('default')
  check(
    'the error-state retry returns to the default state',
    (await stateSelect.inputValue()) === 'default' &&
      (await stateSelector.getAttribute('data-dp-state-active')) === 'default' &&
      (await frame.locator('#au-state-banner').isHidden()),
  )
  await stateSelect.selectOption('loading')
  await waitState('loading')
  await screensBar.locator('[data-dp-screen-item="orders"]').click()
  await waitScreen('orders')
  check(
    'component state persists across screens',
    (await app.getAttribute('data-dp-state')) === 'loading' &&
      (await stateSelector.getAttribute('data-dp-state-active')) === 'loading' &&
      (await frame.locator('#au-state-banner-text').innerText()).includes('正在加载最新数据…') &&
      (await frame.locator('#au-all-orders-body').innerText()).includes('正在加载订单…'),
  )
  await stateSelect.selectOption('empty')
  await waitState('empty')
  check(
    'the empty state shows deterministic empty copy on the orders screen',
    (await frame.locator('#au-state-banner-text').innerText()).includes('暂无数据，试试调整筛选条件或稍后再看。') &&
      (await frame.locator('#au-all-orders-body').innerText()).includes('暂无订单数据'),
  )
  await stateSelect.selectOption('default')
  await waitState('default')

  // ---- design tokens panel -------------------------------------------------
  await tokensButton.click()
  await tokensPanel.waitFor({ timeout: 5_000 })
  const initialOkToken = await computedToken('--dp-token-color-ok')
  const initialChartToken = await computedToken('--dp-token-color-chart')
  const okRow = tokensPanel.locator('[data-dp-token="--dp-token-color-ok"]')
  const okInput = okRow.locator('[data-dp-token-input]')
  let tokenJson
  try {
    tokenJson = JSON.parse(await tokensPanel.locator('[data-dp-tokens-json]').inputValue())
  } catch {
    tokenJson = undefined
  }
  check(
    'the tokens panel lists CSS, attribute and Tweak-derived tokens',
    (await tokensPanel.getAttribute('role')) === 'dialog' &&
      (await okRow.count()) === 1 &&
      (await okRow.getAttribute('data-dp-token-source')) === 'css' &&
      (await okRow.locator('[data-dp-token-swatch]').count()) === 1 &&
      (await okInput.inputValue()).includes('#096b4b') &&
      (await tokensPanel.locator('[data-dp-token="--dp-token-shadow-card"]').getAttribute('data-dp-token-source')) === 'attribute' &&
      (await tokensPanel.locator('[data-dp-tokens-tweak] [data-dp-token-source="tweak"]').count()) >= 1 &&
      tokenJson?.v === 1 &&
      typeof tokenJson?.tokens?.['--dp-token-color-ok'] === 'string' &&
      typeof tokenJson?.tokens?.['--dp-token-color-chart'] === 'string' &&
      Object.keys(tokenJson?.tokens ?? {}).length >= 15,
    JSON.stringify({ initialOkToken, initialChartToken, tokenKeys: Object.keys(tokenJson?.tokens ?? {}).length }),
  )
  await okInput.fill('#ff0000')
  await waitForCondition(
    () => computedToken('--dp-token-color-ok'),
    (value) => value === '#ff0000',
    'token edit applies to the frame root',
  )
  await expectText(tokensPanel.locator('[data-dp-tokens-status]'), '已更新令牌', 'token updated status')
  check(
    'editing a token updates the frame root and derived design color',
    (await computedToken('--dp-token-color-ok')) === '#ff0000' &&
      (await frame.locator('.au-delta.up').first().evaluate((element) => getComputedStyle(element).color)) === 'rgb(255, 0, 0)' &&
      (await tokensPanel.locator('[data-dp-tokens-status]').getAttribute('data-dp-tokens-status-tone')) === 'info',
  )
  await tokensPanel.locator('[data-dp-token-action="export-json"]').click()
  const exportedTokens = JSON.parse(await tokensPanel.locator('[data-dp-tokens-json]').inputValue())
  check(
    'token JSON export reflects the edited value',
    exportedTokens.v === 1 &&
      exportedTokens.tokens?.['--dp-token-color-ok'] === '#ff0000' &&
      exportedTokens.tokens?.['--dp-token-color-chart'] === initialChartToken,
    JSON.stringify(exportedTokens.tokens?.['--dp-token-color-ok']),
  )
  await tokensPanel.locator('[data-dp-token-action="copy-json"]').click()
  await expectText(tokensPanel.locator('[data-dp-tokens-status]'), '已复制 JSON', 'tokens copy status')
  const clipboardTokens = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '')
  check(
    'copy JSON copies the token document',
    clipboardTokens.length > 0 && JSON.parse(clipboardTokens).tokens?.['--dp-token-color-ok'] === '#ff0000',
  )
  await tokensPanel.locator('[data-dp-tokens-json]').fill(
    JSON.stringify({ v: 1, tokens: { '--dp-token-color-ok': '#00aa88', '--dp-token-color-chart': '#ff8800' } }),
  )
  await tokensPanel.locator('[data-dp-token-action="apply-json"]').click()
  await waitForCondition(
    async () => [await computedToken('--dp-token-color-ok'), await computedToken('--dp-token-color-chart')].join('|'),
    (value) => value === '#00aa88|#ff8800',
    'token JSON applied to the frame root',
  )
  await expectText(tokensPanel.locator('[data-dp-tokens-status]'), '已应用 2 个令牌', 'token JSON apply status')
  check(
    'token JSON import applies the changed tokens live',
    (await computedToken('--dp-token-color-ok')) === '#00aa88' &&
      (await computedToken('--dp-token-color-chart')) === '#ff8800',
  )
  await tokensPanel.locator('[data-dp-tokens-json]').fill('not-json')
  await tokensPanel.locator('[data-dp-token-action="apply-json"]').click()
  await waitForCondition(
    () => tokensPanel.locator('[data-dp-tokens-status]').getAttribute('data-dp-tokens-status-tone'),
    (tone) => tone === 'error',
    'invalid token JSON rejected',
  )
  check(
    'invalid token JSON is rejected without changing the frame',
    (await readText(tokensPanel.locator('[data-dp-tokens-status]'))).includes('JSON 无效') &&
      (await computedToken('--dp-token-color-ok')) === '#00aa88' &&
      (await computedToken('--dp-token-color-chart')) === '#ff8800',
  )
  await tokensPanel.locator('[data-dp-token-action="reset-tokens"]').click()
  await waitForCondition(
    () => computedToken('--dp-token-color-ok'),
    (value) => value === initialOkToken,
    'token reset restores the authored value',
  )
  await expectText(tokensPanel.locator('[data-dp-tokens-status]'), '已重置令牌', 'tokens reset status')
  check(
    'reset tokens restores every authored token value',
    (await computedToken('--dp-token-color-ok')) === initialOkToken &&
      (await computedToken('--dp-token-color-chart')) === initialChartToken,
  )
  await tokensPanel.locator('[data-dp-token-action="close"]').click()
  await tokensPanel.waitFor({ state: 'hidden' })

  // ---- comment captures screen+state and locate restores both -------------
  await screensBar.locator('[data-dp-screen-item="orders"]').click()
  await waitScreen('orders')
  await stateSelect.selectOption('empty')
  await waitState('empty')
  await auroraRoot.locator('[data-dp-mode="review"]').click()
  await auroraRoot.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })
  await frame.locator('[data-dp-screen="orders"] h1').click()
  await auroraRoot.locator('.dp-comment.is-draft').waitFor({ timeout: 5_000 })
  await auroraRoot.locator('.dp-comment.is-draft .dp-comment-note').fill('订单空状态批注')
  await auroraRoot.locator('.dp-draft-add').click()
  const depthComment = await waitForMatch(
    () => reviewDesign(profileHome, auroraPath),
    (entry) => {
      for (const state of Object.values(entry?.states ?? {})) {
        const found = state?.comments?.find((comment) => comment.note === '订单空状态批注')
        if (found) return found
      }
      return null
    },
    'screen+state comment synced to the host',
  )
  check(
    'a comment on the orders screen records its screen and component state',
    depthComment.view?.screen === 'orders' &&
      depthComment.view?.state === 'empty' &&
      (await screenHidden('orders')) === null &&
      (await app.getAttribute('data-dp-state')) === 'empty',
    JSON.stringify(depthComment.view ?? null),
  )
  await screensBar.locator('[data-dp-screen-item="dashboard"]').click()
  await waitScreen('dashboard')
  await stateSelect.selectOption('default')
  await waitState('default')
  const depthCard = auroraRoot.locator(`li.dp-comment[data-comment-id="${depthComment.id}"]`)
  await depthCard.locator('.dp-comment-index').click()
  await waitScreen('orders')
  await waitState('empty')
  check(
    'locating the comment restores its screen and component state',
    (await activeScreen()) === 'orders' &&
      (await app.getAttribute('data-dp-state')) === 'empty' &&
      (await frame.locator('#au-state-banner-text').innerText()).includes('暂无数据，试试调整筛选条件或稍后再看。'),
  )
  await expectText(auroraRoot.locator('.dp-banner'), '正在查看标注时的布局', 'saved-view banner')
  await auroraRoot.getByRole('button', { name: '返回预览视图' }).click()
  await waitScreen('dashboard')
  await waitState('default')
  check(
    'returning to the preview view restores the screen and state from before locate',
    (await activeScreen()) === 'dashboard' &&
      (await screenCount()) === '1 / 3' &&
      (await app.getAttribute('data-dp-state')) === 'default' &&
      (await frame.locator('#au-state-banner').isHidden()),
  )
  await auroraRoot.locator('[data-dp-action="close-panel"]').click()
  await auroraRoot.locator('[data-dp-surface="comments"]').waitFor({ state: 'hidden' })
  await stateSelect.selectOption('default')
  await waitState('default')
  await screensBar.locator('[data-dp-screen-item="dashboard"]').click()
  await waitScreen('dashboard')
  await page.waitForTimeout(300)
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
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined))
  await page.keyboard.press('c')
  await commentsSurface.waitFor({ timeout: 5_000 })
  const shortcutOpenedComments = (await reviewRoot.getAttribute('data-dp-panel')) === 'comments'
  await page.keyboard.press('Escape')
  await commentsSurface.waitFor({ state: 'hidden', timeout: 5_000 })
  check(
    'review keyboard shortcuts open the comments surface and Escape closes it',
    shortcutOpenedComments &&
      (await reviewRoot.getAttribute('data-dp-panel')) === 'none' &&
      (await reviewRoot.locator('[data-dp-mode="interaction"]').getAttribute('aria-pressed')) === 'true',
  )
  await page.keyboard.press('r')
  await reviewRoot.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })
  const shortcutEnteredReview = (await reviewRoot.locator('[data-dp-mode="review"]').getAttribute('aria-pressed')) === 'true'
  await page.keyboard.press('r')
  await reviewRoot.locator('[data-dp-dock]').waitFor({ state: 'hidden', timeout: 5_000 })
  check(
    'the R shortcut toggles Review mode on and off',
    shortcutEnteredReview &&
      (await reviewRoot.locator('[data-dp-mode="interaction"]').getAttribute('aria-pressed')) === 'true' &&
      (await reviewRoot.locator('[data-dp-dock]').count()) === 0,
  )
  await reviewRoot.locator('[data-dp-mode="review"]').click()
  await reviewRoot.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })
  await captureScreenshotBaseline(page, 'review-first', { locator: reviewRoot })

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
  await draftCard.locator('.dp-comment-note').press('r')
  await page.waitForTimeout(200)
  check(
    'single-key review shortcuts are ignored while typing in a note field',
    (await draftCard.locator('.dp-comment-note').inputValue()).endsWith('r') &&
      (await reviewRoot.locator('[data-dp-mode="review"]').getAttribute('aria-pressed')) === 'true' &&
      (await reviewRoot.locator('[data-dp-dock]').count()) === 1 &&
      (await reviewRoot.locator('.dp-comment.is-draft').count()) === 1,
  )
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
  const evidenceTrigger = reviewRoot.locator('.dp-comment [data-dp-evidence]').first()
  await evidenceTrigger.click()
  await evidenceDialog.waitFor({ timeout: 5_000 })
  const evidenceFocus = await page.evaluate(() => {
    const dialog = document.querySelector('[data-dp-evidence-dialog]')
    const active = document.activeElement
    return {
      modal: dialog?.getAttribute('aria-modal') ?? null,
      role: dialog?.getAttribute('role') ?? null,
      inside: dialog !== null && active !== null && (active === dialog || dialog.contains(active)),
    }
  })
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
  await page.keyboard.press('Escape')
  await evidenceDialog.waitFor({ state: 'hidden' })
  const evidenceFocusReturned = await page.evaluate(() => document.activeElement?.matches('.dp-comment [data-dp-evidence]') === true)
  check(
    'the evidence dialog is modal, focuses its close control and closes on Escape back to its trigger',
    evidenceFocus.modal === 'true' &&
      evidenceFocus.role === 'dialog' &&
      evidenceFocus.inside &&
      evidenceFocusReturned,
    JSON.stringify({ ...evidenceFocus, returned: evidenceFocusReturned }),
  )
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
  const replyStatsBefore = await stablePreviewCommandCount(page, probe, 'before-reply')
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
  const replyStatsAfter = await stablePreviewCommandCount(page, probe, 'after-reply')
  check(
    'review UI writes still log design-preview command rows in the chat',
    replyStatsAfter.count > replyStatsBefore.count,
    `design-preview command rows ${replyStatsBefore.count} -> ${replyStatsAfter.count}`,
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

  // ---- non-logging review reads: workspace mirror, fallback ----------------
  const mirrorFile = reviewMirrorPath(reviewPath)
  const mirrorSnapshot = await waitForMatch(
    () => ({ mirror: readJsonFile(mirrorFile), canonical: reviewDesign(profileHome, reviewPath) }),
    (value) => {
      const { mirror, canonical } = value ?? {}
      if (!mirror || !canonical) return null
      if (mirror.v !== 1 || mirror.designPath !== reviewPath) return null
      if (JSON.stringify(mirror.versions) !== JSON.stringify(canonical.versions)) return null
      if (Object.keys(mirror.states ?? {}).sort().join(',') !== Object.keys(canonical.states ?? {}).sort().join(',')) return null
      if (JSON.stringify(mirror.states?.[r1]?.comments ?? null) !== JSON.stringify(canonical.states?.[r1]?.comments ?? null)) return null
      if (JSON.stringify(mirror.states?.[r1]?.agentNotes ?? null) !== JSON.stringify(canonical.states?.[r1]?.agentNotes ?? null)) return null
      return value
    },
    'workspace review mirror matches the canonical host store',
  )
  check(
    'the host mirrors the review entry next to the design',
    mirrorFile === join(dirname(reviewPath), '.design-preview', `${reviewFixtureName}.review.json`) &&
      mirrorSnapshot.mirror.states[r1].comments.length === 3 &&
      mirrorSnapshot.mirror.states[r1].agentNotes.length === 1 &&
      mirrorSnapshot.mirror.states[r1].comments.find((comment) => comment.id === primary.id)?.resolved === true,
  )

  // Close the comments sheet so polling is off: a focus refresh then performs
  // pure mirror reads and must add no design-preview command rows.
  await reviewRoot.locator('[data-dp-action="close-panel"]').click()
  await commentsSurface.waitFor({ state: 'hidden' })
  const mirrorReadBase = await stablePreviewCommandCount(page, probe, 'mirror-read-base')
  await refreshReview(page)
  await page.waitForTimeout(700)
  const mirrorReadAfter = await stablePreviewCommandCount(page, probe, 'mirror-read-focus')
  const focusRows = previewRowsBetween(mirrorReadBase, mirrorReadAfter)
  const focusStateRows = previewStateRows(focusRows)
  if (focusRows.length > 0) log(`mirror focus rows: ${describePreviewRows(focusRows)}`)
  check(
    'focus refresh reads the workspace mirror without logging a design-preview state read',
    focusStateRows.length === 0,
    `design-preview rows ${mirrorReadBase.count} -> ${mirrorReadAfter.count}; state reads: ${describePreviewRows(focusStateRows)}; all new rows: ${describePreviewRows(focusRows)}`,
  )

  // Open the surface again: debounced presence writes once, while the 3s poll
  // reads the mirror and must not add more command rows.
  await reviewRoot.locator('[data-dp-surface-button="comments"]').click()
  await commentsSurface.waitFor({ timeout: 8_000 })
  const pollBase = await stablePreviewCommandCount(page, probe, 'mirror-poll-base')
  await page.waitForTimeout(3_700)
  const pollAfter = await stablePreviewCommandCount(page, probe, 'mirror-poll-after')
  const pollRows = previewRowsBetween(pollBase, pollAfter)
  const pollStateRows = previewStateRows(pollRows)
  if (pollRows.length > 0) log(`mirror poll rows: ${describePreviewRows(pollRows)}`)
  check(
    'polling an open review surface reads the mirror without additional design-preview state reads',
    pollStateRows.length === 0 &&
      (await reviewRoot.getAttribute('data-dp-panel')) === 'comments' &&
      (await commentsSurface.isVisible()) &&
      (await reviewRoot.locator('.dp-review-state').getAttribute('data-dp-state')) === 'in-review',
    `design-preview rows ${pollBase.count} -> ${pollAfter.count}; state reads: ${describePreviewRows(pollStateRows)}; panel ${await reviewRoot.getAttribute('data-dp-panel')}; all new rows: ${describePreviewRows(pollRows)}`,
  )

  // A malformed mirror falls back to the command until the next host write.
  await reviewRoot.locator('[data-dp-action="close-panel"]').click()
  await commentsSurface.waitFor({ state: 'hidden' })
  const invalidBase = await stablePreviewCommandCount(page, probe, 'mirror-invalid-base')
  writeFileSync(mirrorFile, '{"v":1,"states":')
  await refreshReview(page)
  await page.waitForTimeout(900)
  const invalidAfter = await stablePreviewCommandCount(page, probe, 'mirror-invalid-after')
  check(
    'a malformed mirror falls back to the design-preview command',
    invalidAfter.count > invalidBase.count,
    `design-preview command rows ${invalidBase.count} -> ${invalidAfter.count}`,
  )
  await reviewRoot.locator('[data-dp-surface-button="comments"]').click()
  await commentsSurface.waitFor({ timeout: 8_000 })
  await waitForMatch(
    () => readJsonFile(mirrorFile),
    (mirror) => (mirror?.v === 1 && mirror.states?.[r1]?.comments?.length === 3 ? mirror : null),
    'the next review write repairs the malformed mirror',
  )

  // An absent mirror also falls back, and the UI keeps working.
  await reviewRoot.locator('[data-dp-action="close-panel"]').click()
  await commentsSurface.waitFor({ state: 'hidden' })
  const fallbackBase = await stablePreviewCommandCount(page, probe, 'mirror-absent-base')
  const mirrorBackup = `${mirrorFile}.bak`
  rmSync(mirrorBackup, { force: true })
  renameSync(mirrorFile, mirrorBackup)
  const mirrorAbsent = !existsSync(mirrorFile)
  await refreshReview(page)
  await page.waitForTimeout(900)
  const fallbackAfter = await stablePreviewCommandCount(page, probe, 'mirror-absent-after')
  const fallbackRows = previewRowsBetween(fallbackBase, fallbackAfter)
  const fallbackStateRows = previewStateRows(fallbackRows)
  if (fallbackRows.length > 0) log(`mirror absent rows: ${describePreviewRows(fallbackRows)}`)
  check(
    'an absent mirror falls back to the design-preview command',
    mirrorAbsent && fallbackStateRows.length > 0 && fallbackAfter.count > fallbackBase.count,
    `mirror absent at rename: ${mirrorAbsent}; design-preview rows ${fallbackBase.count} -> ${fallbackAfter.count}; state reads: ${describePreviewRows(fallbackStateRows)}; all new rows: ${describePreviewRows(fallbackRows)}`,
  )
  await reviewRoot.locator('[data-dp-surface-button="comments"]').click()
  await commentsSurface.waitFor({ timeout: 8_000 })
  await expectValue(() => commentCards.count(), 3, 'comments remain available through the fallback read')
  await waitForMatch(
    () => readJsonFile(mirrorFile),
    (mirror) => (mirror?.v === 1 && mirror.designPath === reviewPath && mirror.states?.[r1]?.comments?.length === 3 ? mirror : null),
    'a review write restores the workspace mirror',
  )
  rmSync(mirrorBackup, { force: true })
  check(
    'a review write restores the workspace mirror after it was removed',
    existsSync(mirrorFile) && readJsonFile(mirrorFile)?.designPath === reviewPath,
  )
  await reviewRoot.locator('[data-dp-mode="review"]').click()
  await reviewRoot.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })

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

  await waitForMatch(
    () => readJsonFile(reviewMirrorPath(reviewPath)),
    (mirror) => (mirror?.states?.['e2e-old']?.comments?.length === 3 ? mirror : null),
    'the workspace mirror receives the older revision',
  )
  check(
    'the workspace mirror receives the older revision',
    readJsonFile(reviewMirrorPath(reviewPath))?.states?.['e2e-old']?.comments?.length === 3 &&
      readJsonFile(reviewMirrorPath(reviewPath))?.versions?.length === 3,
  )
  const versionReadBase = await stablePreviewCommandCount(page, probe, 'version-read-base')
  await reviewRoot.locator('[data-dp-version-open="e2e-old"]').click()
  const oldDetail = reviewRoot.locator('[data-dp-version-detail="e2e-old"]')
  await oldDetail.waitFor({ timeout: 8_000 })
  await expectText(oldDetail.locator('.dp-version-banner-label'), '正在查看 v3（只读）', 'older version banner')
  await expectText(oldDetail.locator('.dp-version-counts'), '3 条批注 · 1 已解决', 'older version counts')
  await waitForCondition(() => oldDetail.locator('[data-dp-diff]').count(), (count) => count === 1, 'version diff rendered')
  const versionReadAfter = await stablePreviewCommandCount(page, probe, 'version-read-after')
  const versionRows = previewRowsBetween(versionReadBase, versionReadAfter)
  const versionStateRows = previewStateRows(versionRows)
  if (versionRows.length > 0) log(`mirror version rows: ${describePreviewRows(versionRows)}`)
  check(
    'loading an older revision reads the workspace mirror without a design-preview state read',
    versionStateRows.length === 0,
    `design-preview rows ${versionReadBase.count} -> ${versionReadAfter.count}; state reads: ${describePreviewRows(versionStateRows)}; all new rows: ${describePreviewRows(versionRows)}`,
  )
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
    JSON.stringify({ ok: good?.ok, checks: good?.checks?.counts, accessibility: good?.accessibility?.counts }).slice(0, 500),
  )
  const goodA11y = good?.accessibility
  check(
    'design_preview_qa reports a clean accessibility section for Aurora',
    goodA11y?.counts?.contrastFailures === 0 &&
      goodA11y?.counts?.smallTargets === 0 &&
      goodA11y?.counts?.imageAltIssues === 0 &&
      goodA11y?.counts?.fontIssues === 0 &&
      Array.isArray(goodA11y?.contrastFailures) &&
      goodA11y.contrastFailures.length === 0 &&
      Array.isArray(goodA11y?.smallTargets) &&
      goodA11y.smallTargets.length === 0 &&
      Array.isArray(goodA11y?.imageAltIssues) &&
      goodA11y.imageAltIssues.length === 0 &&
      Array.isArray(goodA11y?.fontIssues) &&
      goodA11y.fontIssues.length === 0 &&
      goodA11y?.touchGuidance?.minimum === 24 &&
      goodA11y?.touchGuidance?.recommended === 44 &&
      typeof goodA11y?.touchGuidance?.underRecommended === 'number' &&
      normalizeText(goodTextBlock?.text).includes('Accessibility: contrast, target sizes, image alt, and fonts passed.'),
    JSON.stringify(goodA11y ?? null).slice(0, 700),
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

  const qaMobile = await probeCall(
    page,
    probe,
    {
      id: 'qa-aurora-mobile',
      tool: 'design_preview_qa',
      args: { path: 'aurora-dashboard.design.html', viewport: 'mobile', theme: 'light' },
    },
    60_000,
  )
  const mobile = qaMobile.value
  const mobileText = normalizeText((qaMobile.content ?? []).find((block) => block.type === 'text')?.text ?? '')
  const mobileImage = (qaMobile.content ?? []).find((block) => block.type === 'image')
  const mobileA11y = mobile?.accessibility
  check(
    'design_preview_qa renders Aurora on mobile with clean accessibility',
    qaMobile.isError === false &&
      mobile?.ok === true &&
      mobile?.viewport === 'mobile' &&
      mobile?.width === 390 &&
      mobile?.height === 844 &&
      mobile?.theme === 'light' &&
      mobile?.screenshot?.width === 390 &&
      mobile?.screenshot?.height === 844 &&
      mobile?.pageHeight >= 844 &&
      mobile?.checks?.counts?.consoleErrors === 0 &&
      mobile?.checks?.counts?.pageErrors === 0 &&
      mobile?.checks?.counts?.brokenResources === 0 &&
      mobile?.checks?.counts?.imageFailures === 0 &&
      mobile?.checks?.horizontalOverflow?.overflow === false &&
      mobileA11y?.counts?.contrastFailures === 0 &&
      mobileA11y?.counts?.smallTargets === 0 &&
      mobileA11y?.counts?.imageAltIssues === 0 &&
      mobileA11y?.counts?.fontIssues === 0 &&
      mobileA11y?.touchGuidance?.minimum === 24 &&
      mobileA11y?.touchGuidance?.recommended === 44 &&
      mobileText.includes('all checks passed') &&
      mobileText.includes('Accessibility: contrast, target sizes, image alt, and fonts passed.'),
    JSON.stringify({
      ok: mobile?.ok,
      pageHeight: mobile?.pageHeight,
      checks: mobile?.checks?.counts,
      a11y: mobile?.accessibility?.counts,
    }).slice(0, 500),
  )
  const mobilePath = attachmentPathFor(profileHome, mobile?.image?.attachmentId)
  const mobileBytes = mobilePath !== undefined && existsSync(mobilePath) ? readFileSync(mobilePath) : undefined
  const mobilePng = mobileBytes === undefined ? undefined : pngInfo(mobileBytes)
  check(
    'the mobile QA run attaches its 390x844 screenshot',
    mobileImage?.type === 'image' &&
      mobileImage.attachment?.attachmentId === mobile?.image?.attachmentId &&
      mobilePng?.width === 390 &&
      mobilePng?.height === 844 &&
      mobileBytes?.length === mobile?.screenshot?.bytes,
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
  const badA11y = bad?.accessibility
  const contrastFailure = badA11y?.contrastFailures?.find((failure) => String(failure.selector).includes('low-contrast'))
  const smallTarget = badA11y?.smallTargets?.find((target) => String(target.selector).includes('tiny-btn'))
  const altIssue = badA11y?.imageAltIssues?.find((issue) => String(issue.selector).includes('missing-alt'))
  const fontIssues = badA11y?.fontIssues ?? []
  check(
    'design_preview_qa reports WCAG contrast and target-size failures',
    badA11y?.counts?.contrastFailures >= 1 &&
      contrastFailure !== undefined &&
      contrastFailure.ratio < contrastFailure.required &&
      contrastFailure.required === 4.5 &&
      contrastFailure.large === false &&
      /^#[0-9a-f]{6}$/i.test(contrastFailure.fg) &&
      /^#[0-9a-f]{6}$/i.test(contrastFailure.bg) &&
      badA11y?.counts?.smallTargets >= 1 &&
      smallTarget !== undefined &&
      smallTarget.rect.width <= 20.5 &&
      smallTarget.rect.height <= 20.5 &&
      smallTarget.threshold === 24 &&
      badA11y?.touchGuidance?.minimum === 24 &&
      badA11y?.touchGuidance?.recommended === 44 &&
      badA11y?.touchGuidance?.underRecommended >= 1,
    JSON.stringify({ contrast: contrastFailure, target: smallTarget, guidance: badA11y?.touchGuidance }).slice(0, 700),
  )
  check(
    'design_preview_qa reports image-alt and font failures',
    badA11y?.counts?.imageAltIssues >= 1 &&
      altIssue !== undefined &&
      altIssue.kind === 'missing-alt' &&
      String(altIssue.src).includes('qa-ok.png') &&
      badA11y?.counts?.fontIssues >= 1 &&
      fontIssues.length >= 1 &&
      fontIssues.some(
        (issue) =>
          String(issue.family ?? '').includes('QA Missing') ||
          String(issue.fontFamily ?? '').includes('QA Missing') ||
          String(issue.selector ?? '').includes('missing-font'),
      ),
    JSON.stringify({ alt: altIssue, fonts: fontIssues }).slice(0, 700),
  )
  check(
    'QA accessibility failure summary lists every section and touch guidance',
    badText.includes('Contrast failures') &&
      badText.includes('Small targets') &&
      badText.includes('Image alt issues') &&
      badText.includes('Font issues') &&
      badText.includes('Touch guidance:') &&
      /FAILED —/.test(badText) &&
      badText.includes('contrast failure') &&
      badText.includes('small target') &&
      badText.includes('image alt issue') &&
      badText.includes('font issue'),
    badText.slice(0, 700),
  )
}

/**
 * Mobile/narrow-pane accessibility checks on the inline Aurora card at
 * 390×844: no horizontal overflow, labelled toolbar/controls, 24px minimum
 * targets, a bottom-sheet comments surface, Escape layering, and the `mobile`
 * screenshot baseline.
 */
async function runMobileA11yChecks(page, card) {
  // The right sidebar overlays the chat at narrow widths; collapse it first so
  // the inline card is reachable at 390x844 (the same state a mobile user sees).
  const collapseRight = page.getByRole('button', { name: /Collapse right sidebar/i }).first()
  if ((await collapseRight.count()) > 0 && (await collapseRight.isVisible().catch(() => false))) {
    await collapseRight.click().catch(() => {})
    await page.waitForTimeout(500)
  } else {
    const toggle = page.locator('[data-sidebar-right-toggle]').first()
    if ((await toggle.count()) > 0) {
      await toggle.click().catch(() => {})
      await page.waitForTimeout(500)
    }
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(800)
  await card.scrollIntoViewIfNeeded()
  await page.waitForTimeout(500)
  // A clean mobile state must not show a preview script-error banner. If
  // resizing the page tripped a transient bridge error, reload the card once
  // and require the finished state to be clean.
  if ((await card.locator('.dp-banner.is-error').count()) > 0) {
    await card.locator('[data-dp-action="reload"]').click().catch(() => {})
    await page.waitForTimeout(1200)
    await card.scrollIntoViewIfNeeded()
  }
  const mobileScriptError =
    (await card.locator('.dp-banner.is-error').count()) === 0
      ? ''
      : normalizeText(await readText(card.locator('.dp-banner.is-error')))
  check(
    'the mobile review card renders Aurora without a preview script error',
    mobileScriptError.length === 0,
    mobileScriptError,
  )
  const layout = await card.evaluate((element) => {
    const root = element.querySelector('.dp-root')
    const rect = element.getBoundingClientRect()
    const rootRect = root instanceof HTMLElement ? root.getBoundingClientRect() : null
    return {
      innerWidth: window.innerWidth,
      card: { left: rect.left, right: rect.right, width: rect.width },
      root:
        root instanceof HTMLElement && rootRect !== null
          ? {
              left: rootRect.left,
              right: rootRect.right,
              width: rootRect.width,
              scrollWidth: root.scrollWidth,
              clientWidth: root.clientWidth,
            }
          : null,
    }
  })
  check(
    'the inline review card fits the 390x844 mobile viewport without horizontal overflow',
    layout.innerWidth === 390 &&
      layout.card.left >= -1 &&
      layout.card.right <= layout.innerWidth + 1 &&
      layout.root !== null &&
      layout.root.left >= -1 &&
      layout.root.right <= layout.innerWidth + 1 &&
      layout.root.scrollWidth <= layout.root.clientWidth + 1,
    JSON.stringify(layout),
  )
  await card.getByRole('button', { name: '标注', exact: true }).click()
  await card.locator('[data-dp-dock]').waitFor({ timeout: 5_000 })
  const dockInfo = await card.locator('[data-dp-dock]').evaluate((element) => ({
    role: element.getAttribute('role'),
    label: element.getAttribute('aria-label') ?? '',
    tools: [...element.querySelectorAll('[data-dp-tool]')].map((node) => ({
      tool: node.getAttribute('data-dp-tool'),
      label: node.getAttribute('aria-label') ?? '',
      pressed: node.getAttribute('aria-pressed'),
    })),
  }))
  const targetSizes = await card.evaluate((element) => {
    const selectors = [
      '[data-dp-mode="review"]',
      '[data-dp-mode="interaction"]',
      '[data-dp-surface-button="comments"]',
      '[data-dp-tool="point"]',
      '[data-dp-tool="box"]',
    ]
    return selectors.map((selector) => {
      const node = element.querySelector(selector)
      if (!(node instanceof HTMLElement)) return { selector, missing: true }
      const rect = node.getBoundingClientRect()
      return {
        selector,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        label: node.getAttribute('aria-label') ?? (node.textContent ?? '').trim(),
      }
    })
  })
  check(
    'the mobile review dock exposes labelled toolbar tools and mode state',
    dockInfo.role === 'toolbar' &&
      dockInfo.label.length > 0 &&
      dockInfo.tools.length === 5 &&
      dockInfo.tools.every((tool) => tool.label.length > 0) &&
      dockInfo.tools.find((tool) => tool.tool === 'point')?.pressed === 'true' &&
      (await card.locator('[data-dp-mode="review"]').getAttribute('aria-pressed')) === 'true',
    JSON.stringify({ dockInfo, targetSizes }).slice(0, 700),
  )
  check(
    'the mobile review controls meet the 24px minimum target size',
    targetSizes.every((target) => target.missing !== true && target.width >= 24 && target.height >= 24),
    JSON.stringify(targetSizes),
  )
  await captureScreenshotBaseline(page, 'mobile', { locator: card })
  await card.locator('[data-dp-surface-button="comments"]').click()
  const sheet = card.locator('.dp-sheet')
  await sheet.waitFor({ timeout: 5_000 })
  const sheetLayout = await card.evaluate((element) => {
    const root = element.querySelector('.dp-root')
    const sheetNode = element.querySelector('.dp-sheet')
    if (!(root instanceof HTMLElement) || !(sheetNode instanceof HTMLElement)) return null
    const rootRect = root.getBoundingClientRect()
    const sheetRect = sheetNode.getBoundingClientRect()
    return {
      root: { left: rootRect.left, right: rootRect.right, top: rootRect.top, bottom: rootRect.bottom },
      sheet: {
        left: sheetRect.left,
        right: sheetRect.right,
        top: sheetRect.top,
        bottom: sheetRect.bottom,
        width: sheetRect.width,
        height: sheetRect.height,
      },
      closeLabel: sheetNode.querySelector('[data-dp-action="close-panel"]')?.getAttribute('aria-label') ?? '',
      surfaceLabel: sheetNode.getAttribute('aria-label') ?? '',
    }
  })
  check(
    'the mobile comments surface fits as a bottom sheet inside the card',
    sheetLayout !== null &&
      sheetLayout.sheet.left >= sheetLayout.root.left - 1 &&
      sheetLayout.sheet.right <= sheetLayout.root.right + 1 &&
      sheetLayout.sheet.top >= sheetLayout.root.top - 1 &&
      sheetLayout.sheet.bottom <= sheetLayout.root.bottom + 1 &&
      sheetLayout.sheet.width <= sheetLayout.root.right - sheetLayout.root.left + 1 &&
      sheetLayout.closeLabel === '关闭' &&
      sheetLayout.surfaceLabel.length > 0,
    JSON.stringify(sheetLayout),
  )
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined))
  await page.keyboard.press('Escape')
  await card.locator('[data-dp-dock]').waitFor({ state: 'hidden', timeout: 5_000 })
  const afterFirstEscape = {
    mode: await card.locator('[data-dp-mode="interaction"]').getAttribute('aria-pressed'),
    panel: await card.locator('.dp-root').getAttribute('data-dp-panel'),
  }
  await page.keyboard.press('Escape')
  await sheet.waitFor({ state: 'hidden', timeout: 5_000 })
  check(
    'Escape layers on mobile: first leaves Review mode, then closes the sheet',
    afterFirstEscape.mode === 'true' &&
      afterFirstEscape.panel === 'comments' &&
      (await card.locator('.dp-root').getAttribute('data-dp-panel')) === 'none',
    JSON.stringify(afterFirstEscape),
  )
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.waitForTimeout(700)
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
    page.on('console', (message) => {
      const text = message.text()
      if (text.includes('[design-preview]')) log(`mirror console: ${text}`)
    })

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
    // Delete the second comment and wait until the deletion is both reflected
    // in the UI and persisted in the host store. A click that lands while the
    // located list is re-rendering, or a debounced push racing a poll, can
    // briefly resurrect the card; retry the delete until host and UI agree.
    let secondDeleted = false
    let deleteError
    for (let attempt = 0; attempt < 3; attempt += 1) {
      if ((await secondComment.count()) > 0) {
        await secondComment.getByRole('button', { name: '删除批注' }).click().catch(() => {})
      }
      try {
        await waitForCondition(
          () => comments.count(),
          (count) => count === 1,
          'only the original note remains',
          4_000,
        )
        await waitForCondition(
          () => reviewDesign(profileHome, tempDesign),
          (entry) => {
            const states = Object.values(entry?.states ?? {})
            const state = states.find((candidate) =>
              candidate?.comments?.some((comment) => comment.note === originalNote),
            )
            if (!state) return null
            return state.comments.some((comment) => comment.note === '标注时只看已退款') ? null : state
          },
          'comment deletion synced to the host',
          6_000,
        )
        secondDeleted = true
        break
      } catch (error) {
        deleteError = error
        await page.waitForTimeout(3_500)
      }
    }
    if (!secondDeleted) throw deleteError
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
    // Record a real v2 host state/version-ledger entry so later Aurora headers
    // (v2 + comment counts) and the screenshot baselines are deterministic.
    await preview.getByRole('button', { name: '标注', exact: true }).click()
    await design.locator('html[style*="crosshair"]').waitFor()
    await design.getByRole('button', { name: '查看今日报告' }).click()
    const v2Draft = preview.locator('.dp-comment.is-draft')
    await v2Draft.waitFor({ timeout: 5_000 })
    await v2Draft.locator('.dp-comment-note').fill('第二版占位批注')
    await v2Draft.locator('.dp-draft-add').click()
    await waitForMatch(
      () => reviewDesign(profileHome, tempDesign),
      (entry) => {
        if (Object.keys(entry?.states ?? {}).length < 2 || (entry?.versions?.length ?? 0) < 2) return null
        const synced = Object.values(entry.states).some((state) =>
          state?.comments?.some((comment) => comment.note === '第二版占位批注'),
        )
        return synced ? entry : null
      },
      'second revision state and version ledger synced to the host',
    )
    // Leave Review mode so the tab's live-reload suspension releases before
    // restoring the original file.
    await preview.getByRole('button', { name: '返回交互', exact: true }).click()
    await design.locator('html[style*="crosshair"]').waitFor({ state: 'hidden' })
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
    await timeout.waitFor({ timeout: 18_000 })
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

    // 7. v0.6 Tweak studio, design depth and accessibility on the Aurora demo
    log('Tweak studio and design depth')
    await runTweakStudioChecks(page, { profileHome, workspace })
    await runDesignDepthChecks(page, { profileHome, workspace })

    // 8. the review loop, mirror reads, host tool round-trips, versions and QA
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

    // 9. keyboard/focus/mobile a11y on the inline card at a 390x844 viewport
    log('mobile accessibility')
    await runMobileA11yChecks(page, card)

    const unexpectedErrors = pageErrors.filter((message) => message !== 'Preview setup failed')
    check('no unexpected page errors', unexpectedErrors.length === 0, unexpectedErrors.join(' | ').slice(0, 300))
    await page.screenshot({ path: join(artifacts, 'e2e-final.png') })
    writeBaselineManifest()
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
