// Local, opt-in configuration. Never overwrite a user's existing .env or print keys.
import { createHash, randomBytes } from 'node:crypto'
import { open, stat, mkdir, readFile } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { setTimeout as sleep } from 'node:timers/promises'
import { once } from 'node:events'
import { createServer } from 'node:net'
const dir = process.env.KB_LOCAL_DIR || join(homedir(), '.config', 'krikbuzz')
const path =
  process.env.KB_MODEL_PATH || join(homedir(), 'Downloads', 'qwen2.5-1.5b-instruct-q4_k_m.gguf')
const expected = '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e'
const services = [
  { name: 'chat', prefix: 'LLM', port: 17557, alias: 'chat-local', contexts: 1 },
  { name: 'match', prefix: 'MATCH_LLM', port: 17553, alias: 'krikbuzz-local', contexts: 2 },
]
const children = new Set()
function stop() {
  for (const child of children) if (child.exitCode === null) child.kill('SIGTERM')
}
async function launch() {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  if (hash.digest('hex') !== expected)
    throw Error('Unexpected model checksum. Use the pinned file in MAC.md.')
  await mkdir(dir, { recursive: true, mode: 0o700 })
  for (const { port } of services) {
    const check = createServer().listen(port, '127.0.0.1')
    await once(check, 'listening')
    await new Promise((resolve) => check.close(resolve))
  }
  for (const { name, port, alias, contexts } of services) {
    const keyFile = join(dir, name + '.key')
    try {
      const key = await open(keyFile, 'wx', 0o600)
      try {
        await key.writeFile(randomBytes(32).toString('hex') + '\n')
      } finally {
        await key.close()
      }
    } catch (e) {
      if (e.code !== 'EEXIST') throw e
    }
    if ((await stat(keyFile)).mode & 0o077 || !(await readFile(keyFile, 'utf8')).trim())
      throw Error('Use a nonempty private key file with permissions 600 for ' + name)
    const args = [
      '--model',
      path,
      '--host',
      '127.0.0.1',
      '--port',
      String(port),
      '--alias',
      alias,
      '--api-key-file',
      keyFile,
      '--no-webui',
      '-c',
      String(contexts * 4096),
      '-np',
      String(contexts),
    ]
    if (process.platform === 'linux') args.push('-t', String(contexts), '-tb', String(contexts))
    const child = spawn('llama-server', args, { stdio: 'ignore' })
    children.add(child)
    child.on('exit', () => {
      children.delete(child)
      if (!child.killed) {
        console.error(
          'Local inference stopped unexpectedly. Check memory, ports and llama.cpp version.'
        )
        process.exitCode = 1
        stop()
      }
    })
    await once(child, 'spawn')
    let ready = false
    for (let i = 0; i < 180 && child.exitCode === null && !child.killed; i++) {
      const res = await fetch('http://127.0.0.1:' + port + '/health', {
        signal: AbortSignal.timeout(900),
      }).catch(() => null)
      if (res?.ok) {
        ready = true
        break
      }
      await sleep(600)
    }
    if (!ready) throw Error('Model failed to become ready.')
    console.log(name + ' ready on loopback port ' + port)
  }
  console.log(
    'Keep this terminal open. In a second terminal run npm run local -- test:ai, then npm run local -- dev.'
  )
}
async function run() {
  const [script, ...args] = process.argv.slice(2)
  if (!script) return launch()
  if (
    !['dev', 'start', 'doctor:ai', 'test:ai', 'test:ai:mixed', 'test:chat:provider'].includes(
      script
    )
  )
    throw Error('Choose dev, start, doctor:ai, test:ai, test:ai:mixed or test:chat:provider.')
  const env = {
    ...process.env,
    LLM_CHAT_ONLY: 'false',
    MATCH_LLM_COMPACT: 'true',
    LLM_CONCURRENCY: '2',
    LLM_CHAT_SLOTS: '1',
    LLM_TIMEOUT_MS: '12000',
    CHAT_BACKUP_ENABLED: 'false',
    CHAT_BACKUP_BASE_URL: '',
    CHAT_BACKUP_MODEL: '',
    CHAT_BACKUP_API_KEY: '',
    CHAT_BACKUP_GROUP: '',
  }
  for (const { name, port, alias, prefix } of services) {
    env[prefix + '_BASE_URL'] = 'http://127.0.0.1:' + port + '/v1'
    env[prefix + '_MODEL'] = alias
    env[prefix + '_GROUP'] = ''
    env[prefix + '_API_KEY'] = (await readFile(join(dir, name + '.key'), 'utf8')).trim()
  }
  const child = spawn('npm', ['run', script, '--', ...args], { env, stdio: 'inherit' })
  children.add(child)
  const [code] = await once(child, 'exit')
  process.exitCode = code ?? 1
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, stop)
try {
  await run()
} catch (err) {
  stop()
  console.error(
    err.code === 'ENOENT'
      ? 'Missing model, llama-server or private local keys. Follow MAC.md and start npm run ai:local first.'
      : err.code === 'EADDRINUSE'
        ? 'A local AI port is occupied. Check the existing servers.'
        : err.message
  )
  process.exitCode = 1
}
