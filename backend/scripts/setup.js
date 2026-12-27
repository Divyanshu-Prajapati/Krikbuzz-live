import fs from 'node:fs'
import { randomBytes } from 'node:crypto'
import dotenv from 'dotenv'
for (const dir of ['backend', 'frontend']) {
  const path = dir + '/.env'
  let src = fs.existsSync(path) ? fs.readFileSync(path, 'utf8') : ''
  const template = fs.readFileSync(path + '.example', 'utf8')
  if (!src) src = template
  const current = dotenv.parse(src)
  for (const [k, v] of Object.entries(dotenv.parse(template)))
    if (!(k in current)) src += '\n' + k + '=' + v
  if (dir === 'backend' && !current.JWT_SECRET)
    src = src.replace(/^\s*JWT_SECRET\s*=.*$/m, 'JWT_SECRET=' + randomBytes(48).toString('hex'))
  fs.writeFileSync(path, src.trimEnd() + '\n', { mode: 0o600 })
  // chmod also protects an existing blank file extracted from the release ZIP.
  fs.chmodSync(path, 0o600)
  const missing = Object.keys(dotenv.parse(src)).filter((k) => !dotenv.parse(src)[k])
  if (missing.length) console.log(dir, 'unset (some optional)', missing.join(', '))
}
