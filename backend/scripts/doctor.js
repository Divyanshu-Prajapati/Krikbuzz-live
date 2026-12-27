import { topology } from '../src/ai/provider.js'
import { aiEnv } from '../src/config/ai.js'
console.log('Configuration only. No messages sent. No account quota checked.')
console.table(topology)
if (topology.chatOnly) console.warn('INCOMPLETE. Set LLM_CHAT_ONLY=false to enable all features.')
if (topology.shared)
  console.warn(
    'Shared capacity. Budget about 30 commentary requests/minute at 2s, plus other tasks. Configure independent MATCH_LLM_* capacity.'
  )
if (!topology.moderation) console.warn('Missing LLM_BASE_URL, LLM_API_KEY and LLM_MODEL.')
if (!topology.match) console.warn('Match AI is disabled or unconfigured.')
if (!topology.moderation || !topology.match) process.exitCode = 2
if (aiEnv.CHAT_BACKUP_ENABLED === 'false' && aiEnv.CHAT_BACKUP_BASE_URL)
  console.warn('Backup credentials present, backup disabled.')
console.log(
  'To verify real access, run npm run test:ai explicitly. This consumes inference capacity.'
)
