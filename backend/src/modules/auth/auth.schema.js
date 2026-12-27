import { z } from 'zod'
export const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(256),
})
export const registration = credentials.extend({ name: z.string().trim().min(1).max(40) })
