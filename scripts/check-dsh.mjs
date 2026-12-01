#!/usr/bin/env node
/**
 * Type-check this plugin against another DSH version's published packages.
 *
 * A DSH upgrade is safe to consider when the public types this plugin consumes
 * still line up. The check runs in an isolated copy so the working tree and its
 * lockfile are never touched:
 *
 *   node scripts/check-dsh.mjs --version 0.2.2
 */
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const versionIndex = args.indexOf('--version')
const version = versionIndex >= 0 ? args[versionIndex + 1] : undefined

if (!version || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  process.stderr.write('usage: node scripts/check-dsh.mjs --version <exact-dsh-version>\n')
  process.exit(2)
}

const dir = join(root, '.compat', version)
rmSync(dir, { recursive: true, force: true })

for (const entry of ['src', 'tests', 'skill']) {
  cpSync(join(root, entry), join(dir, entry), { recursive: true })
}
for (const file of ['package.json', 'tsconfig.json', 'vitest.config.ts']) {
  cpSync(join(root, file), join(dir, file))
}

const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
for (const name of Object.keys(manifest.devDependencies ?? {})) {
  if (name.startsWith('@deepseek-ai/') && name !== '@deepseek-ai/cordis') manifest.devDependencies[name] = version
}
manifest.name = `${manifest.name}-dsh-compat`
manifest.private = true
delete manifest.dsh
delete manifest.engines?.dsh
writeFileSync(join(dir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`)

const cache = join(process.env.DSH_PLUGIN_NPM_CACHE ?? join(root, '.npm-cache'))
const logs = join(process.env.DSH_PLUGIN_NPM_LOGS ?? join(root, '.npm-logs'))

function run(command, commandArgs, label) {
  process.stdout.write(`check-dsh: ${label}\n`)
  const result = spawnSync(command, commandArgs, { cwd: dir, stdio: 'inherit', env: process.env })
  if (result.status !== 0) {
    process.stderr.write(`check-dsh: ${label} failed for DSH ${version}\n`)
    process.exit(result.status ?? 1)
  }
}

run('npm', ['install', '--no-audit', '--no-fund', `--cache=${cache}`, `--logs-dir=${logs}`], `installing DSH ${version} type packages`)
run('npx', ['tsc', '--noEmit'], 'type check')
run('npx', ['vitest', 'run'], 'unit tests')
process.stdout.write(`check-dsh: DSH ${version} is compatible\n`)

if (!existsSync(dir)) process.exit(1)
