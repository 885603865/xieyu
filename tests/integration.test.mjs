import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const random = () => randomBytes(24).toString('base64url')
async function start(t) {
  const dir = mkdtempSync(join(tmpdir(), 'xieyu-test-'))
  const probe = createServer()
  probe.listen(0, '127.0.0.1')
  await once(probe, 'listening')
  const port = probe.address().port
  await new Promise((resolve) => probe.close(resolve))
  const root = 'http://127.0.0.1:' + port
  const env = {
    ...process.env,
    PORT: String(port),
    PUBLIC_ORIGIN: '',
    XIEYU_IN_CONTAINER: '',
    DATA_DIR: dir,
    OSS_BUCKET: '',
    OSS_REGION: '',
    OSS_ACCESS_KEY_SECRET: '',
    OSS_ACCESS_KEY_ID: '',
    OSS_SECURITY_TOKEN: '',
  }
  let child
  async function stop() {
    if (child && child.exitCode === null) {
      const done = once(child, 'exit')
      child.kill('SIGTERM')
      await done
    }
  }
  async function launch() {
    child = spawn(process.execPath, ['server.cjs'], { env, stdio: ['ignore', 'ignore', 'pipe'] })
    let errors = ''
    child.stderr.on('data', (s) => (errors += s))
    for (let n = 0; n < 120; n++) {
      if (child.exitCode !== null) throw Error(errors)
      try {
        if ((await fetch(root + '/healthz')).ok) return
      } catch {}
      await new Promise((res) => setTimeout(res, 35))
    }
    throw Error('Server failed to listen')
  }
  t.after(async () => {
    await stop()
    rmSync(dir, { recursive: true, force: true })
  })
  await launch()
  function client() {
    let cookie = ''
    const req = async (path, body, more = {}) => {
      const headers = { cookie, origin: root, 'x-xieyu': '1', ...more }
      const options = { headers }
      if (body !== undefined) {
        options.method = 'POST'
        if (body instanceof FormData) options.body = body
        else {
          headers['Content-Type'] = 'application/json'
          options.body = JSON.stringify(body)
        }
      }
      const r = await fetch(root + path, options)
      if (r.headers.has('set-cookie')) {
        const header = r.headers.get('set-cookie')
        assert.ok(header.includes('HttpOnly') && header.includes('SameSite='))
        cookie = header.split(';')[0]
      }
      return r
    }
    const api = async (path, body, expect = 200) => {
      const r = await req('/api/' + path, body)
      const info = await r.json()
      assert.equal(r.status, expect, info.error || path)
      return info
    }
    return {
      req,
      api,
      space: (body, code = 200) => api('space', body, code),
      auth: (action, data, code = 200) => api('auth/' + action, data, code),
    }
  }
  const codeFile = join(dir, 'setup-code.txt')
  const config = {
    code: readFileSync(codeFile, 'utf8').trim(),
    password: random(),
    email: 'admin@example.org',
    team: '研制小组',
    name: '管理员',
    mode: 'demo',
  }
  return {
    client,
    config,
    dir,
    codeFile,
    restart: async () => {
      await stop()
      await launch()
    },
    recover() {
      const task = spawnSync(process.execPath, ['server.cjs', 'recover'], { env })
      assert.equal(task.status, 0)
      return readFileSync(join(dir, 'admin-recovery.txt'), 'utf8').trim().split('/').pop()
    },
  }
}
test('示例数据、成员邀请、协作权限、文档冲突与文件持久性', async (t) => {
  const app = await start(t)
  const { client, config, codeFile } = app
  const a = client(),
    b = client(),
    c = client()
  assert.match(await (await a.req('/')).text(), /协屿/)
  for (const p of ['/app.js', '/app.css', '/sky.svg', '/favicon.svg'])
    assert.equal((await a.req(p)).status, 200)
  for (const p of [
    '/var/setup-code.txt',
    '/config.env',
    '/src/progress.json',
    '/var/xieyu.sqlite',
    '/server.cjs',
  ])
    assert.equal((await a.req(p)).status, 404)
  assert.equal((await a.auth('status')).ready, false)
  await a.space(undefined, 401)
  await a.auth('setup', { ...config, code: random() }, 403)
  assert.equal(
    (await a.req('/api/auth/setup', config, { origin: 'https://wrong.example' })).status,
    403,
  )
  await a.auth('setup', { ...config, mode: 'external' }, 400)
  await a.auth('setup', config)
  assert(!existsSync(codeFile))
  await b.auth('setup', config, 409)
  const state = await a.space()
  assert.equal(state.me, 'owner')
  assert.equal(state.entries.find((e) => e.id === 'owner').email, '')
  assert.equal(JSON.stringify(state).includes(config.email), false)
  assert(!state.entries.some((e) => 'account' in e))
  assert.equal(state.entries.find((e) => e.id === 'space').name, config.team)
  assert.equal(state.entries.find((e) => e.id === 't4').status, '待开始')
  assert.equal(state.entries.find((e) => e.id === 't0').status, '进行中')
  assert.equal((await a.req('/api/space?seq=' + state.seq)).status, 204)
  assert.equal((await a.api('space?doc=d0')).page.version, 1)
  const project = (
    await a.space({
      op: 'project',
      data: { name: '交付计划', lead: 'owner', due: '', color: 2, status: '进行中' },
    })
  ).target
  const email = 'member@example.org',
    password = random()
  const id = (
    await a.space({ op: 'member', data: { name: '同事', title: '研发', email, avatar: 1 } })
  ).target
  const lost = await a.auth('invite', { id })
  await a.auth('revoke', { id })
  await b.auth('activate', { email, password, code: lost.code }, 403)
  const invite = await a.auth('invite', { id })
  await b.auth('activate', { email: 'other@example.org', password, code: invite.code }, 403)
  await b.auth('activate', { email, password, code: invite.code })
  await c.auth('activate', { email, password, code: invite.code }, 403)
  const member = await b.space()
  assert.equal(member.me, id)
  assert.equal(member.entries.find((e) => e.id === 'owner').email, '')
  await b.auth('invite', { id: 'owner' }, 403)
  await b.space({ op: 'clear' }, 403)
  const task = {
    name: '联合验收',
    project,
    assignee: id,
    due: '2026-12-30',
    status: '进行中',
    priority: '高',
    doc: '',
  }
  const tid = (await a.space({ op: 'task', data: task })).target
  await b.space({ op: 'task', id: tid, rev: 1, data: { ...task, status: '已完成' } })
  assert.equal((await a.space()).entries.find((e) => e.id === tid).status, '已完成')
  const parent = (await a.space({ op: 'doc', data: { name: '文档资料', type: 'folder', project } }))
    .target
  const note = { type: 'note', name: '进度纪要', project, parent, body: '## 初始正文' }
  const doc = (await a.space({ op: 'doc', data: note })).target
  const save = { op: 'doc', id: doc, rev: 1, data: { ...note, body: '## 同事更新' } }
  await b.space(save)
  await a.space(save, 409)
  await b.space({ op: 'comment', id: doc, data: { body: '更新完成' } })
  assert.equal((await a.api('space?doc=' + doc + '&v=1')).page.body, note.body)
  const f = new FormData(),
    bytes = randomBytes(280000)
  f.set('file', new File([bytes], '验收清单.bin'))
  f.set(
    'meta',
    JSON.stringify({ op: 'doc', data: { type: 'file', name: '验收清单.bin', parent, project } }),
  )
  const file = (await b.space(f)).target
  assert.equal((await c.req('/api/space?doc=' + file)).status, 401)
  await app.restart()
  const blob = await a.req('/api/space?doc=' + file)
  assert.equal(blob.status, 200)
  assert.ok(blob.headers.get('content-disposition').includes(encodeURIComponent('验收清单.bin')))
  assert.deepEqual(Buffer.from(await blob.arrayBuffer()), bytes)
  const read = await a.api('space?doc=' + doc)
  assert.equal(read.page.body, save.data.body)
  assert.equal(read.list.length, 2)
  const v = (await a.space()).entries.find((e) => e.id === id).rev
  await a.space({ op: 'access', id, rev: v })
  await b.space(undefined, 401)
  await b.auth('login', { email, password }, 401)
  await a.space({ op: 'access', id, rev: v + 1 })
  await b.space(undefined, 401)
  await b.auth('login', { email, password })
  const next = random()
  await b.auth('password', { current: password, password: next })
  await b.auth('logout', {})
  await b.space(undefined, 401)
  await b.auth('login', { email, password }, 401)
  await b.auth('login', { email, password: next })
  const reset = await a.auth('invite', { id })
  await c.auth('activate', { email, password: random(), code: reset.code })
  await b.space(undefined, 401)
  await a.space({ op: 'remove', id: file, rev: 1 })
  assert.equal((await a.req('/api/space?doc=' + file)).status, 400)
  const cleaned = await a.space({ op: 'clear' })
  assert.ok(cleaned.entries.some((e) => e.id === doc))
  assert(!cleaned.entries.some((e) => e.demo))
  assert.equal((await c.api('space?doc=' + doc)).list.length, 2)
  const code = app.recover()
  const recovery = client()
  await recovery.auth('activate', { code, email: config.email, password: random() })
  await a.space(undefined, 401)
  assert.equal((await recovery.space()).me, 'owner')
})
for (const mode of ['empty', 'demo'])
  test('新建工作区 ' + mode, async (t) => {
    const { client, config } = await start(t)
    const a = client()
    await a.auth('setup', { ...config, mode })
    const state = await a.space()
    assert.equal(state.entries.filter((e) => e.kind === 'project').length, mode === 'empty' ? 0 : 4)
    assert.equal(state.entries.filter((e) => e.kind === 'member' && e.admin).length, 1)
    await a.auth('logout', {})
    await a.auth('login', { email: config.email, password: config.password })
    assert.equal((await a.space()).me, 'owner')
  })

test('默认空白空间，管理员可修改别名且不会改动登录邮箱', async (t) => {
  const { client, config } = await start(t)
  const a = client()
  const { mode, ...options } = config
  await a.auth('setup', options)
  const s = await a.space()
  assert.equal(s.entries.length, 2)
  assert.equal(s.entries.filter((x) => x.demo).length, 0)
  assert(!JSON.stringify(s).includes(config.email))
  const owner = s.entries.find((e) => e.id === 'owner')
  const r = await a.space({
    op: 'member',
    id: 'owner',
    rev: owner.rev,
    data: { name: '空间管理员', title: '协调员', email: '', avatar: 3 },
  })
  assert(!JSON.stringify(r).includes(config.email))
  await a.auth('logout', {})
  await a.auth('login', { email: config.email, password: config.password })
  const me = (await a.space()).entries.find((e) => e.id === 'owner')
  assert.equal(me.name, '空间管理员')
  assert.equal(me.email, '')
})
