#!/usr/bin/env node
/**
 * Install this plugin into a DSH profile and verify its bundle selection.
 *
 * `dsh plugin add` also selects a newly installed bundle on DSH 0.2.1-rc.3
 * (the manager reconciles `dsh.profile.bundles` after pnpm), so this script is
 * a thin wrapper: it runs the add and then makes sure the bundle is selected,
 * which also covers a manual/older install where only the dependency exists.
 *
 *   node scripts/install.mjs --profile web --spec link:/path/to/repo
 *   node scripts/install.mjs --profile web --spec "git+ssh://git@github.com/me/repo.git#v0.2.0"
 *   node scripts/install.mjs --profile web --select dsh-plugin-design-preview
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const args = process.argv.slice(2)
function option(name, fallback) {
  const index = args.indexOf(`--${name}`)
  return index >= 0 ? args[index + 1] : fallback
}
const profile = option('profile', 'web')
const spec = option('spec')
const select = option('select')
const nameOption = option('name')
const dshBin = process.env.DSH_BIN ?? 'dsh'
const dshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const profileDir = join(dshHome, 'profiles', profile)
const manifestPath = join(profileDir, 'package.json')

if (!spec && !select) {
  process.stderr.write('usage: node scripts/install.mjs --profile web --spec <pnpm spec> [--name <package>]\n')
  process.stderr.write('       node scripts/install.mjs --profile web --select <package>\n')
  process.exit(2)
}

if (!existsSync(manifestPath)) {
  process.stderr.write(`install: no profile at ${profileDir}\n`)
  process.stderr.write('install: launch it once first, e.g. `dsh --profile web --help`\n')
  process.exit(1)
}

function readManifest() {
  return JSON.parse(readFileSync(manifestPath, 'utf8'))
}

let name = nameOption ?? select

if (spec && !name) {
  const before = new Set(Object.keys(readManifest().dependencies ?? {}))
  process.stdout.write(`install: adding ${spec}\n`)
  const result = spawnSync(dshBin, ['plugin', '--profile', profile, 'add', spec], { stdio: 'inherit', env: process.env })
  if (result.error?.code === 'ENOENT') {
    process.stderr.write(`install: ${dshBin} is not on PATH\n`)
    process.exit(1)
  }
  if (result.status !== 0) process.exit(result.status ?? 1)
  const after = Object.keys(readManifest().dependencies ?? {})
  const added = after.filter((dependency) => !before.has(dependency))
  if (added.length === 1) name = added[0]
  else if (added.length === 0) {
    process.stderr.write('install: the dependency list did not change; pass --name if the package was already present\n')
    process.exit(1)
  } else {
    process.stderr.write(`install: several dependencies were added (${added.join(', ')}); pass --name\n`)
    process.exit(1)
  }
}

if (!name) {
  process.stderr.write('install: could not determine the package name; pass --name\n')
  process.exit(1)
}

const manifest = readManifest()
manifest.dsh ??= {}
manifest.dsh.profile ??= {}
manifest.dsh.profile.bundles ??= []
if (!Array.isArray(manifest.dsh.profile.bundles)) {
  process.stderr.write('install: dsh.profile.bundles is not an array\n')
  process.exit(1)
}

if (!manifest.dsh.profile.bundles.includes(name)) {
  manifest.dsh.profile.bundles.push(name)
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  process.stdout.write(`install: selected bundle ${name}\n`)
} else {
  process.stdout.write(`install: bundle ${name} is already selected\n`)
}

process.stdout.write('\ninstall: done. Restart the app (or let HMR recompose), then open a *.design.html file.\n')
process.stdout.write(`install: profile manifest: ${manifestPath}\n`)
