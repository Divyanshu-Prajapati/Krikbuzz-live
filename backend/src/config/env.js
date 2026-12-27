import { z } from 'zod'
import { aiEnv } from './ai.js'
export { aiReady } from './ai.js'
const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(0).default(4000),
  HOST: z.string().default('0.0.0.0'),
  CLIENT_ORIGIN: z.url(),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//),
  JWT_SECRET: z.string().min(32),
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+[smhd]$/)
    .default('1h'),
  REFRESH_TTL_DAYS: z.coerce.number().positive().default(7),
  SIMULATOR_ENABLED: z.enum(['true', 'false']).default('true'),
  BALL_INTERVAL_MS: z.coerce.number().int().min(100).max(2800).default(2000),
  REDIS_URL: z.string().optional(),
  ADMIN_EMAIL: z.string().optional(),
  ADMIN_PASSWORD: z.string().optional(),
  VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().optional(),
})
const checked = schema.safeParse(process.env)
if (!checked.success)
  throw Error(
    'Run npm run setup and check backend/.env — missing or invalid ' +
      checked.error.issues.map((i) => i.path.join('.')).join(', ')
  )
export const env = { ...checked.data, ...aiEnv }
export const pushReady = Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT)
export function allowed(origin) {
  return (
    !origin ||
    origin === env.CLIENT_ORIGIN ||
    (env.NODE_ENV !== 'production' &&
      ['http://localhost:', 'http://127.0.0.1:'].some((base) => origin === base + env.PORT))
  )
}
