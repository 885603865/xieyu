import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { sql, dir, check, tx, profile, Problem } from './db'
import { starter } from './api/space/demo'
import type { Member } from './data'

const day = 86400000
const secret = () => randomBytes(32).toString('base64url')
const sha = (v: string) => createHash('sha256').update(v).digest('hex')
const equals = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(sha(a), 'hex'), Buffer.from(sha(b), 'hex'))
const setupFile = join(dir, 'setup-code.txt'),
  recoveryFile = join(dir, 'admin-recovery.txt')
const mail = z.string().trim().toLowerCase().email().max(200)
const password = z
  .string()
  .min(12)
  .max(128)
  .refine((v) => v.trim().length >= 12)
const token = z.string().trim().min(32).max(120)
const loginMsg = '邮箱或密码不正确，或账号已停用。'
const invalid = '链接已失效或邮箱不匹配，请向管理员索取新链接。'
const SESSION = 'xy_sid'
export const ready = () => !!sql.prepare("SELECT 1 FROM accounts WHERE member='owner'").get()
export function prepareSetup() {
  if (ready()) {
    rmSync(setupFile, { force: true })
    return
  }
  if (sql.prepare('SELECT 1 FROM entries LIMIT 1').get())
    throw Error('数据库已有内容但缺少管理员，请先恢复完整备份。')
  if (!existsSync(setupFile)) writeFileSync(setupFile, secret() + '\n', { mode: 0o600, flag: 'wx' })
  console.log('首次使用请从数据目录下的 setup-code.txt 读取安装码。')
}
function issue(member: Member, ttl: number) {
  const code = secret()
  sql
    .prepare('INSERT OR REPLACE INTO invites(digest,member,login,expires) VALUES(?,?,?,?)')
    .run(sha(code), member.id, member.email, Date.now() + ttl)
  return code
}
export function recover() {
  const owner = profile('owner')
  check(ready() && owner?.admin, '请先安装协屿')
  const code = issue(owner, 30 * 60000)
  rmSync(recoveryFile, { force: true })
  writeFileSync(recoveryFile, '/#invite/' + code + '\n', { mode: 0o600, flag: 'wx' })
  console.log('已在数据目录生成 admin-recovery.txt，链接 30 分钟内有效。使用后会取消旧会话。')
}
let hashing = 0
async function derive(value: string, salt: string) {
  check(hashing < 3, '当前有多人同时登录，请稍后重试。', 429)
  hashing++
  try {
    const result = await new Promise<Buffer>((res, rej) =>
      scrypt(value, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (e, key) =>
        e ? rej(e) : res(key),
      ),
    )
    return result.toString('base64url')
  } finally {
    hashing--
  }
}
async function makeHash(pass: string) {
  const salt = randomBytes(18).toString('base64url')
  return ['scrypt1', salt, await derive(pass, salt)].join('$')
}
async function verify(pass: string, digest?: string) {
  const [, salt, hash] = String(digest || '').split('$')
  const proof = await derive(pass, salt || 'non-member-check')
  return !!hash && equals(proof, hash)
}
const limits = new Map<string, number[]>()
function throttle(key: string, max: number, interval: number) {
  const now = Date.now()
  const list = (limits.get(key) || []).filter((t) => t > now - interval)
  check(list.length < max, '尝试次数过多，请稍后再试。', 429)
  list.push(now)
  limits.set(key, list)
  if (limits.size > 5000) limits.delete(limits.keys().next().value!)
}
function sid(r: Request) {
  const cookie = r.headers.get('cookie') || ''
  return sha(cookie.match(/(?:^|;\s*)xy_sid=([A-Za-z\d_-]{43})(?:;|$)/)?.[1] || '')
}
export function current(req: Request) {
  const row = sql
    .prepare('SELECT member FROM sessions WHERE digest=? AND expires>?')
    .get(sid(req), Date.now())
  const m = row ? profile(String(row.member)) : null
  check(m && m.account && !m.disabled, '会话已过期，请重新登录。', 401)
  return m
}
const cookie = (code: string, age: number, secure: boolean) =>
  SESSION +
  '=' +
  code +
  '; HttpOnly; Path=/; SameSite=Lax; Max-Age=' +
  age +
  (secure ? '; Secure' : '')
function reply(data: object, setCookie?: string) {
  return Response.json(data, { headers: setCookie ? { 'Set-Cookie': setCookie } : {} })
}
function loggedIn(req: Request, id: string, secure: boolean) {
  const code = secret(),
    now = Date.now()
  sql.prepare('DELETE FROM sessions WHERE digest=? OR expires<=?').run(sid(req), now)
  sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(sha(code), id, now + day * 7)
  sql.prepare('DELETE FROM invites WHERE expires<=?').run(now)
  return reply({ ok: true }, cookie(code, 7 * 86400, secure))
}
function updateMember(m: Member) {
  sql.prepare('UPDATE entries SET data=? WHERE id=?').run(JSON.stringify(m), m.id)
  sql
    .prepare(
      'INSERT INTO changes(seq,actor,action,target,title,time,demo) SELECT COALESCE(MAX(seq),0)+1,?,?,?,?,?,0 FROM changes',
    )
    .run(m.id, '加入了团队', m.id, '', Date.now())
}
function init(email: string, name: string, team: string, mode: string, verifier: string) {
  const seed = starter({ userId: randomUUID(), fullName: name, email })
  const space = seed.entries.find((e) => e.kind === 'space')!
  space.name = team
  const owner = seed.entries.find((e) => e.id === 'owner') as Member
  owner.at = Date.now()
  if (mode === 'empty') {
    seed.entries = seed.entries.filter((e) => !e.demo)
    seed.pages = []
    owner.pins = []
    seed.events = [
      {
        seq: 1,
        actor: 'owner',
        title: team,
        action: '创建了空间',
        target: 'space',
        time: Date.now(),
      },
    ]
  }
  for (const item of seed.entries)
    sql
      .prepare('INSERT INTO entries(id,kind,data) VALUES(?,?,?)')
      .run(item.id, item.kind, JSON.stringify(item))
  for (const v of seed.pages)
    sql
      .prepare('INSERT INTO pages(doc,version,time,editor,body) VALUES(?,?,?,?,?)')
      .run(v.doc, v.version, v.time, v.editor, v.body)
  for (const a of seed.events)
    sql
      .prepare('INSERT INTO changes(seq,actor,action,target,title,time,demo) VALUES(?,?,?,?,?,?,?)')
      .run(a.seq, a.actor, a.action, a.target, a.title, a.time, a.demo || 0)
  sql.prepare('INSERT INTO accounts VALUES(?,?,?,?)').run('owner', email, verifier, Date.now())
}
export async function auth(path: string, req: Request, ip: string, secure: boolean) {
  if (path === 'status' && req.method === 'GET') return reply({ ready: ready() })
  check(req.method === 'POST', '请求方法错误', 405)
  const raw = await req.json()
  if (path === 'logout') {
    sql.prepare('DELETE FROM sessions WHERE digest=?').run(sid(req))
    return reply({ ok: true }, cookie('', 0, secure))
  }
  throttle('ip:' + ip, 60, 5 * 60000)
  if (path === 'setup') {
    check(!ready(), '此空间已初始化，请登录。', 409)
    throttle('setup:' + ip, 10, 5 * 60000)
    const d = z
      .object({
        email: mail,
        password,
        code: token,
        name: z.string().trim().min(1).max(32),
        team: z.string().trim().min(1).max(40),
        mode: z.enum(['empty', 'demo']).default('empty'),
      })
      .parse(raw)
    const match = () =>
      existsSync(setupFile) && equals(readFileSync(setupFile, 'utf8').trim(), d.code)
    check(match(), '安装码无效，请核对服务器中的 setup-code.txt。', 403)
    const verifier = await makeHash(d.password)
    const res = tx(() => {
      check(!ready() && match(), '安装码已使用或失效。', 409)
      init(d.email, d.name, d.team, d.mode, verifier)
      return loggedIn(req, 'owner', secure)
    })
    rmSync(setupFile, { force: true })
    return res
  }
  check(ready(), '空间尚未初始化', 409)
  if (path === 'login') {
    const d = z.object({ email: mail, password: z.string().min(1).max(128) }).parse(raw)
    throttle('login:' + sha(d.email), 12, 5 * 60000)
    const row = sql.prepare('SELECT * FROM accounts WHERE login=?').get(d.email)
    const valid = await verify(d.password, row ? String(row.verifier) : undefined)
    const m = row ? profile(String(row.member)) : null
    check(valid && row && m && !m.disabled && m.account && m.email === d.email, loginMsg, 401)
    check(
      sql
        .prepare('SELECT 1 FROM accounts WHERE member=? AND verifier=?')
        .get(m.id, String(row.verifier)),
      loginMsg,
      401,
    )
    return loggedIn(req, m.id, secure)
  }
  if (path === 'activate') {
    const d = z.object({ email: mail, password, code: token }).parse(raw)
    const lookup = () =>
      sql
        .prepare('SELECT member FROM invites WHERE digest=? AND login=? AND expires>?')
        .get(sha(d.code), d.email, Date.now())
    check(lookup(), invalid, 403)
    const verifier = await makeHash(d.password)
    const result = tx(() => {
      const item = lookup()
      check(item, invalid, 403)
      const m = profile(String(item.member))
      check(m && !m.disabled && m.email === d.email, invalid, 403)
      if (!m.account) updateMember({ ...m, account: randomUUID(), rev: m.rev + 1, demo: false })
      sql
        .prepare(
          'INSERT INTO accounts(member,login,verifier,updated) VALUES(?,?,?,?) ON CONFLICT(member) DO UPDATE SET verifier=excluded.verifier,updated=excluded.updated',
        )
        .run(m.id, m.email, verifier, Date.now())
      sql.prepare('DELETE FROM invites WHERE member=?').run(m.id)
      sql.prepare('DELETE FROM sessions WHERE member=?').run(m.id)
      return { admin: m.admin, response: loggedIn(req, m.id, secure) }
    })
    if (result.admin) rmSync(recoveryFile, { force: true })
    return result.response
  }
  const me = current(req)
  if (path === 'password') {
    const d = z.object({ current: z.string().min(1).max(128), password }).parse(raw)
    throttle('change:' + me.id, 10, 5 * 60000)
    const row = sql.prepare('SELECT verifier FROM accounts WHERE member=?').get(me.id)
    check(row && (await verify(d.current, String(row.verifier))), '原密码不正确', 403)
    const next = await makeHash(d.password)
    return tx(() => {
      current(req)
      check(
        sql
          .prepare('UPDATE accounts SET verifier=?,updated=? WHERE member=? AND verifier=?')
          .run(next, Date.now(), me.id, String(row.verifier)).changes === 1,
        '密码已更新，请重新登录。',
        409,
      )
      sql.prepare('DELETE FROM sessions WHERE member=?').run(me.id)
      sql.prepare('DELETE FROM invites WHERE member=?').run(me.id)
      return loggedIn(req, me.id, secure)
    })
  }
  if (path === 'invite' || path === 'revoke') {
    check(me.admin, '只有管理员可以管理邀请。', 403)
    const { id } = z.object({ id: z.string().min(1).max(80) }).parse(raw)
    const m = profile(id)
    check(m && !m.disabled && !m.admin && m.email, '请先填写该成员的邮箱并启用账号。')
    if (path === 'revoke') {
      sql.prepare('DELETE FROM invites WHERE member=?').run(id)
      return reply({ ok: true })
    }
    return reply({ code: issue(m, day) })
  }
  throw new Problem('地址不存在', 404)
}
