'use client'
import React, { useState } from 'react'
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  LayoutGrid,
  Columns3,
  List,
  CalendarDays,
  MessageSquare,
  Link2,
  Pencil,
  ArrowLeft,
  Users,
  Upload,
  FilePlus,
  UserPlus,
  Copy,
  Check,
  Flag,
  Star,
  Archive,
  Trash2,
  FolderKanban,
} from 'lucide-react'
import {
  type Project,
  type Member,
  type Task,
  type Activity,
  dateOf,
  dateLabel,
  dayLabel,
  dueOrder,
  weekday,
  offset,
  newest,
  priorities,
  statusNames,
  progress,
  projectStates,
} from './data'
import {
  useHub,
  Head,
  Empty,
  Pin,
  Priority,
  ProjectIcon,
  Tag,
  Due,
  Complete,
  Avatar,
  ActivityList,
  Menu,
  PillTabs,
  SearchBox,
  colors,
} from './ui'
import { DocumentRows } from './documents'

export function ProjectSelect({
  value,
  set,
  all = '全部项目',
  disabled = false,
}: {
  value: string
  set: (s: string) => void
  all?: string
  disabled?: boolean
}) {
  const { projects } = useHub()
  return (
    <select
      disabled={disabled}
      value={value}
      onChange={(e) => set(e.target.value)}
      aria-label="项目"
    >
      <option value="">{all}</option>
      {projects.sort(newest).map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
          {p.status === '已归档' ? '（已归档）' : ''}
        </option>
      ))}
    </select>
  )
}
export function MemberSelect({
  value,
  set,
  all = '全部成员',
}: {
  value: string
  set: (s: string) => void
  all?: string
}) {
  const { members } = useHub()
  return (
    <select value={value} onChange={(e) => set(e.target.value)} aria-label="成员">
      <option value="">{all}</option>
      {members
        .filter((m) => !m.disabled || m.id === value)
        .map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
            {m.disabled ? '（已停用）' : ''}
          </option>
        ))}
    </select>
  )
}
function Toolbar({
  title,
  children,
  hint,
}: {
  title: string
  children?: React.ReactNode
  hint?: string
}) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        {hint && <p>{hint}</p>}
      </div>
      <div className="row tools wrap">{children}</div>
    </div>
  )
}
function Switch({
  options,
  mode,
  set,
}: {
  options: [string, string, React.ElementType][]
  mode: string
  set: (s: string) => void
}) {
  return (
    <div className="modes">
      {options.map(([v, t, I]) => (
        <button
          className={mode === v ? 'sel' : ''}
          onClick={() => set(v)}
          key={v}
          title={t}
          aria-label={t}
        >
          <I size={17} />
        </button>
      ))}
    </div>
  )
}
export function Tasks() {
  const { scope, me, tasks, today, show, move } = useHub()
  const [scopeMe, mine] = useState(!scope.member || scope.member === me.id)
  const [who, change] = useState(scope.member || me.id),
    [p, select] = useState(scope.project || ''),
    [tab, set] = useState(scope.tab || 'pending')
  const [q, search] = useState(''),
    [priority, setPrio] = useState(''),
    [mode, switchTo] = useState('list')
  const base = tasks.filter(
    (t) =>
      (!who || t.assignee === who) &&
      (!p || p === t.project) &&
      (!priority || t.priority === priority) &&
      (t.name + t.desc).toLowerCase().includes(q.toLowerCase()),
  )
  const pending = base.filter((t) => t.status !== '已完成')
  const due = pending.filter((t) => t.due === today)
  const late = pending.filter((t) => t.due && t.due < today)
  const done = base.filter((t) => t.status === '已完成')
  const week = done.filter((t) => dateOf(t.doneAt || 0) >= offset(today, -weekday(today)))
  const shown =
    ({ pending, today: due, late, done, week, all: base } as Record<string, Task[]>)[tab] || base
  return (
    <div className="stack">
      <Toolbar title={scopeMe ? '我的任务' : '团队任务'}>
        <button
          className="btn"
          onClick={() => {
            mine(!scopeMe)
            change(scopeMe ? '' : me.id)
          }}
        >
          {scopeMe ? '查看团队任务' : '只看我的任务'}
        </button>
        <button
          className="btn primary"
          onClick={() => show({ type: 'task', project: p, member: who || me.id })}
        >
          <Plus />
          新建任务
        </button>
      </Toolbar>
      <section className="card tablecard">
        <div className="tabsrow">
          <PillTabs
            value={tab}
            set={set}
            tabs={[
              ['pending', '待办', pending.length],
              ['today', '今日到期', due.length],
              ['late', '已逾期', late.length],
              ['done', '已完成', done.length],
              ['week', '本周完成'],
              ['all', '全部'],
            ]}
          />
        </div>
        <div className="filterrow">
          <SearchBox placeholder="搜索任务" value={q} set={search} />
          <ProjectSelect value={p} set={select} />
          {!scopeMe && <MemberSelect value={who} set={change} />}
          <select value={priority} onChange={(e) => setPrio(e.target.value)} aria-label="优先级">
            <option value="">所有优先级</option>
            {priorities.map((i) => (
              <option key={i} value={i}>
                {i === '无' ? '无优先级' : i + '优先级'}
              </option>
            ))}
          </select>
          <div className="grow" />
          <Switch
            options={[
              ['list', '列表', List],
              ['board', '看板', Columns3],
            ]}
            mode={mode}
            set={switchTo}
          />
        </div>
        {mode === 'board' ? (
          <Board tasks={shown} project={p} who={who} />
        ) : (
          <TaskList tasks={shown.sort(tab === 'done' || tab === 'week' ? newest : dueOrder)} />
        )}
      </section>
    </div>
  )
}
export function TaskList({ tasks }: { tasks: Task[] }) {
  const { person, open, project, show } = useHub()
  return tasks.length ? (
    <div className="tasktable">
      <div className="tr th">
        <span>任务名称</span>
        <span>所属项目</span>
        <span>负责人</span>
        <span>状态</span>
        <span>截止日期</span>
      </div>
      {tasks.map((t) => (
        <div className={'tr' + (t.status === '已完成' ? ' finished' : '')} key={t.id}>
          <div className="row">
            <Complete task={t} />
            <button className="tasklabel" onClick={() => open(t)}>
              <span className="ellipsis">{t.name}</span>
              <Priority value={t.priority} />
            </button>
          </div>
          <button className="tagspot" onClick={() => open(project(t.project) || t)}>
            <Tag p={project(t.project)} />
          </button>
          <button className="row who" onClick={() => open(person(t.assignee) || t)}>
            <Avatar member={person(t.assignee)} size={24} />
            <span className="ellipsis">{person(t.assignee)?.name || '未分配'}</span>
          </button>
          <Status task={t} />
          <button className="duespot" onClick={() => open(t)}>
            <Due task={t} />
          </button>
        </div>
      ))}
    </div>
  ) : (
    <Empty>暂无符合条件的任务</Empty>
  )
}
function Status({ task: t }: { task: Task }) {
  const { mutate } = useHub()
  return (
    <Menu
      side="left"
      cls={'status s' + statusNames.indexOf(t.status)}
      label="修改任务状态"
      trigger={t.status}
    >
      {statusNames.map((s) => (
        <button
          key={s}
          onClick={() => {
            if (s !== t.status)
              mutate(
                { op: 'task', id: t.id, rev: t.rev, data: { ...t, status: s } },
                '已更新任务状态',
              )
          }}
        >
          {s}
          {s === t.status && <Check size={15} />}
        </button>
      ))}
    </Menu>
  )
}
function Board({ tasks, project, who }: { tasks: Task[]; project?: string; who?: string }) {
  const { show, open, person, mutate, comments } = useHub()
  const [drag, setDrag] = useState(''),
    [over, hover] = useState('')
  function drop(status: Task['status']) {
    const t = tasks.find((t) => t.id === drag)
    setDrag('')
    hover('')
    if (t && t.status !== status)
      mutate({ op: 'task', id: t.id, rev: t.rev, data: { ...t, status } }, '已移至' + status)
  }
  return (
    <div className="board">
      {statusNames.map((s, i) => {
        const list = tasks.filter((t) => t.status === s).sort(i === 2 ? newest : dueOrder)
        return (
          <section
            key={s}
            className={'lane s' + i + (drag && over === s ? ' over' : '')}
            onDragOver={(e) => {
              e.preventDefault()
              hover(s)
            }}
            onDrop={(e) => {
              e.preventDefault()
              drop(s)
            }}
          >
            <div className="spread">
              <h3>
                <i />
                {s} <span className="muted">{list.length}</span>
              </h3>
              <button
                className="icon tiny"
                title={'添加' + s + '任务'}
                onClick={() => show({ type: 'task', project, status: s, member: who })}
              >
                <Plus size={18} />
              </button>
            </div>
            {list.map((t) => {
              const c = comments.filter((m) => m.target === t.id).length
              return (
                <article
                  className={'tile' + (drag === t.id ? ' dragging' : '')}
                  key={t.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData('text/plain', t.id)
                    setDrag(t.id)
                  }}
                  onDragEnd={() => {
                    setDrag('')
                    hover('')
                  }}
                >
                  <div className="row">
                    <Complete task={t} />
                    <button className="tilename" onClick={() => open(t)}>
                      {t.name}
                    </button>
                    <Priority value={t.priority} />
                  </div>
                  <button className="row tilefoot" onClick={() => open(t)}>
                    <Due task={t} />
                    <div className="grow" />
                    {c > 0 && (
                      <span className="row">
                        <MessageSquare size={13} />
                        {c}
                      </span>
                    )}
                    <Avatar member={person(t.assignee)} size={25} />
                  </button>
                </article>
              )
            })}
            <button
              className="addinline"
              onClick={() => show({ type: 'task', project, status: s, member: who })}
            >
              <Plus size={16} />
              添加任务
            </button>
          </section>
        )
      })}
    </div>
  )
}
export function ProjectPage() {
  const { projects, scope, project, person, tasks, me, open, show, move } = useHub()
  const [q, set] = useState(''),
    [tab, select] = useState(scope.tab || '全部'),
    [mode, switchTo] = useState('cards')
  const p = project(scope.project || '')
  if (p) return <ProjectView p={p} />
  const list = projects
    .filter(
      (p) =>
        (tab === '全部'
          ? p.status !== '已归档'
          : tab === '星标'
            ? me.pins.includes(p.id)
            : p.status === tab) && p.name.toLowerCase().includes(q.toLowerCase()),
    )
    .sort(newest)
  return (
    <div className="stack">
      <Toolbar title="项目管理">
        <SearchBox value={q} set={set} placeholder="搜索项目" />
        <button className="btn primary" onClick={() => show({ type: 'project' })}>
          <Plus />
          新建项目
        </button>
      </Toolbar>
      <div className="tabsrow standalone">
        <PillTabs
          tabs={['全部', ...projectStates, '星标'].map((i) => [i, i])}
          value={tab}
          set={select}
        />
        <Switch
          mode={mode}
          set={switchTo}
          options={[
            ['cards', '卡片', LayoutGrid],
            ['list', '列表', List],
          ]}
        />
      </div>
      <div className={mode === 'cards' ? 'projectgrid' : 'projectgrid lineview'}>
        {list.map((p) => {
          const { pc, count, done } = progress(tasks, p.id)
          const team = [
            ...new Set([p.lead, ...tasks.filter((t) => t.project === p.id).map((t) => t.assignee)]),
          ].filter(Boolean)
          return (
            <article className="card projectcard" style={colors(p.color)} key={p.id}>
              <div className="spread">
                <button className="row" onClick={() => open(p)}>
                  <ProjectIcon large color={p.color} />
                  <h2 className="ellipsis">{p.name}</h2>
                </button>
                <Pin entry={p} />
              </div>
              <button className="pinfo" onClick={() => open(p)}>
                <p className="ellipsis">{p.desc || '暂无项目描述'}</p>
                <div className="spread">
                  <span>
                    {p.status} · {done} / {count} 项任务
                  </span>
                  <b>{pc}%</b>
                </div>
                <div className="meter">
                  <i style={{ width: pc + '%' }} />
                </div>
              </button>
              <button className="spread pfoot" onClick={() => open(p)}>
                <span className="avatars">
                  {team.slice(0, 5).map((m) => (
                    <Avatar key={m} member={person(m)} size={28} />
                  ))}
                </span>
                <span className="row muted">
                  <CalendarDays size={15} />
                  {p.due ? dateLabel(p.due) + ' 截止' : '未设日期'}
                </span>
              </button>
            </article>
          )
        })}
      </div>
      {!list.length && (
        <div className="card">
          <Empty>没有符合条件的项目</Empty>
        </div>
      )}
    </div>
  )
}
function ProjectView({ p }: { p: Project }) {
  const { tasks, docs, person, move, show, copy, mutate, ask, state, me } = useHub()
  const [tab, select] = useState('board'),
    [q, set] = useState(''),
    [who, change] = useState('')
  const all = tasks.filter((t) => t.project === p.id)
  const shown = all.filter(
    (t) => (!who || t.assignee === who) && t.name.toLowerCase().includes(q.toLowerCase()),
  )
  const referenced = new Set(all.map((t) => t.doc).filter(Boolean))
  const files = docs.filter((d) => d.project === p.id || referenced.has(d.id))
  const { done, count, pc } = progress(tasks, p.id)
  const targets = [p, ...all, ...files].map((t) => t.id)
  return (
    <div className="stack">
      <button className="plain back" onClick={() => move('projects')}>
        <ChevronLeft size={16} />
        所有项目
      </button>
      <section className="card pd" style={colors(p.color)}>
        <div className="spread wrap">
          <div className="row">
            <ProjectIcon large color={p.color} />
            <h1>{p.name}</h1>
            <Pin entry={p} />
          </div>
          <div className="row tools">
            <button className="btn" onClick={() => copy(p.id)}>
              <Link2 />
              复制链接
            </button>
            <button className="btn" onClick={() => show({ type: 'project', id: p.id })}>
              <Pencil />
              编辑项目
            </button>
            <Menu label="更多项目操作" cls="icon" trigger={<MoreHorizontal size={20} />}>
              <button
                onClick={() =>
                  mutate(
                    {
                      op: 'project',
                      id: p.id,
                      rev: p.rev,
                      data: { ...p, status: p.status === '已归档' ? '进行中' : '已归档' },
                    },
                    '项目已更新',
                  )
                }
              >
                <Archive />
                {p.status === '已归档' ? '恢复项目' : '归档项目'}
              </button>
              {(me.admin || me.id === p.lead) && (
                <button
                  className="error"
                  onClick={() =>
                    ask(
                      '确定删除此项目吗？相关任务和文档会保留，并解除与该项目的关联。',
                      async () => {
                        if (await mutate({ op: 'remove', id: p.id, rev: p.rev }, '已删除项目'))
                          move('projects')
                      },
                      '删除',
                    )
                  }
                >
                  <Trash2 />
                  删除项目
                </button>
              )}
            </Menu>
          </div>
        </div>
        {p.desc && <p>{p.desc}</p>}
        <div className="pdmeta">
          <span className="row">
            <Avatar member={person(p.lead)} size={24} />
            {person(p.lead)?.name || '未分配'}
          </span>
          <span className="row">
            <CalendarDays size={16} />
            {p.due || '未设日期'}
          </span>
          <span>{p.status}</span>
          <div className="grow" />
          <div className="row pdprog">
            {done}/{count} 项任务
            <div className="meter">
              <i style={{ width: pc + '%' }} />
            </div>
            <b>{pc}%</b>
          </div>
        </div>
      </section>
      <div className="tabsrow standalone">
        <PillTabs
          tabs={[
            ['board', '任务看板'],
            ['list', '任务列表'],
            ['docs', '项目文档', files.length],
            ['activity', '项目动态'],
          ]}
          value={tab}
          set={select}
        />
      </div>
      {tab === 'board' || tab === 'list' ? (
        <>
          <div className="row wrap">
            <SearchBox value={q} set={set} placeholder="搜索项目任务" />
            <MemberSelect value={who} set={change} />
            <div className="grow" />
            <button
              className="btn primary"
              onClick={() => show({ type: 'task', project: p.id, member: who })}
            >
              <Plus />
              新建任务
            </button>
          </div>
          {tab === 'board' ? (
            <Board tasks={shown} project={p.id} who={who} />
          ) : (
            <div className="card tablecard pad">
              <TaskList tasks={shown.sort(dueOrder)} />
            </div>
          )}
        </>
      ) : tab === 'docs' ? (
        <div className="card tablecard">
          <Head title="项目文档">
            <button className="btn" onClick={() => show({ type: 'upload', project: p.id })}>
              <Upload />
              上传
            </button>
            <button className="btn primary" onClick={() => show({ type: 'note', project: p.id })}>
              <Plus />
              新建文档
            </button>
          </Head>
          <DocumentRows docs={files.sort(newest)} />
        </div>
      ) : (
        <div className="card pad">
          <ActivityList list={state.activity.filter((e) => targets.includes(e.target))} />
        </div>
      )}
    </div>
  )
}
export function CalendarView() {
  const { tasks, today, me, show } = useHub()
  const [selected, select] = useState(today),
    [who, change] = useState(''),
    [p, setP] = useState('')
  const first = selected.slice(0, 7) + '-01',
    start = offset(first, -weekday(first))
  const last = offset(offset(first, 32).slice(0, 7) + '-01', -1)
  const days = Array.from(
    { length: Math.ceil((weekday(first) + Number(last.slice(-2))) / 7) * 7 },
    (_, i) => offset(start, i),
  )
  const byDay = (day: string) =>
    tasks
      .filter((t) => t.due === day && (!who || t.assignee === who) && (!p || t.project === p))
      .sort(dueOrder)
  const month = (next: number) => select(offset(first, next > 0 ? 32 : -1).slice(0, 7) + '-01')
  return (
    <div className="stack">
      <Toolbar title={selected.slice(0, 4) + '年' + Number(selected.slice(5, 7)) + '月'}>
        <button aria-label="上个月" className="icon" onClick={() => month(-1)}>
          <ChevronLeft size={19} />
        </button>
        <button className="btn" onClick={() => select(today)}>
          今天
        </button>
        <button aria-label="下个月" className="icon" onClick={() => month(1)}>
          <ChevronRight size={19} />
        </button>
        <MemberSelect value={who} set={change} />
        <ProjectSelect value={p} set={setP} />
      </Toolbar>
      <section className="card calendar">
        {'一二三四五六日'.split('').map((x) => (
          <div className="weekday" key={x}>
            周{x}
          </div>
        ))}
        {days.map((d) => {
          const list = byDay(d)
          return (
            <button
              key={d}
              className={
                'day' +
                (d === selected ? ' selected' : '') +
                (d === today ? ' today' : '') +
                (d < first || d > last ? ' mutedday' : '')
              }
              onClick={() => select(d)}
            >
              <b>{Number(d.slice(-2))}</b>
              {list.slice(0, 2).map((t) => (
                <span key={t.id} className={'ellipsis event s' + statusNames.indexOf(t.status)}>
                  {t.name}
                </span>
              ))}
              {list.length > 0 && <small>{list.length} 项</small>}
              {list.length > 2 && <span className="overflow">另有 {list.length - 2} 项</span>}
            </button>
          )
        })}
      </section>
      <section className="card tablecard">
        <Head title={dateLabel(selected) + '到期的任务'}>
          <button
            className="btn primary"
            onClick={() => show({ type: 'task', due: selected, member: who || me.id, project: p })}
          >
            <Plus />
            新建任务
          </button>
        </Head>
        <TaskList tasks={byDay(selected)} />
      </section>
    </div>
  )
}
export function Members() {
  const { members, tasks, me, open, show, copy } = useHub()
  const [q, set] = useState(''),
    [tab, choose] = useState('active')
  const filtered = members
    .filter(
      (m) =>
        (tab === 'active' ? !m.disabled : m.disabled) &&
        (m.name + m.title + m.email).toLowerCase().includes(q.toLowerCase()),
    )
    .sort((a, b) => Number(b.admin) - Number(a.admin) || a.at - b.at)
  return (
    <div className="stack">
      <Toolbar title="团队成员">
        <button className="btn" onClick={() => copy()}>
          <Link2 />
          复制空间链接
        </button>
        {me.admin && (
          <button className="btn primary" onClick={() => show({ type: 'member' })}>
            <UserPlus />
            添加成员
          </button>
        )}
      </Toolbar>
      <div className="card tablecard">
        <div className="tabsrow wrap">
          <PillTabs
            tabs={[
              ['active', '成员', members.filter((m) => !m.disabled).length],
              ['disabled', '已停用'],
            ]}
            value={tab}
            set={choose}
          />
          <SearchBox value={q} set={set} placeholder="搜索成员或职务" />
        </div>
        <div className="membertable">
          <div className="tr th">
            <span>成员</span>
            <span>职务</span>
            <span>账号状态</span>
            <span>待办任务</span>
            <span>已完成</span>
          </div>
          {filtered.map((m) => {
            const list = tasks.filter((t) => t.assignee === m.id)
            const done = list.filter((t) => t.status === '已完成').length
            return (
              <button className="tr" key={m.id} onClick={() => open(m)}>
                <span className="row">
                  <Avatar member={m} size={36} />
                  <span className="ellipsis">
                    {m.name}
                    {me.id === m.id ? '（我）' : ''}
                  </span>
                </span>
                <span className="ellipsis">{m.title || '团队成员'}</span>
                <span>
                  {m.disabled
                    ? '已停用'
                    : m.admin
                      ? '管理员'
                      : m.demo
                        ? '示例成员'
                        : m.linked
                          ? '已加入'
                          : m.email
                            ? '待激活'
                            : '仅分工'}
                </span>
                <b>{list.length - done}</b>
                <span>{done}</span>
              </button>
            )
          })}
          {!filtered.length && <Empty>没有符合条件的成员</Empty>}
        </div>
      </div>
      {me.admin && (
        <p className="muted footnote">
          填写邮箱后，在成员详情中生成一次性邀请链接，单独发送给本人。仅登记姓名也可分配任务。复制空间链接不会授予访问权限。
        </p>
      )}
    </div>
  )
}
export function ActivityPage() {
  const { state, mutate, me } = useHub()
  const [who, set] = useState(''),
    [q, search] = useState('')
  return (
    <div className="stack">
      <Toolbar title="团队动态">
        <SearchBox value={q} set={search} placeholder="搜索动态" />
        <MemberSelect value={who} set={set} />
      </Toolbar>
      <div className="card pad">
        <ActivityList
          list={state.activity.filter(
            (a) => (!who || a.actor === who) && (a.title + a.action).includes(q),
          )}
        />
      </div>
    </div>
  )
}
