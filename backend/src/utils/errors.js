export function fail(status, message, code = 'INVALID_REQUEST') {
  throw Object.assign(new Error(message), { status, code })
}
export function cursor(v = '0') {
  if (!/^\d+$/.test(v) || typeof v !== 'string' || !Number.isSafeInteger(+v))
    fail(400, 'Invalid sequence')
  return +v
}
export function errors(e, req, res, _next) {
  if (res.headersSent) return res.destroy()
  if (e.name === 'ZodError')
    return res.status(400).json({ code: 'INVALID_INPUT', message: e.issues[0].message })
  if (e.type === 'entity.parse.failed' || e.type === 'entity.too.large')
    return res.status(400).json({ code: 'INVALID_BODY', message: 'Check JSON or body size.' })
  if (e.code === '23505')
    return res.status(409).json({ code: 'DUPLICATE', message: 'Already registered or submitted.' })
  if (e.status === 429)
    return res
      .set('Retry-After', e.message)
      .status(429)
      .json({ code: e.code, message: 'Slow down. Try again shortly.', retryAfter: +e.message })
  // A shared provider cooldown is different from the five-per-user submission limit.
  if (e.status === 503 && e.code === 'MODERATION_OFFLINE' && e.retryAfter)
    return res
      .set('Retry-After', String(e.retryAfter))
      .status(503)
      .json({ code: e.code, message: e.message, retryAfter: e.retryAfter })
  if (e.status && typeof e.code === 'string' && e.code !== 'ENOENT')
    return res.status(e.status).json({ code: e.code, message: e.message })
  console.error('Request failed', e.code ?? e.name)
  res.status(503).json({ code: 'UNAVAILABLE', message: 'Service unavailable. Retry shortly.' })
}
