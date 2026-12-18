'use client'
import React, { useState } from 'react'
import {
  SquareCheck,
  Check,
  ChevronRight,
  FileText,
  Cloud,
  Monitor,
  FolderKanban,
  ArrowUpRight,
  Copy,
  Link2,
  Settings,
  Trash2,
  Info,
  Users,
  Plus,
  FilePlus,
  RefreshCw,
  BookOpen,
  Database,
  ShieldCheck,
  Eye,
  ChevronDown,
  UserRound,
  Pencil,
  Search,
  Upload,
  CheckCheck,
  Lock,
  CalendarDays,
  Star,
  ExternalLink,
} from 'lucide-react'
import {
  type Entry,
  type Task,
  type Project,
  type Doc,
  type Member,
  projectStates,
  statusNames,
  priorities,
  newest,
  dueOrder,
  dateLabel,
  sizeLabel,
} from './data'
import {
  useHub,
  ProjectIcon,
  projectIcons,
  Avatar,
  ActivityList,
  SearchBox,
  FileIcon,
  Pin,
  Empty,
  Head,
  Tag,
  Priority,
} from './ui'
import { PasswordDialog, Invitation } from './local-account'
import { Surface, SaveBar, Comments, Share } from './dialog'
import { NoteDialog, FileDialog } from './documents'
import { MemberSelect, ProjectSelect, TaskList } from './sections'

export function Dialogs() {
  const { modal, find } = useHub()
  if (!modal) return null
  const item = modal.id ? find(modal.id) : undefined
  if (modal.id && !item)
    return (
      <Surface title="记录已移除">
        <Empty>该记录已被其他成员移除</Empty>
      </Surface>
    )
  switch (modal.type) {
    case 'password':
      return <PasswordDialog />
    case 'task':
      return <TaskDialog item={item as Task} />
    case 'project':
      return <ProjectDialog item={item as Project} />
    case 'member':
      return <MemberDialog item={item as Member} />
    case 'viewMember':
      return <Profile member={item as Member} />
    case 'note':
      return <NoteDialog item={item as Doc} />
    case 'alerts':
      return <Notifications />
    case 'search':
      return <GlobalSearch />
    case 'help':
      return <Help />
    default:
      return <FileDialog item={item as Doc} />
  }
}
function TaskDialog({ item }: { item?: Task }) {
  const { modal, me, mutate, dirty, show, docs, today, open, find } = useHub()
  const [task] = useState(item)
  const [v, set] = useState({
    name: task?.name || '',
    desc: task?.desc || '',
    project: task?.project ?? modal?.project ?? '',
    assignee: task?.assignee ?? (modal?.member || me.id),
    status: task?.status || modal?.status || '待开始',
    due: task ? task.due : (modal?.due ?? today),
    priority: task?.priority || '中',
    doc: task?.doc || '',
  })
  const edit = (patch: Partial<typeof v>) => {
    dirty(true)
    set({ ...v, ...patch })
  }
  async function save() {
    if (!v.name.trim()) return
    if (
      await mutate(
        { op: 'task', id: task?.id, rev: task?.rev, data: v },
        task ? '任务已更新' : '已创建任务',
      )
    )
      show(null, true)
  }
  return (
    <Surface title={task ? '任务详情' : '新建任务'} extra={task && <Share id={task.id} />}>
      <div className="scroll">
        <div className="formfields">
          <label>
            任务名称
            <input
              maxLength={128}
              autoFocus={!task}
              placeholder="需要完成什么？"
              value={v.name}
              onChange={(e) => edit({ name: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) save()
              }}
            />
          </label>
          <div className="formgrid">
            <label>
              所属项目
              <ProjectSelect
                all="不关联项目"
                value={v.project}
                set={(project) => edit({ project })}
              />
            </label>
            <label>
              负责人
              <MemberSelect
                all="未分配"
                value={v.assignee}
                set={(assignee) => edit({ assignee })}
              />
            </label>
            <label>
              截止日期
              <input type="date" value={v.due} onChange={(e) => edit({ due: e.target.value })} />
            </label>
            <label>
              优先级
              <select
                value={v.priority}
                onChange={(e) => edit({ priority: e.target.value as Task['priority'] })}
              >
                {priorities.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="field">
            任务状态
            <div className="choices">
              {statusNames.map((n, i) => (
                <button
                  key={n}
                  className={'s' + i + (v.status === n ? ' on' : '')}
                  onClick={() => edit({ status: n })}
                >
                  {v.status === n && <Check size={15} />}
                  {n}
                </button>
              ))}
            </div>
          </div>
          <label>
            任务描述
            <textarea
              rows={3}
              maxLength={5000}
              value={v.desc}
              onChange={(e) => edit({ desc: e.target.value })}
              placeholder="补充要求、步骤或交付标准"
            />
          </label>
          <div className="field">
            关联文档
            <div className="row">
              <select
                aria-label="关联文档"
                className="grow"
                value={v.doc}
                onChange={(e) => edit({ doc: e.target.value })}
              >
                <option value="">选择团队文档或文件</option>
                {docs
                  .filter((d) => d.type !== 'folder')
                  .sort((a, b) => Number(b.project === v.project) - Number(a.project === v.project))
                  .map((d) => (
                    <option value={d.id} key={d.id}>
                      {d.name}
                    </option>
                  ))}
              </select>
              {v.doc && (
                <button className="btn" onClick={() => open(find(v.doc))}>
                  打开
                </button>
              )}
            </div>
          </div>
        </div>
        {task && <Comments id={task.id} />}
      </div>
      <SaveBar
        entry={task}
        removeLabel="任务"
        disable={!v.name.trim()}
        label={task ? '保存修改' : '创建任务'}
        onSave={save}
      />
    </Surface>
  )
}
function ProjectDialog({ item }: { item?: Project }) {
  const { mutate, dirty, me, show, open } = useHub()
  const [project] = useState(item)
  const [v, set] = useState({
    name: project?.name || '',
    desc: project?.desc || '',
    color: project?.color || 0,
    status: project?.status || '进行中',
    lead: project?.lead ?? me.id,
    due: project?.due || '',
  })
  const edit = (patch: Partial<typeof v>) => {
    dirty(true)
    set({ ...v, ...patch })
  }
  const [pin, toggle] = useState(true)
  async function save() {
    const result = await mutate(
      { op: 'project', id: project?.id, rev: project?.rev, data: v },
      project ? '项目已更新' : '已创建项目',
    )
    if (result) {
      if (!project && pin) await mutate({ op: 'pin', id: result.target })
      dirty(false)
      show(null, true)
      if (!project) open(result.entries.find((e) => e.id === result.target))
    }
  }
  return (
    <Surface title={project ? '编辑项目' : '新建项目'}>
      <div className="scroll">
        <div className="formfields">
          <label>
            项目名称
            <input
              autoFocus
              maxLength={128}
              placeholder="输入项目名称"
              value={v.name}
              onChange={(e) => edit({ name: e.target.value })}
            />
          </label>
          <div className="field">
            项目图标
            <div className="row iconchoice wrap">
              {projectIcons.map((I, i) => (
                <button
                  key={i}
                  className={v.color === i ? 'selected' : ''}
                  aria-label={'图标 ' + (i + 1)}
                  onClick={() => edit({ color: i })}
                >
                  <ProjectIcon color={i} />
                </button>
              ))}
            </div>
          </div>
          <div className="formgrid">
            <label>
              项目负责人
              <MemberSelect value={v.lead} set={(lead) => edit({ lead })} all="未分配" />
            </label>
            <label>
              计划完成日期
              <input type="date" value={v.due} onChange={(e) => edit({ due: e.target.value })} />
            </label>
          </div>
          <label>
            项目状态
            <select
              value={v.status}
              onChange={(e) => edit({ status: e.target.value as Project['status'] })}
            >
              {projectStates.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            项目说明
            <textarea
              rows={4}
              maxLength={5000}
              value={v.desc}
              onChange={(e) => edit({ desc: e.target.value })}
              placeholder="描述目标与交付内容"
            />
          </label>
          {!project && (
            <label className="checkline">
              <input type="checkbox" checked={pin} onChange={() => toggle(!pin)} />
              加入我的星标项目
            </label>
          )}
        </div>
        {project && <Comments id={project.id} />}
      </div>
      <SaveBar
        entry={project}
        label={project ? '保存修改' : '创建项目'}
        disable={!v.name.trim()}
        onSave={save}
      />
    </Surface>
  )
}
function MemberDialog({ item }: { item?: Member }) {
  const { mutate, dirty, show, me } = useHub()
  const [member] = useState(item)
  const [v, set] = useState({
    name: member?.name || '',
    title: member?.title || '',
    email: member?.email || '',
    avatar: member?.avatar ?? 1,
  })
  const edit = (patch: Partial<typeof v>) => {
    dirty(true)
    set({ ...v, ...patch })
  }
  async function save() {
    const saved = await mutate(
      { op: 'member', id: member?.id, rev: member?.rev, data: { ...v, email: v.email.trim() } },
      member ? '资料已更新' : '已添加成员',
    )
    if (saved)
      show(
        me.admin && saved.target !== me.id && v.email.trim()
          ? { type: 'viewMember', id: saved.target }
          : null,
        true,
      )
  }
  return (
    <Surface title={member ? (member.id === me.id ? '个人资料' : '编辑成员') : '添加成员'}>
      <div className="scroll formfields">
        <div className="field">
          头像
          <div className="row iconchoice wrap">
            {Array.from({ length: 8 }, (_, i) => (
              <button
                key={i}
                className={v.avatar === i ? 'selected' : ''}
                aria-label={'头像 ' + (i + 1)}
                onClick={() => edit({ avatar: i })}
              >
                <Avatar index={i} size={36} />
              </button>
            ))}
          </div>
        </div>
        <div className="formgrid">
          <label>
            显示名称
            <input
              maxLength={32}
              autoFocus
              value={v.name}
              placeholder="输入姓名"
              onChange={(e) => edit({ name: e.target.value })}
            />
          </label>
          <label>
            团队职务
            <input
              maxLength={36}
              value={v.title}
              placeholder="如产品经理"
              onChange={(e) => edit({ title: e.target.value })}
            />
          </label>
        </div>
        {member?.admin ? (
          <p className="hint">团队只会看到你设置的显示名称，登录邮箱已隐藏。</p>
        ) : (
          <>
            <label>
              登录邮箱
              <input
                type="email"
                value={v.email}
                disabled={member?.linked}
                placeholder="选填，用于匹配登录账号"
                onChange={(e) => edit({ email: e.target.value })}
              />
            </label>
            {member?.linked ? (
              <p className="hint">此邮箱已与登录账号绑定。</p>
            ) : (
              <p className="hint">
                留空可先安排分工。填写登录邮箱后，在成员详情中生成一次性邀请链接，单独发送给本人。
              </p>
            )}
          </>
        )}
      </div>
      <SaveBar onSave={save} label={member ? '保存' : '添加成员'} disable={!v.name.trim()} />
    </Surface>
  )
}
function Profile({ member: m }: { member: Member }) {
  const { tasks, me, show, mutate, ask, move, open } = useHub()
  const list = tasks.filter((t) => t.assignee === m.id && t.status !== '已完成').sort(dueOrder)
  return (
    <Surface title="成员详情">
      <div className="scroll pad">
        <div className="row profileinfo">
          <Avatar member={m} size={60} />
          <div>
            <h2>{m.name}</h2>
            <p>
              {m.title || '团队成员'} ·{' '}
              {m.admin
                ? '管理员'
                : m.disabled
                  ? '已停用'
                  : m.linked
                    ? '已加入'
                    : m.demo
                      ? '示例成员'
                      : m.email
                        ? '待激活'
                        : '仅分工'}
            </p>
            {m.email && <small>{m.email}</small>}
          </div>
        </div>
        <Invitation m={m} />
        <div className="spread wrap">
          <h3>待办任务（{list.length}）</h3>
          <button className="textbutton" onClick={() => move('tasks', { member: m.id })}>
            查看全部
          </button>
        </div>
        {list.slice(0, 6).map((t) => (
          <button className="result" key={t.id} onClick={() => open(t)}>
            <SquareCheck size={16} />
            <span className="ellipsis grow">{t.name}</span>
            <small>{dateLabel(t.due)}</small>
          </button>
        ))}
        {!list.length && <Empty>暂无待办任务</Empty>}
      </div>
      <div className="modalfoot">
        {me.admin && !m.admin && (
          <button
            className={m.disabled ? 'textbutton' : 'textbutton error'}
            onClick={() =>
              ask(
                m.disabled
                  ? '确认恢复该成员的团队访问和任务分配权限？'
                  : '停用后该成员无法再访问空间内容。已有任务会保留。',
                async () => {
                  if (await mutate({ op: 'access', id: m.id, rev: m.rev }, '权限已更新'))
                    show(null, true)
                },
                m.disabled ? '恢复' : '停用',
              )
            }
          >
            {m.disabled ? '恢复成员' : '停用成员'}
          </button>
        )}
        <div className="grow" />
        {(me.admin || me.id === m.id) && (
          <button className="btn" onClick={() => show({ type: 'member', id: m.id })}>
            编辑资料
          </button>
        )}
        {!m.disabled && (
          <button className="btn primary" onClick={() => show({ type: 'task', member: m.id })}>
            分配任务
          </button>
        )}
      </div>
    </Surface>
  )
}
function GlobalSearch() {
  const { open, projects, tasks, docs, members } = useHub()
  const [q, set] = useState('')
  const term = q.trim().toLowerCase()
  const list = [...tasks, ...projects, ...docs, ...members]
    .filter((e) => (e.name + ('desc' in e ? e.desc : '')).toLowerCase().includes(term))
    .sort(newest)
    .slice(0, 50)
  return (
    <Surface title="搜索工作空间" className="searchmodal">
      <div className="searchholder">
        <SearchBox value={q} autoFocus set={set} placeholder="输入任务、项目、文档或成员名称" />
      </div>
      <div className="scroll results">
        <small>{term ? '搜索结果' : '最近更新'}</small>
        {list.map((e) => (
          <button key={e.id} className="result" onClick={() => open(e)}>
            {e.kind === 'task' ? (
              <SquareCheck size={20} />
            ) : e.kind === 'project' ? (
              <ProjectIcon color={e.color} small />
            ) : e.kind === 'member' ? (
              <Avatar member={e} size={23} />
            ) : (
              <FileIcon doc={e} size={22} />
            )}
            <span className="ellipsis grow">{e.name}</span>
            <small>{{ member: '成员', task: '任务', project: '项目', doc: '文档' }[e.kind]}</small>
          </button>
        ))}
        {!list.length && <Empty>没有匹配的记录</Empty>}
      </div>
    </Surface>
  )
}
function Notifications() {
  const { state, me, mutate, tasks, today, open, move } = useHub()
  const due = tasks
    .filter((t) => t.assignee === me.id && t.status !== '已完成' && t.due && t.due <= today)
    .sort(dueOrder)
  const all = state.activity.filter((a) => a.actor !== me.id)
  const unread = all.filter((a) => a.time > me.read)
  return (
    <Surface
      title="消息通知"
      extra={
        <button
          className="textbutton"
          disabled={!unread.length}
          onClick={() => mutate({ op: 'read' }, '已全部标为已读')}
        >
          全部已读
        </button>
      }
    >
      <div className="scroll pad">
        {due.length > 0 && (
          <>
            <h3>到期提醒</h3>
            {due.map((t) => (
              <button className="result" key={t.id} onClick={() => open(t)}>
                <CalendarDays size={17} />
                <span className="ellipsis grow">{t.name}</span>
                <small className="error">
                  {t.due === today ? '今天' : dateLabel(t.due) + ' 逾期'}
                </small>
              </button>
            ))}
          </>
        )}
        <h3 className="mt">
          {unread.length ? '未读动态（' + unread.length + '）' : '近期动态 · 已读'}
        </h3>
        <ActivityList list={unread.length ? unread : all.slice(0, 12)} />
        <button className="textbutton" onClick={() => move('activity')}>
          查看全部团队动态
        </button>
      </div>
    </Surface>
  )
}
function Help() {
  const { move } = useHub()
  const topics = [
    [
      '如何邀请团队成员？',
      '在「团队成员」添加成员并填写邮箱，点开成员详情生成邀请链接。私下将链接发给对方，由本人填写相同邮箱并设置密码。已加入成员忘记密码时，管理员也可在此生成重置链接。',
    ],
    [
      '如何管理项目？',
      '从「新建」创建项目，选择负责人和完成日期。在项目看板中拖动任务切换状态，也可以打开任务直接修改。进度等于已完成任务数除以任务总数，项目完结或归档需在编辑项目中确认。',
    ],
    [
      '怎样与同事一起写文档？',
      '打开共享文档，点击编辑文档，保存后生成新版本。团队数据约每 15 秒更新一次。多人同时编辑同一篇文档时，后保存的人可导出自己的草稿，再载入新版本合并。历史版本可恢复为草稿。',
    ],
    [
      '哪些内容会共享？',
      '所有已加入的成员均可查看和编辑空间中的项目、任务和文档，星标与已读状态为个人设置。工作台日期按北京时间计算，每周从周一开始。',
    ],
    [
      '如何开始使用自己的数据？',
      '在空间设置中更改团队名称、清除示例数据。仅未改动的示例记录会被移除。点击右上角头像可修改姓名和职务。',
    ],
    [
      '常用快捷键',
      '按 Ctrl + K 或 ⌘ + K 搜索整个空间。在文档正文中按 Ctrl + S 或 ⌘ + S 保存。按 Esc 关闭弹窗。',
    ],
  ]
  return (
    <Surface title="使用帮助">
      <div className="scroll pad help">
        {topics.map(([title, desc], i) => (
          <details key={i} open={i === 0}>
            <summary>{title}</summary>
            <p>{desc}</p>
          </details>
        ))}
      </div>
      <div className="modalfoot">
        <button className="btn" onClick={() => move('settings')}>
          空间设置
        </button>
        <button className="btn primary" onClick={() => move('members')}>
          管理成员
        </button>
      </div>
    </Surface>
  )
}
export function SettingsPage() {
  const { space, me, docs, state, show, members, mutate, ask, move, busy } = useHub()
  const [name, set] = useState(space.name)
  const bytes = docs.filter((d) => d.type === 'file').reduce((n, d) => n + (d.size || 0), 0)
  const demo = state.entries.some((e) => e.demo)
  return (
    <div className="stack settings">
      <h1>空间设置</h1>
      <section className="card settingcard">
        <h2>基本信息</h2>
        <div className="settingrow">
          <div className="grow">
            <h3>空间名称</h3>
            <p>所有团队成员看到的名称</p>
          </div>
          <input
            maxLength={40}
            disabled={!me.admin}
            aria-label="空间名称"
            value={name}
            onChange={(e) => set(e.target.value)}
          />
          {me.admin && (
            <button
              disabled={busy || !name.trim() || name.trim() === space.name}
              className="btn primary"
              onClick={() =>
                mutate(
                  { op: 'space', id: space.id, rev: space.rev, data: { name } },
                  '空间名称已保存',
                )
              }
            >
              保存
            </button>
          )}
        </div>
        <div className="settingrow">
          <Avatar member={me} size={42} />
          <div className="grow">
            <h3>{me.name}</h3>
            <p>{me.admin ? '空间管理员 · 登录邮箱已隐藏' : me.email}</p>
          </div>
          <button className="btn" onClick={() => show({ type: 'member', id: me.id })}>
            编辑资料
          </button>
        </div>
        <div className="settingrow">
          <div className="grow">
            <h3>登录与安全</h3>
            <p>修改密码后，其他设备将退出登录。</p>
          </div>
          <button className="btn" onClick={() => show({ type: 'password' })}>
            修改密码
          </button>
        </div>
        <div className="settingrow">
          <div className="grow">
            <h3>成员与访问权限</h3>
            <p>
              {members.filter((m) => !m.disabled).length} 条有效成员记录，
              {members.filter((m) => !m.disabled && m.linked).length} 个已绑定账号
            </p>
          </div>
          <button className="btn" onClick={() => move('members')}>
            团队成员
          </button>
        </div>
      </section>
      <section className="card settingcard">
        <h2>文档与存储</h2>
        <div className="settingrow">
          <Cloud className="accent" size={24} />
          <div className="grow">
            <h3>{state.oss ? '阿里云 OSS' : '服务器本地存储'}</h3>
            <p>新上传文件的存储位置 · 现有文件共 {sizeLabel(bytes)} · 每个文件最多 25 MB</p>
          </div>
          <span className="status s2">当前使用</span>
        </div>
        <div className="settingrow">
          <Database size={24} />
          <div className="grow">
            <h3>在线文档与历史版本</h3>
            <p>
              文档正文、项目记录、成员和评论保存在本机 SQLite 数据库。切换文件存储不影响这些数据。
            </p>
          </div>
        </div>
        {me.admin && (
          <details className="oss">
            <summary>阿里云 OSS 接入设置 · {state.oss ? '已配置' : '未启用'}</summary>
            <p>
              在服务器数据目录的 config.env 中配置以下参数，重启项目后生效。使用专用私有
              Bucket，并允许读取、写入和删除 xieyu/files/ 目录下的对象。
            </p>
            <dl>
              {[
                ['OSS_BUCKET', 'Bucket 名称'],
                ['OSS_REGION', '地域 ID，如 cn-hangzhou'],
                ['OSS_ACCESS_KEY_ID', '访问密钥 ID，请妥善保管'],
                ['OSS_ACCESS_KEY_SECRET', '访问密钥 Secret，请妥善保管'],
                ['OSS_SECURITY_TOKEN', '使用临时凭证时填写，请妥善保管'],
              ].map(([a, b]) => (
                <div key={a}>
                  <dt>{a}</dt>
                  <dd>{b}</dd>
                </div>
              ))}
            </dl>
            <p>
              配置齐全后，新文件将写入
              OSS。原有文件按原位置读取，不会自动搬迁。请保留旧存储的访问权限。不要将密钥粘贴到文档或评论中。
            </p>
          </details>
        )}
      </section>
      {me.admin && demo && (
        <section className="card settingcard">
          <h2>示例数据</h2>
          <div className="settingrow">
            <div className="grow">
              <h3>清除示例</h3>
              <p>
                移除未经修改的示例项目、成员、任务、文档与动态。保留新增或编辑过的记录，解除已移除的关联。
              </p>
            </div>
            <button
              disabled={busy}
              className="btn error"
              onClick={() =>
                ask(
                  '确定清除未修改的示例数据？示例项目与成员相关的分工会解除，此操作无法撤销。',
                  () => {
                    mutate({ op: 'clear' }, '示例数据已清除')
                  },
                  '清除示例',
                )
              }
            >
              清除示例数据
            </button>
          </div>
        </section>
      )}
    </div>
  )
}
