import { readdirSync, existsSync } from 'node:fs'
import { dirname, basename } from 'node:path'
for (const root of ['frontend/src/components', 'frontend/src/pages']) {
  for (const f of readdirSync(root, { recursive: true })) {
    if (!f.endsWith('.jsx') || f.endsWith('.test.jsx')) continue
    const name = basename(dirname(f))
    if (
      !/^[a-z][a-zA-Z0-9]*$/.test(name) ||
      basename(f) !== name + '.jsx' ||
      !existsSync(root + '/' + dirname(f) + '/' + name + '.module.css')
    )
      throw Error('Check component files for ' + f)
  }
}
