import { z } from 'zod'

// Names, roles and IDs are taken only from the authenticated account.
export const messageBody = z.object({
  text: z
    .string()
    .normalize('NFKC')
    .trim()
    .min(1, 'Type a message first.')
    .max(400, 'Use up to 400 characters.')
    .refine(
      (value) => /[^\p{Cf}\s]/u.test(value) && !value.includes('\0'),
      'Enter a visible message.'
    ),
  clientId: z.string().uuid().optional(),
})
// Keep PostgreSQL int8 IDs as decimal strings, even above Number.MAX_SAFE_INTEGER.
const cursor = z
  .string()
  .regex(/^(0|[1-9]\d{0,18})$/, 'Invalid chat cursor.')
  // Compare equal-width decimal strings so a malformed cursor cannot throw during validation.
  .refine((id) => id.length < 19 || id <= '9223372036854775807', 'Invalid chat cursor.')
export const pageQuery = z
  .object({ before: cursor.optional(), after: cursor.optional() })
  .refine((q) => !(q.before && q.after), 'Choose one chat cursor.')
