#!/usr/bin/env node
/**
 * Build the Host entry, the frame bridge, and the browser bundle.
 *
 * The browser bundle is emitted as a CommonJS program wrapped in the
 * `window.__ModuleLoader__.load({ id, factory })` envelope the Web client
 * expects. Nothing here needs a bundler plugin from DSH itself.
 */
import { build } from 'esbuild'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { watch } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const buildDir = join(root, '.build')
const libDir = join(root, 'lib')
const watchMode = process.argv.includes('--watch')

const packageJson = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
const PACKAGE_NAME = packageJson.name

/** Resolve `virtual:bridge` to the freshly built bridge source. */
const bridgePlugin = {
  name: 'virtual-bridge',
  setup(buildApi) {
    buildApi.onResolve({ filter: /^virtual:bridge$/ }, () => ({ path: 'bridge', namespace: 'virtual-bridge' }))
    buildApi.onLoad({ filter: /.*/, namespace: 'virtual-bridge' }, async () => {
      const code = await readFile(join(buildDir, 'bridge.js'), 'utf8')
      return {
        contents: `export const BRIDGE_CODE = ${JSON.stringify(code)};\n`,
        loader: 'js',
      }
    })
  },
}

async function buildHost() {
  await build({
    entryPoints: [join(root, 'src/host/index.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node22',
    outfile: join(libDir, 'index.js'),
    packages: 'external',
    loader: { '.md': 'text' },
    logLevel: 'warning',
    banner: { js: '// dsh-plugin-design-preview: Host half. Built from src/host; do not edit.' },
  })
}

async function buildBridge() {
  await build({
    entryPoints: [join(root, 'src/client/bridge/index.ts')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'chrome120',
    outfile: join(buildDir, 'bridge.js'),
    logLevel: 'warning',
  })
}

async function buildClient() {
  await build({
    entryPoints: [join(root, 'src/client/index.tsx')],
    bundle: true,
    format: 'cjs',
    platform: 'browser',
    target: 'chrome120',
    jsx: 'automatic',
    external: ['react', 'react/jsx-runtime', 'react-dom', '@deepseek-ai/dsh-client-ui-primitives'],
    plugins: [bridgePlugin],
    outfile: join(buildDir, 'client.cjs'),
    logLevel: 'warning',
  })
  const program = await readFile(join(buildDir, 'client.cjs'), 'utf8')
  const indented = program
    .split('\n')
    .map((line) => (line.length === 0 ? '' : `\t\t${line}`))
    .join('\n')
  const wrapped =
    `// dsh-plugin-design-preview: browser half. Built from src/client; do not edit.\n` +
    `window.__ModuleLoader__.load({\n` +
    `\tid: ${JSON.stringify(PACKAGE_NAME)},\n` +
    `\tfactory: (require) => {\n` +
    `\t\tvar module = { exports: {} };\n` +
    `\t\tvar exports = module.exports;\n` +
    `${indented}\n` +
    `\t\treturn module.exports;\n` +
    `\t}\n` +
    `});\n`
  await writeFile(join(libDir, 'client.js'), wrapped)
}

async function run() {
  await mkdir(buildDir, { recursive: true })
  await mkdir(libDir, { recursive: true })
  const started = Date.now()
  await buildHost()
  await buildBridge()
  await buildClient()
  process.stdout.write(`built lib/index.js + lib/client.js in ${Date.now() - started}ms\n`)
}

await run()

if (watchMode) {
  let timer
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      run().catch((error) => process.stderr.write(`${String(error)}\n`))
    }, 80)
  }
  watch(join(root, 'src'), { recursive: true }, schedule)
  watch(join(root, 'skill'), { recursive: true }, schedule)
  process.stdout.write('watching src/ and skill/\n')
}
