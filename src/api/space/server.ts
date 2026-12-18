import { db, check, Problem, type Operation } from '../../db'
import { z } from 'zod'
import {
  group,
  priorities,
  statusNames,
  projectStates,
  MAX_FILE,
  type Member,
  type Doc,
  type Task,
  type Entry,
  type Snapshot,
  type Activity,
  type Revision,
} from '../../data'
import { getFile, isOSS, putFile, removeFile } from './storage'
const put = (e: Entry) =>
  db
    .prepare('INSERT OR REPLACE INTO entries(id,kind,data) VALUES(?,?,?)')
    .bind(e.id, e.kind, JSON.stringify(e))
const event = (a: Activity) =>
  db
    .prepare('INSERT INTO changes(seq,actor,action,target,title,time,demo) VALUES(?,?,?,?,?,?,?)')
    .bind(a.seq, a.actor, a.action, a.target, a.title, a.time, a.demo || 0)
const version = (v: Revision) =>
  db
    .prepare('INSERT INTO pages(doc,version,time,editor,body) VALUES(?,?,?,?,?)')
    .bind(v.doc, v.version, v.time, v.editor, v.body)
async function snapshot() {
  const [s, e, l] = await db.batch([
    db.prepare('SELECT coalesce(max(seq),0) as seq FROM changes'),
    db.prepare('SELECT data FROM entries'),
    db.prepare("SELECT * FROM changes WHERE action!='' ORDER BY seq DESC LIMIT 90"),
  ])
  return {
    seq: Number((s.results[0] as { seq: number }).seq),
    entries: e.results.map((r) => JSON.parse((r as { data: string }).data) as Entry),
    activity: l.results as Activity[],
  }
}
export async function openSpace(memberId: string): Promise<Snapshot> {
  const state = await snapshot()
  const mine = group(state.entries).members.find((m) => m.id === memberId)
  check(mine && mine.account && !mine.disabled, '登录已失效，请重新登录。', 401)
  return { ...state, me: mine.id, oss: isOSS() }
}
export function visible(s: Snapshot): Snapshot {
  const admin = (s.entries.find((e) => e.id === s.me) as Member)?.admin
  return {
    ...s,
    entries: s.entries.map((e) => {
      if (e.kind !== 'member') return e
      const { account, ...m } = e
      return {
        ...m,
        linked: !!account,
        email: !e.admin && (admin || e.id === s.me) ? e.email : '',
        read: e.id === s.me ? e.read : 0,
        pins: e.id === s.me ? e.pins : [],
      }
    }),
  }
}
const policy = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
export const json = (v: unknown, status = 200) => Response.json(v, { status, headers: policy })
export async function read(req: Request, s: Snapshot) {
  const q = new URL(req.url).searchParams
  if (!q.has('doc'))
    return Number(q.get('seq')) === s.seq
      ? new Response(null, { status: 204, headers: policy })
      : json(visible(s))
  const doc = group(s.entries).docs.find((d) => d.id === q.get('doc'))
  check(doc)
  if (doc.type === 'file') {
    const body = await getFile(doc)
    check(body, '文件暂时不可用，请检查文件存储', 404)
    const preview = q.has('preview') && /^(jpg|png|jpeg|webp|gif)$/i.test(doc.ext || '')
    const fileName = encodeURIComponent(doc.name).replace(
      /['()*]/g,
      (c) => '%' + c.charCodeAt(0).toString(16),
    )
    return new Response(body as BodyInit, {
      headers: {
        ...policy,
        'Content-Type': preview
          ? 'image/' + (doc.ext === 'jpg' ? 'jpeg' : doc.ext)
          : 'application/octet-stream',
        'Content-Disposition':
          (preview ? 'inline' : 'attachment') + "; filename*=UTF-8''" + fileName,
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    })
  }
  check(doc.type === 'note')
  const number = Number(q.get('v')) || doc.version
  const [result, list] = await db.batch([
    db.prepare('SELECT * FROM pages WHERE doc=? AND version=?').bind(doc.id, number),
    db
      .prepare('SELECT version,editor,time FROM pages WHERE doc=? ORDER BY version DESC')
      .bind(doc.id),
  ])
  check(result.results[0], '文档版本不存在', 404)
  return json({ page: result.results[0], list: list.results })
}
const name = z.string().trim().min(1).max(128)
const date = z
  .string()
  .regex(/^$|^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => !d || (!Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d)))
const ref = z.string().max(80).default('')
const base = z.object({ name, desc: z.string().max(5000).default(''), due: date })
const projectFormat = base.extend({
  color: z.number().int().min(0).max(7),
  lead: ref,
  status: z.enum(projectStates),
})
const taskFormat = base.extend({
  project: ref,
  assignee: ref,
  priority: z.enum(priorities),
  status: z.enum(statusNames),
  doc: ref,
})
const docFormat = z.object({
  name,
  type: z.enum(['folder', 'file', 'note']),
  parent: ref,
  project: ref,
})
const memberFormat = z.object({
  name: name.max(32),
  title: z.string().max(36),
  email: z.union([z.literal(''), z.string().email().max(200)]),
  avatar: z.number().int().min(0).max(7),
})
const conflict = '内容已被其他成员更新，请重新打开后再保存。'
export async function write(req: Request, s: Snapshot) {
  check(req.headers.get('x-xieyu') === '1', '请求来源无效', 403)
  const isFile = req.headers.get('content-type')?.startsWith('multipart/form-data')
  const form = isFile ? await req.formData() : null
  const file = form?.get('file')
  const raw = form ? JSON.parse(String(form.get('meta'))) : await req.json()
  const { op, id, rev } = z
    .object({ op: z.string(), id: ref, rev: z.number().optional() })
    .parse(raw)
  const v = raw.data ?? {}
  const now = Date.now()
  const { members, projects, docs } = group(s.entries)
  const actor = members.find((m) => m.id === s.me)!
  const before = s.entries.find((e) => e.id === id)
  const admin = () => check(actor.admin, '仅空间管理员可执行此操作', 403)
  const validMember = (x: string) =>
    check(!x || members.some((m) => m.id === x && !m.disabled), '请重新选择成员')
  const validProject = (x: string) => check(!x || projects.some((p) => p.id === x), '项目不存在')
  const exists = () => {
    check(before)
    check(before.rev === rev, conflict, 409)
  }
  const nowBase = { id: id || crypto.randomUUID(), rev: (before?.rev || 0) + 1, at: now }
  const updates = new Map<string, Entry>(),
    remove = new Set<string>()
  const extra: Operation[] = []
  const save = (e: Entry) => {
    updates.set(e.id, e)
  }
  let action = '',
    title = '',
    target = nowBase.id,
    deleting: Doc | undefined,
    uploading: Doc | undefined
  if (op === 'task') {
    if (id) {
      exists()
      check(before?.kind === 'task')
    }
    const t = taskFormat.parse(v)
    validMember(t.assignee)
    validProject(t.project)
    check(!t.doc || docs.some((d) => d.id === t.doc && d.type !== 'folder'), '关联文档已删除')
    const old = before as Task | undefined
    save({
      ...nowBase,
      ...t,
      kind: 'task',
      doneAt: t.status === '已完成' ? old?.doneAt || now : undefined,
    })
    action = !id
      ? '创建了任务'
      : old?.status !== t.status
        ? t.status === '已完成'
          ? '完成了任务'
          : t.status === '进行中'
            ? '开始了任务'
            : '重新打开了任务'
        : '更新了任务'
    title = t.name
  } else if (op === 'project') {
    if (id) {
      exists()
      check(before?.kind === 'project')
    }
    const p = projectFormat.parse(v)
    validMember(p.lead)
    save({ ...nowBase, ...p, kind: 'project' })
    action = !id ? '创建了项目' : p.status === '已归档' ? '归档了项目' : '更新了项目'
    title = p.name
  } else if (op === 'doc') {
    if (id) {
      exists()
      check(before?.kind === 'doc')
    }
    const d = docFormat.parse(v)
    validProject(d.project)
    const old = before as Doc | undefined
    check(!old || old.type === d.type)
    let up = d.parent
    const seen = new Set([nowBase.id])
    while (up) {
      const parent = docs.find((n) => n.id === up && n.type === 'folder')
      check(parent && !seen.has(up), '请选择有效的上级文件夹')
      seen.add(up)
      up = parent.parent
    }
    const doc: Doc = {
      ...nowBase,
      ...d,
      author: old?.author || actor.id,
      editor: actor.id,
      kind: 'doc',
      version: old?.version || 0,
    }
    if (d.type === 'note') {
      if (!old || v.body !== undefined) {
        const body = z
          .string()
          .max(250000)
          .parse(v.body ?? '')
        doc.version++
        doc.size = new TextEncoder().encode(body).length
        extra.push(
          version({ doc: doc.id, version: doc.version, editor: actor.id, time: now, body }),
        )
      } else doc.size = old.size
    } else if (d.type === 'file') {
      if (!old) {
        check(
          file instanceof File && file.size > 0 && file.size <= MAX_FILE,
          '请选择大小在 25 MB 以内的非空文件',
        )
        doc.size = file.size
        doc.storage = s.oss ? 'oss' : 'local'
        doc.ext = file.name.match(/\.([a-z0-9]{1,12})$/i)?.[1]?.toLowerCase() || ''
        uploading = doc
      } else {
        doc.size = old.size
        doc.storage = old.storage
        doc.ext = old.ext
        check(!old.ext || d.name.toLowerCase().endsWith('.' + old.ext), '请保留原文件的扩展名')
      }
    }
    save(doc)
    title = doc.name
    action =
      (old ? '更新了' : d.type === 'file' ? '上传了' : '创建了') +
      (d.type === 'note' ? '文档' : d.type === 'file' ? '文件' : '文件夹')
  } else if (op === 'comment') {
    check(before && (before.kind === 'task' || before.kind === 'doc' || before.kind === 'project'))
    save({
      id: crypto.randomUUID(),
      kind: 'comment',
      author: actor.id,
      body: z.string().trim().min(1).max(4000).parse(v.body),
      target: id,
      at: now,
      rev: 1,
    })
    action = '评论了' + { task: '任务', project: '项目', doc: '文档' }[before.kind]
    title = before.name
  } else if (op === 'member') {
    if (id) {
      exists()
      check(before?.kind === 'member')
    }
    const old = before as Member | undefined
    if (id !== s.me) admin()
    const m = memberFormat.parse(v)
    m.email = m.email.trim().toLowerCase()
    if (old?.admin && !m.email) m.email = old.email
    check(!old?.account || m.email === old.email, '已绑定的登录邮箱不能修改')
    check(
      !m.email || !members.some((o) => o.id !== id && o.email === m.email),
      '邮箱已登记，请检查成员名单',
    )
    save({
      ...nowBase,
      ...m,
      kind: 'member',
      account: old?.account,
      admin: !!old?.admin,
      read: old?.read || 0,
      pins: old?.pins || [],
      disabled: old?.disabled,
    })
    if (old && m.email !== old.email)
      extra.push(db.prepare('DELETE FROM invites WHERE member=?').bind(id))
    title = m.name
    action = id ? '更新了成员资料' : '添加了成员'
  } else if (op === 'access') {
    admin()
    exists()
    check(before?.kind === 'member' && before.id !== actor.id && !before.admin)
    save({ ...before, rev: before.rev + 1, disabled: !before.disabled })
    extra.push(
      db.prepare('DELETE FROM sessions WHERE member=?').bind(id),
      db.prepare('DELETE FROM invites WHERE member=?').bind(id),
    )
    action = before.disabled ? '恢复了成员' : '停用了成员'
    title = before.name
  } else if (op === 'space') {
    admin()
    exists()
    check(before?.kind === 'space')
    title = name.max(40).parse(v.name)
    save({ ...nowBase, kind: 'space', name: title })
    action = '重命名了空间'
  } else if (op === 'pin' || op === 'read') {
    if (op === 'pin') check(before?.kind === 'doc' || before?.kind === 'project')
    const pins = actor.pins.filter((p) => s.entries.some((e) => e.id === p))
    save({
      ...actor,
      read: op === 'read' ? now : actor.read,
      pins: op === 'read' ? pins : pins.includes(id) ? pins.filter((t) => t !== id) : [id, ...pins],
    })
  } else if (op === 'remove') {
    exists()
    check(before && before.kind !== 'space' && before.kind !== 'member')
    if (before.kind === 'comment')
      check(actor.admin || actor.id === before.author, '不能删除他人的评论')
    else {
      if (before.kind === 'doc') {
        check(before.author === actor.id || actor.admin, '仅文档创建者或管理员可以删除')
        check(!docs.some((d) => d.parent === id), '请先移走文件夹中的内容')
        if (before.type === 'file') deleting = before
      }
      if (before.kind === 'project')
        check(actor.admin || actor.id === before.lead, '仅项目负责人或管理员可以删除')
      title = before.name
      action = '删除了' + { task: '任务', doc: '文档', project: '项目' }[before.kind]
    }
    remove.add(id)
  } else if (op === 'clear') {
    admin()
    for (const entry of s.entries)
      if (entry.demo && !(entry.kind === 'member' && entry.account)) remove.add(entry.id)
    extra.push(db.prepare('DELETE FROM changes WHERE demo=1'))
    action = '清除了示例数据'
    target = 'space'
  } else throw new Problem('此操作不可用')
  if (remove.size) {
    for (const entry of s.entries) {
      if (entry.kind === 'comment' && remove.has(entry.target)) remove.add(entry.id)
      if (remove.has(entry.id)) continue
      const copy = { ...entry }
      if ((copy.kind === 'task' || copy.kind === 'doc') && remove.has(copy.project))
        copy.project = ''
      if (copy.kind === 'doc' && remove.has(copy.parent)) copy.parent = ''
      if (copy.kind === 'task' && remove.has(copy.doc)) copy.doc = ''
      if (copy.kind === 'task' && remove.has(copy.assignee)) copy.assignee = ''
      if (copy.kind === 'project' && remove.has(copy.lead)) copy.lead = actor.id
      if (copy.kind === 'member') copy.pins = copy.pins.filter((i) => !remove.has(i))
      if (JSON.stringify(copy) !== JSON.stringify(entry)) save({ ...copy, rev: entry.rev + 1 })
    }
    const ids = JSON.stringify(Array.from(remove))
    extra.push(
      db.prepare('DELETE FROM invites WHERE member IN (SELECT value FROM json_each(?))').bind(ids),
      db.prepare('DELETE FROM entries WHERE id IN (SELECT value FROM json_each(?))').bind(ids),
      db.prepare('DELETE FROM pages WHERE doc IN (SELECT value FROM json_each(?))').bind(ids),
    )
  }
  const activity: Activity = { seq: s.seq + 1, actor: actor.id, action, target, title, time: now }
  if (uploading) await putFile(uploading, await (file as File).arrayBuffer())
  try {
    // A concurrent write collides on the sequence and rolls the whole batch back.
    await db.batch([event(activity), ...Array.from(updates.values()).map(put), ...extra])
  } catch (error) {
    if (uploading) await removeFile(uploading).catch(() => {})
    if (String(error).includes('UNIQUE')) throw new Problem('团队刚有新动态，请再次保存。', 409)
    throw error
  }
  let warning = ''
  if (deleting) {
    try {
      await removeFile(deleting)
    } catch {
      warning = '已移除记录，存储中的文件清理失败，请联系管理员。'
    }
  }
  const entries = s.entries
    .filter((e) => !remove.has(e.id) && !updates.has(e.id))
    .concat([...updates.values()])
  const feed = s.activity.filter((a) => op !== 'clear' || !a.demo)
  if (action) feed.unshift(activity)
  return json({
    ...visible({ ...s, entries, seq: activity.seq, activity: feed.slice(0, 90) }),
    target,
    warning,
  })
}
