import dotenv from 'dotenv'
import { fileURLToPath } from 'node:url'
import { z } from 'zod'
dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true })

// CLI probes share server validation, without importing the DB or JWT configuration.
const optional = z.string().trim().default('')
const group = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{0,48}$/)
  .default('')
const flag = z.enum(['false', 'true']).default('false')
const settings = {}
for (const prefix of ['LLM', 'MATCH_LLM', 'CHAT_BACKUP']) {
  for (const suffix of ['BASE_URL', 'MODEL', 'API_KEY']) settings[prefix + '_' + suffix] = optional
  settings[prefix + '_GROUP'] = group
}
const config = z.object({
  ...settings,
  LLM_CHAT_ONLY: flag,
  CHAT_BACKUP_ENABLED: flag,
  LLM_TIMEOUT_MS: z.coerce.number().int().min(100).max(60000).default(4500),
  LLM_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(3),
  LLM_CHAT_SLOTS: z.coerce.number().int().min(1).max(32).default(3),
  // Constrained, short JSON choices with a smaller prompt on the local llama.cpp server.
  MATCH_LLM_COMPACT: flag,
})
const checked = config.safeParse(process.env)
if (!checked.success)
  throw Error(
    'Invalid AI settings: ' + checked.error.issues.map((i) => i.path.join('.')).join(', ')
  )
export const aiEnv = checked.data
function ready(prefix) {
  const fields = ['BASE_URL', 'API_KEY', 'MODEL'].map((k) => prefix + '_' + k)
  if (!fields.some((k) => aiEnv[k])) return false
  const missing = fields.filter((k) => !aiEnv[k])
  if (missing.length)
    throw Error(
      'Missing ' +
        missing.join(', ') +
        '. Set the complete provider or leave all three fields blank.'
    )
  const address = aiEnv[fields[0]]
  const url = URL.parse(address)
  // Keep API keys away from URL credentials, query parameters, redirects and cleartext Internet routes.
  if (
    !url ||
    address.includes('\\') ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(
      url.protocol === 'https:' ||
      (url.protocol === 'http:' &&
        /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/.test(
          url.hostname
        ))
    )
  )
    throw Error('Invalid ' + fields[0] + ' — use HTTPS or a private local inference address')
  return true
}
export const aiReady = ready('LLM')
const dedicated = ready('MATCH_LLM')
const backup = ready('CHAT_BACKUP')
if (aiEnv.CHAT_BACKUP_ENABLED === 'true' && (!backup || !aiReady))
  throw Error('Configure LLM_* and CHAT_BACKUP_* before opting in to backup moderation')
export const matchReady = (dedicated || aiReady) && aiEnv.LLM_CHAT_ONLY !== 'true'
