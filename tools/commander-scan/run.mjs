#!/usr/bin/env node
// Entry point for the Commander Scan evaluation tool. See README.md.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { delimiter, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const at = (...parts) => join(root, ...parts)
const classes = at('build', 'classes')
const env = { ...process.env, TESSDATA_PREFIX: at('tessdata') }

// tessdata_fast 4.1.0, Apache License 2.0
const TESSDATA = 'https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/4.1.0/'
const LANGUAGES = {
  eng: '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2',
  deu: '19d219bbb6672c869d20a9636c6816a81eb9a71796cb93ebe0cb1530e2cdb22d'
}
const PHONE_PORT = 8767
const REFERENCE_IMAGE = 'commander-scan-reference'

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', env, ...options })
  if (result.error) throw new Error(`Cannot start ${command}: ${result.error.message}`)
  if (result.status !== 0) throw new Error(`${command} ${args[0]} failed.`)
}
const sha256 = data => createHash('sha256').update(data).digest('hex')

async function setup() {
  mkdirSync(at('tessdata'), { recursive: true })
  for (const [language, expected] of Object.entries(LANGUAGES)) {
    const target = at('tessdata', language + '.traineddata')
    if (existsSync(target) && sha256(readFileSync(target)) === expected) { console.log(`${language}: present`); continue }
    const response = await fetch(TESSDATA + language + '.traineddata')
    if (!response.ok) throw new Error(`Download of ${language} failed with status ${response.status}.`)
    const data = Buffer.from(await response.arrayBuffer())
    if (sha256(data) !== expected) throw new Error(`Checksum of ${language} does not match. The file was discarded.`)
    writeFileSync(target + '.part', data)
    renameSync(target + '.part', target)
    console.log(`${language}: downloaded and verified`)
  }
}
function javaFiles(folder) {
  return readdirSync(folder, { recursive: true }).filter(f => f.endsWith('.java')).map(f => join(folder, f))
}
function build() {
  rmSync(classes, { recursive: true, force: true })
  mkdirSync(classes, { recursive: true })
  run('javac', ['-encoding', 'UTF-8', '-Xlint:all', '-Werror', '-d', classes, ...['src', 'test', 'bench'].flatMap(f => javaFiles(at(f)))])
}
const java = (main, ...args) => ['-Djava.awt.headless=true', '-cp', [classes, root].join(delimiter), ...args, main]

function requireLanguages() {
  for (const language of Object.keys(LANGUAGES)) {
    if (!existsSync(at('tessdata', language + '.traineddata'))) throw new Error('Language data is missing. Run "node run.mjs setup" first.')
  }
}
function test() {
  build()
  run('java', java('ScanTest'))
  run(process.execPath, [at('test', 'cardRows.cjs')])
  run(process.execPath, ['--test', at('test', 'score.test.cjs')])
}
function ocrTest() {
  requireLanguages()
  build()
  run('java', java('SharedOcrTest'))
}
function serve() {
  requireLanguages()
  build()
  run('java', java('LocalScanner'))
}
async function browserTest() {
  requireLanguages()
  build()
  const port = '8768'
  const server = spawn('java', java('LocalScanner', '-Dcommander.port=' + port), { env, stdio: ['ignore', 'pipe', 'inherit'] })
  try {
    await new Promise((resolve, reject) => {
      server.stdout.on('data', data => String(data).includes('Commander Scan') && resolve())
      server.on('error', reject)
      server.on('exit', () => reject(new Error('The local harness did not start.')))
    })
    for (const file of ['browser.cjs', 'evaluate.cjs']) {
      const code = await new Promise((resolve, reject) => spawn(process.execPath, [at('test', file)],
        { stdio: 'inherit', env: { ...env, BASE_URL: 'http://127.0.0.1:' + port } }).on('exit', resolve).on('error', reject))
      if (code !== 0) throw new Error(file + ' failed.')
    }
  } finally { server.kill() }
}
// Serves five static files to the home network. Photos stay on the phone, every other request is refused.
function phone() {
  const files = { '/': ['web-phone/index.html', 'text/html'], '/timing.js': ['web-phone/timing.js', 'text/javascript'],
    '/cards.js': ['web/cards.js', 'text/javascript'], '/pipeline.js': ['web/pipeline.js', 'text/javascript'], '/scan.css': ['web/scan.css', 'text/css'] }
  createServer((request, response) => {
    const file = request.method === 'GET' && Object.hasOwn(files, request.url) ? files[request.url] : null
    if (!file) { response.writeHead(404).end(); return }
    response.writeHead(200, { 'Content-Type': file[1] + '; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; connect-src 'none'; form-action 'none'; base-uri 'none'" })
    response.end(readFileSync(at(file[0])))
  }).listen(PHONE_PORT, () => {
    const addresses = Object.values(networkInterfaces()).flat().filter(a => a.family === 'IPv4' && !a.internal).map(a => a.address)
    console.log('Open one of these addresses on a phone in the same network. Stop with Ctrl+C.')
    for (const address of addresses) console.log(`  http://${address}:${PHONE_PORT}/`)
  })
}
// Measures OCR in a container limited to the reference target of issue 583.
function bench() {
  requireLanguages()
  build()
  run('docker', ['build', '--quiet', '-t', REFERENCE_IMAGE, at('bench')])
  run('docker', ['run', '--rm', '--network', 'none', '--cpus', '2', '--memory', '2g', '--memory-swap', '2g',
    '-v', `${classes}:/classes:ro`, '-v', `${at('tessdata')}:/tessdata:ro`, REFERENCE_IMAGE])
}

const commands = { setup, test, 'ocr-test': ocrTest, 'browser-test': browserTest, serve, phone, bench }
const command = commands[process.argv[2]]
if (!command) {
  console.error('Usage: node run.mjs ' + Object.keys(commands).join(' | '))
  process.exitCode = 1
} else {
  try { await command() } catch (error) { console.error(error.message); process.exitCode = 1 }
}
