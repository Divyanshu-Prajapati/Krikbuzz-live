import argon from 'argon2'
import jwt from 'jsonwebtoken'
import { randomBytes, createHash } from 'node:crypto'
import { env } from '../../config/env.js'
import { one, tx } from '../../db/pool.js'
import { fail } from '../../utils/errors.js'
import * as repo from './auth.repository.js'
import { credentials, registration } from './auth.schema.js'
// Match one verification cost even when no account exists.
const dummyHash = argon.hash(randomBytes(32), { type: argon.argon2id })
const claims = { issuer: 'krikbuzz', audience: 'fans' }
const digest = (key) =>
  createHash('sha256')
    .update(key || '')
    .digest('hex')
const hash = (password) => argon.hash(password, { type: argon.argon2id })
export async function provision(email, password) {
  const data = credentials.safeParse({ email, password })
  if (!data.success) fail(400, 'Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters)')
  const user = await repo.findEmail(data.data.email)
  if (user?.role === 'admin') return
  if (user) fail(409, 'Email belongs to a fan. Choose a separate admin address.')
  await repo.insert({ ...data.data, name: 'Match Admin' }, await hash(password), 'admin')
}
export async function authenticate(token) {
  let payload
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { ...claims, algorithms: ['HS256'] })
  } catch {
    fail(401, 'Please sign in again.', 'UNAUTHORIZED')
  }
  const user = await repo.findUser(payload.sub)
  return user || fail(401, 'Unknown account')
}
export async function signup(body) {
  const user = registration.parse(body)
  return repo.insert(user, await hash(user.password))
}
export async function login(body) {
  const { email, password } = credentials.parse(body)
  const user = await repo.findEmail(email)
  if (!(await argon.verify(user?.hash ?? (await dummyHash), password)) || !user)
    fail(401, 'Incorrect email or password.', 'LOGIN_FAILED')
  return { id: user.id, name: user.name, email: user.email, role: user.role }
}
export const maxAge = env.REFRESH_TTL_DAYS * 86400000
// A consumed refresh credential and its successor must commit together.
export async function issue(user, previous) {
  const key = randomBytes(48).toString('base64url')
  return tx(async (c) => {
    if (!user) {
      const old = await repo.revoke(c, digest(previous))
      if (!old) fail(401, 'Session expired.', 'EXPIRED')
      user = await one(c, 'SELECT id,name,email,role FROM users WHERE id=$1', [old.user_id])
    }
    const token = jwt.sign({}, env.JWT_SECRET, {
      ...claims,
      subject: user.id,
      algorithm: 'HS256',
      expiresIn: env.JWT_EXPIRES_IN,
    })
    await repo.save(c, digest(key), user.id, new Date(Date.now() + maxAge))
    return { key, user, token }
  })
}
export const logout = (key) => tx((c) => repo.revoke(c, digest(key)))
