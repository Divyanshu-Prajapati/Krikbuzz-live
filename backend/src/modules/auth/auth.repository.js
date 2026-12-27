import { one, pool } from '../../db/pool.js'
export const findEmail = (email) => one(pool, 'SELECT * FROM users WHERE email=$1', [email])
export const findUser = (id) => one(pool, 'SELECT id,name,email,role FROM users WHERE id=$1', [id])
export const insert = ({ email, name }, hash, role = 'fan') =>
  one(
    pool,
    'INSERT INTO users(email,name,hash,role) VALUES($1,$2,$3,$4) RETURNING id,name,email,role',
    [email, name, hash, role]
  )
export const revoke = (c, key) =>
  one(c, 'DELETE FROM sessions WHERE digest=$1 AND expires_at>now() RETURNING user_id', [key])
export const save = (c, key, user, until) =>
  c.query('INSERT INTO sessions VALUES ($1,$2,$3)', [key, user, until])
