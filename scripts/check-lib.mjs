#!/usr/bin/env node
/**
 * Guard the committed build output.
 *
 * Installation from git never runs a build, so `lib/` is the artifact users
 * load. Verify the wrapper identity, the module requests, and the manifest
 * invariants that make a git install safe.
 */
import { readFile } from 'node:fs/promises'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const problems = []

const ALLOWED_REQUESTS = new Set(['react', 'react/jsx-runtime', 'react-dom', '@deepseek-ai/dsh-client-ui-primitives'])

if (packageJson.scripts?.prepare) problems.push('package.json must not declare a prepare script (pnpm blocks it for git installs)')
if (packageJson.scripts?.postinstall) problems.push('package.json must not declare a postinstall script')
if (!packageJson.dsh?.bundle?.patch) problems.push('package.json is missing dsh.bundle.patch')
if (packageJson.dsh?.client?.platform !== 'web') problems.push('package.json is missing dsh.client.platform = "web"')
if (!packageJson.engines?.dsh) problems.push('package.json is missing engines.dsh')
if (packageJson.exports?.['./client'] === undefined) problems.push('package.json is missing exports["./client"]')

let client = ''
try {
  client = await readFile(join(root, 'lib/client.js'), 'utf8')
} catch {
  problems.push('lib/client.js is missing; run npm run build')
}

if (client.length > 0) {
  if (!client.startsWith('// dsh-plugin-design-preview: browser half.')) problems.push('lib/client.js has no generated banner')
  if (!client.includes(`id: ${JSON.stringify(packageJson.name)}`)) problems.push('lib/client.js registers the wrong module id')
  const requests = [...client.matchAll(/require\("([^"]+)"\)/g)].map((match) => match[1])
  for (const request of new Set(requests)) {
    if (!ALLOWED_REQUESTS.has(request)) problems.push(`lib/client.js requires "${request}" outside the allowlist`)
  }
  if (!client.trimEnd().endsWith('});')) problems.push('lib/client.js wrapper is not closed')
}

try {
  const host = await readFile(join(root, 'lib/index.js'), 'utf8')
  if (!/\bapply\b/.test(host)) problems.push('lib/index.js exports no apply function')
  if (!host.includes('dsh-design-mockup')) problems.push('lib/index.js does not embed the skill')
} catch {
  problems.push('lib/index.js is missing; run npm run build')
}

if (problems.length > 0) {
  for (const problem of problems) process.stderr.write(`check-lib: ${problem}\n`)
  process.exit(1)
}
process.stdout.write('check-lib: ok\n')
