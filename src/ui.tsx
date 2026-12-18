'use client'
import React, { useContext, createContext, useEffect, useRef, useState } from 'react'
import {
  Layers,
  Smartphone,
  PenTool,
  ChartNoAxesCombined,
  Globe2,
  Boxes,
  Rocket,
  Code2,
  Check,
  X,
  CalendarDays,
  Folder,
  ChevronDown,
  Search,
  FileText,
  ChevronRight,
  Link2,
  Flag,
  CheckCheck,
  ClipboardCheck,
  FilePlus,
  FolderPlus,
  Upload,
  UserPlus,
  Plus,
  Inbox,
  Star,
  CheckSquare,
  Users,
  Calendar,
  LayoutDashboard,
  FolderKanban,
  Files,
} from 'lucide-react'
import {
  type Task,
  type Doc,
  type Entry,
  type Member,
  type Project,
  type Activity,
  type Snapshot,
  group,
  dayLabel,
  sizeLabel,
  relative,
  dateOf,
} from './data'
export type View =
  | 'home'
  | 'tasks'
  | 'projects'
  | 'docs'
  | 'calendar'
  | 'members'
  | 'settings'
  | 'activity'
export type Modal = {
  type:
    | 'password'
    | 'task'
    | 'project'
    | 'doc'
    | 'note'
    | 'folder'
    | 'file'
    | 'upload'
    | 'member'
    | 'search'
    | 'help'
    | 'alerts'
    | 'viewMember'
    | 'new'
    | 'activity'
    | 'profile'
  id?: string
  project?: string
  parent?: string
  due?: string
  status?: Task['status']
  member?: string
}
export type Scope = { tab?: string; project?: string; member?: string; day?: string; doc?: string }
export type Change = { op: string; id?: string; rev?: number; data?: unknown }
export type Result = Snapshot & { target: string; warning: string }
export type Hub = ReturnType<typeof group> & {
  state: Snapshot
  me: Member
  today: string
  now: number
  view: View
  scope: Scope
  modal: Modal | null
  busy: boolean
  move: (v: View, q?: Scope) => void
  open: (entry?: Entry) => void
  show: (m: Modal | null, force?: boolean) => void
  mutate: (change: Change, notice?: string, file?: File) => Promise<Result | undefined>
  notice: (message: string) => void
  ask: (message: string, fn: () => void, button?: string) => void
  dirty: (v: boolean) => void
  copy: (id?: string) => void
  find: (id: string) => Entry | undefined
  person: (id: string) => Member | undefined
  project: (id: string) => Project | undefined
}
export const Context = createContext<Hub | null>(null)
export function useHub() {
  return useContext(Context)!
}
export const nav = [
  ['home', '工作台', LayoutDashboard],
  ['tasks', '我的任务', CheckSquare],
  ['projects', '项目管理', FolderKanban],
  ['calendar', '团队日历', Calendar],
  ['docs', '共享文档', Files],
  ['members', '团队成员', Users],
] as const
export const projectIcons = [
  Layers,
  Smartphone,
  PenTool,
  ChartNoAxesCombined,
  Globe2,
  Boxes,
  Rocket,
  Code2,
]
const colorData = [
  ['#7161ee', '#f0edff', '#6a52df'],
  ['#458ef6', '#eaf3ff', '#2975dd'],
  ['#fb9956', '#fff2e5', '#d3752e'],
  ['#22baa1', '#e3f8f3', '#0d927e'],
  ['#ee7299', '#ffebf2', '#cd4f7f'],
  ['#42b6ce', '#def6fd', '#19839c'],
  ['#8970d8', '#f2ecfe', '#7950c7'],
  ['#e66e60', '#ffebe8', '#cf473a'],
]
export const colors = (n: number) => {
  const [c, b, t] = colorData[n] || colorData[0]
  return { '--c': c, '--pale': b, '--ink': t } as React.CSSProperties
}
export function ProjectIcon({
  color = 0,
  small = false,
  large = false,
}: {
  color: number
  small?: boolean
  large?: boolean
}) {
  const Icon = projectIcons[color] || Layers
  return (
    <span className={'picon' + (small ? ' sm' : '') + (large ? ' lg' : '')} style={colors(color)}>
      <Icon size={small ? 15 : large ? 24 : 20} strokeWidth={small ? 2.2 : 2} />
    </span>
  )
}
export function Tag({ p }: { p?: Project }) {
  return (
    <span className={'ptag' + (!p ? ' no' : '')} style={p ? colors(p.color) : {}} title={p?.name}>
      {p?.name || '未关联项目'}
    </span>
  )
}
export function Avatar({
  member,
  size = 32,
  index,
}: {
  member?: Member
  size?: number
  index?: number
}) {
  const n = index ?? member?.avatar ?? -1
  if (n < 0)
    return (
      <span className="avatar ghost" style={{ width: size, height: size }}>
        <Users size={size * 0.54} />
      </span>
    )
  const bg = [
    '#dcd9ff',
    '#ffdfce',
    '#c7e9ff',
    '#ffe1ea',
    '#c2eee4',
    '#fce7bd',
    '#dedef6',
    '#f3d7ff',
  ][n]
  const shirt = [
    '#7165df',
    '#e87e57',
    '#477ac1',
    '#f08cac',
    '#138f88',
    '#c97238',
    '#544986',
    '#a453c4',
  ][n]
  const skin = [
    '#ffdbb4',
    '#ffd9b5',
    '#f6c094',
    '#ffdbb4',
    '#e9ae80',
    '#f9c38f',
    '#ffcbac',
    '#ffceaa',
  ][n]
  const hair = [
    '#302842',
    '#633931',
    '#28283c',
    '#322034',
    '#392336',
    '#543627',
    '#3e315a',
    '#6a3528',
  ][n]
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, background: bg }}
      title={member?.name}
    >
      <svg viewBox="0 0 48 48" aria-hidden="true">
        {n % 2 === 1 && (
          <path d="M11 34Q6 31 10 18Q10 5 23 5Q37 3 39 21L41 34Q36 42 11 34" fill={hair} />
        )}
        <path d="M4 49q1-14 20-14t20 14" fill={shirt} />
        <path d="M19 31h10v6q-4 7-10 0" fill={skin} />
        <path d="M19 32h10l-10 5Z" fill="#ad6b4f" opacity=".5" />
        <circle cx="12" cy="24" r="3.5" fill={skin} />
        <circle cx="36" cy="24" r="3.5" fill={skin} />
        <rect x="12" y="10" width="24" height="25.5" rx="11.6" fill={skin} />
        {n % 2 === 0 ? (
          <path
            d={
              n === 2 || n === 6
                ? 'M12 23Q7 15 10 12Q10 7 15 8Q18 3 22 6Q31 2 35 10Q40 12 36 23L33 16Q20 20 15 16Z'
                : 'M12 24Q7 16 11 11Q8 10 11 7Q16 10 21 6Q30 1 34 9Q40 9 36 23L33 15Q26 19 17 14Q15 20 12 24'
            }
            fill={hair}
          />
        ) : (
          <path
            d={
              n === 1 || n === 5
                ? 'M11 29Q5 9 20 6Q30 2 36 13L38 31Q32 26 30 14Q26 20 15 19Z'
                : 'M11 27Q7 7 23 5Q39 4 37 29L31 16L24 17L23 13L21 18H15Z'
            }
            fill={hair}
          />
        )}
        <g fill="#332239">
          <ellipse cx="19" cy="23" rx="1.2" ry="1.55" />
          <ellipse cx="29" cy="23" rx="1.2" ry="1.55" />
        </g>
        <path
          d="M21 29q3 2.6 6 0"
          fill="none"
          stroke="#8d503e"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
        <g fill="#ee9777" opacity=".6">
          <ellipse cx="16" cy="27" rx="2" ry="1.1" />
          <ellipse cx="32" cy="27" rx="2" ry="1.1" />
        </g>
        {(n === 0 || n === 4 || n === 5) && (
          <g stroke={hair} fill="none" strokeWidth="1.35">
            <rect x="14.5" y="20" width="8.5" height="6.5" rx="2.7" />
            <rect x="25" y="20" width="8.5" height="6.5" rx="2.7" />
            <path d="M23 22h2" />
          </g>
        )}
        {n === 3 && <circle cx="32" cy="7" r="6.7" fill={hair} />}
      </svg>
    </span>
  )
}
export function FileIcon({ doc, size = 26 }: { doc: Doc; size?: number }) {
  if (doc.type === 'folder')
    return <Folder color="#efae42" fill="#ffcb65" size={size} strokeWidth={1.5} />
  const ext = doc.ext || ''
  const type =
    doc.type === 'note'
      ? doc.project === 'p1'
        ? 'list'
        : doc.project === 'p2'
          ? 'design'
          : 'note'
      : /xls|csv/.test(ext)
        ? 'list'
        : /ppt/.test(ext)
          ? 'design'
          : ext === 'pdf'
            ? 'pdf'
            : /jpg|jpeg|png|gif|webp/.test(ext)
              ? 'image'
              : 'file'
  const color = {
    list: '#21b886',
    note: '#538ff5',
    design: '#fb9858',
    pdf: '#ed5f63',
    image: '#9770ee',
    file: '#7e87a6',
  }[type]
  return (
    <svg
      style={{ flexShrink: 0 }}
      width={size}
      height={size}
      viewBox="0 0 26 26"
      fill="none"
      aria-hidden="true"
    >
      <path d="M4 4q0-2.5 2.5-2.5h9L22 8v14q0 2.5-2.5 2.5h-13Q4 24.5 4 22Z" fill={color} />
      <path d="M15.5 1.5V6q0 2 2 2H22" fill="white" opacity=".64" />
      {type === 'list' ? (
        <path d="M8 11h10v8H8zM8 15h10m-6-4v8" stroke="white" strokeWidth="1.4" />
      ) : type === 'design' ? (
        <path fill="white" d="M12 10a5 5 0 1 0 6 6h-6zm1.5-.8v5.3h5.3q0-5.3-5.3-5.3" />
      ) : type === 'image' ? (
        <path d="m7 18 4-5 3 3 2-2 3 4Z" fill="white" />
      ) : (
        <path
          d="M8.5 11H17m-8.5 4H17m-8.5 4H14"
          stroke="white"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
    </svg>
  )
}
export function Empty({
  children,
  action,
}: {
  children: React.ReactNode
  action?: React.ReactNode
}) {
  return (
    <div className="empty">
      <Inbox size={32} strokeWidth={1.5} />
      <div>{children}</div>
      {action}
    </div>
  )
}
export function SearchBox({
  value,
  set,
  placeholder = '搜索',
  autoFocus = false,
}: {
  value: string
  set: (s: string) => void
  placeholder?: string
  autoFocus?: boolean
}) {
  return (
    <div className="searchbox">
      <Search size={17} />
      <input
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => set(e.target.value)}
      />
      {value && (
        <button className="icon tiny" onClick={() => set('')} aria-label="清除搜索">
          <X size={15} />
        </button>
      )}
    </div>
  )
}
export function PillTabs({
  tabs,
  value,
  set,
}: {
  tabs: (readonly [string, string, number?])[]
  value: string
  set: (v: string) => void
}) {
  return (
    <div className="tabs">
      {tabs.map(([k, t, count]) => (
        <button key={k} className={value === k ? 'active' : ''} onClick={() => set(k)}>
          {t}
          {count !== undefined && <span>{count}</span>}
        </button>
      ))}
    </div>
  )
}
export function Head({
  title,
  children,
  more,
  link = '查看全部',
}: {
  title: React.ReactNode
  children?: React.ReactNode
  more?: () => void
  link?: string
}) {
  return (
    <div className="cardhead">
      <h2>{title}</h2>
      <div className="row tools">
        {children}
        {more && (
          <button className="plain more" onClick={more}>
            {link}
            <ChevronRight size={15} />
          </button>
        )}
      </div>
    </div>
  )
}
export function Menu({
  label,
  trigger,
  children,
  cls = '',
  side = 'right',
}: {
  label: string
  trigger: React.ReactNode
  children: React.ReactNode
  cls?: string
  side?: string
}) {
  const [on, set] = useState(false),
    r = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!on) return
    function close(e: Event) {
      if (!r.current?.contains(e.target as Node)) set(false)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.stopPropagation()
        set(false)
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape, true)
    }
  }, [on])
  return (
    <div className="menuwrap" ref={r}>
      <button
        className={cls}
        title={label}
        aria-label={label}
        aria-expanded={on}
        onClick={() => set(!on)}
      >
        {trigger}
      </button>
      {on && (
        <div onClick={() => set(false)} className={'menu ' + side}>
          {children}
        </div>
      )}
    </div>
  )
}
export function NewMenu({ project = '' }: { project?: string }) {
  const { show, scope, view, find } = useHub()
  const parent = view === 'docs' ? scope.doc : ''
  const p = project || (parent ? (find(parent) as Doc)?.project : '') || ''
  return (
    <Menu
      cls="btn primary newbutton"
      label="新建"
      trigger={
        <>
          <Plus size={18} />
          新建
          <ChevronDown size={14} />
        </>
      }
    >
      <button onClick={() => show({ type: 'task', project: p })}>
        <CheckSquare />
        新建任务
      </button>
      <button onClick={() => show({ type: 'project' })}>
        <FolderPlus />
        新建项目
      </button>
      <button onClick={() => show({ type: 'note', project: p, parent })}>
        <FilePlus />
        新建文档
      </button>
      <button onClick={() => show({ type: 'upload', project: p, parent })}>
        <Upload />
        上传文件
      </button>
    </Menu>
  )
}
export function Priority({ value, label = false }: { value: Task['priority']; label?: boolean }) {
  const color = { 高: '#f16b66', 中: '#efa346', 低: '#5895f9', 无: '#9ea5b4' }[value]
  return value === '无' && !label ? null : (
    <span
      className="priority"
      style={{ color }}
      title={value === '无' ? '无优先级' : value + '优先级'}
    >
      <Flag size={14} strokeWidth={1.8} fill={color} />
      {label && value}
    </span>
  )
}
export function Due({ task }: { task: Task }) {
  const { today } = useHub()
  const active = task.status !== '已完成'
  return (
    <span
      className={'due' + (task.due && task.due <= today && active ? ' hot' : '')}
      title={task.due || '未设置截止日期'}
    >
      <CalendarDays size={15} />
      {task.due ? dayLabel(task.due, today) : '未设置'}
    </span>
  )
}
export function Complete({ task }: { task: Task }) {
  const { mutate, busy } = useHub()
  const done = task.status === '已完成'
  return (
    <button
      className={'tick' + (done ? ' checked' : '')}
      aria-label={(done ? '重新打开「' : '标记完成「') + task.name + '」'}
      aria-pressed={done}
      disabled={busy}
      onClick={() =>
        mutate(
          {
            op: 'task',
            id: task.id,
            rev: task.rev,
            data: { ...task, status: done ? '待开始' : '已完成' },
          },
          done ? '已重新打开任务' : '任务已完成',
        )
      }
    >
      {<Check size={13} strokeWidth={3} />}
    </button>
  )
}
export function Pin({ entry }: { entry: Project | Doc }) {
  const { me, mutate } = useHub()
  const on = me.pins.includes(entry.id)
  return (
    <button
      className={'icon star' + (on ? ' pinned' : '')}
      aria-label={on ? '取消星标' : '添加星标'}
      title={on ? '取消星标' : '添加星标'}
      onClick={() => mutate({ op: 'pin', id: entry.id }, on ? '已取消星标' : '已添加星标')}
    >
      <Star size={17} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}
export function ActivityList({ list, compact = false }: { list: Activity[]; compact?: boolean }) {
  const { person, find, open, now } = useHub()
  if (!list.length) return <Empty>暂无团队动态</Empty>
  return (
    <div className={'feed' + (compact ? ' compact' : '')}>
      {list.map((event) => {
        const member = person(event.actor),
          item = find(event.target)
        return (
          <button className="eventrow" key={event.seq} disabled={!item} onClick={() => open(item)}>
            <Avatar member={member} size={compact ? 32 : 37} />
            <span className="eventcopy">
              <span>
                <b>{member?.name || '原成员'}</b> {event.action}
              </span>
              <span className="eventtarget">{event.title}</span>
            </span>
            <small title={dateOf(event.time)}>{relative(event.time, now)}</small>
          </button>
        )
      })}
    </div>
  )
}
