import { DatabaseSync, type SQLInputValue } from 'node:sqlite'
import { mkdirSync, chmodSync, existsSync, lstatSync } from 'node:fs'
import { resolve, join } from 'node:path'
import schema from './schema.sql'
import type { Member } from './data'

export const dir = resolve(process.env.DATA_DIR || './var')
if (dir === resolve('.') || dir === resolve('public') || dir.startsWith(resolve('public') + '/')) {
  throw Error('DATA_DIR 需要独立的非公开数据目录。')
}
export const uploads = join(dir, 'uploads')
for (const d of [dir, uploads]) {
  if (!existsSync(d)) mkdirSync(d, { recursive: true, mode: 0o700 })
  if (!lstatSync(d).isDirectory()) throw Error('数据目录应为本地目录')
  if (process.getuid?.() === lstatSync(d).uid) chmodSync(d, 0o700)
}
export const sql = new DatabaseSync(join(dir, 'xieyu.sqlite'))
sql.exec(
  'PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;',
)
sql.exec(schema)
export function tx<T>(fn: () => T): T {
  sql.exec('BEGIN IMMEDIATE')
  try {
    const value = fn()
    sql.exec('COMMIT')
    return value
  } catch (e) {
    sql.exec('ROLLBACK')
    throw e
  }
}
export function profile(id: string) {
  const row = sql.prepare("SELECT data FROM entries WHERE id=? AND kind='member'").get(id)
  return row ? (JSON.parse(String(row.data)) as Member) : undefined
}
export type Operation = {
  query: string
  params: SQLInputValue[]
  bind: (...values: SQLInputValue[]) => Operation
}
export const db = {
  prepare(query: string): Operation {
    return {
      query,
      params: [],
      bind(...values: SQLInputValue[]) {
        this.params = values
        return this
      },
    }
  },
  batch(items: Operation[]) {
    return tx(() =>
      items.map(({ query, params }) => {
        const stmt = sql.prepare(query)
        if (/^SELECT/i.test(query)) return { results: stmt.all(...params) as unknown[] }
        stmt.run(...params)
        return { results: [] as unknown[] }
      }),
    )
  },
}
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export function check(value: unknown, msg = '记录不存在或已被移除', status = 400): asserts value {
  if (!value) throw new Problem(msg, status)
}
