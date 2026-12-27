import { readdir, readFile } from 'node:fs/promises'
export async function migrate(c) {
  const folder = new URL('./migrations/', import.meta.url)
  await c.query('SELECT pg_advisory_xact_lock(80215)')
  await c.query('CREATE TABLE IF NOT EXISTS migrations(version text PRIMARY KEY)')
  for (const name of (await readdir(folder)).filter((n) => n.endsWith('.sql')).sort()) {
    if ((await c.query('SELECT 1 FROM migrations WHERE version=$1', [name])).rowCount) continue
    await c.query(await readFile(new URL(name, folder), 'utf8'))
    await c.query('INSERT INTO migrations VALUES ($1)', [name])
  }
}
