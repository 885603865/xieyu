export type Base = { id: string; rev: number; at: number; demo?: boolean }
export type Space = Base & { kind: 'space'; name: string }
export type Member = Base & {
  kind: 'member'
  name: string
  title: string
  email: string
  admin: boolean
  avatar: number
  account?: string
  linked?: boolean
  pins: string[]
  read: number
  disabled?: boolean
}
export type Project = Base & {
  kind: 'project'
  name: string
  desc: string
  lead: string
  due: string
  color: number
  status: '进行中' | '已完成' | '已归档'
}
export type Task = Base & {
  kind: 'task'
  name: string
  desc: string
  project: string
  due: string
  assignee: string
  priority: '高' | '中' | '低' | '无'
  status: '待开始' | '进行中' | '已完成'
  doneAt?: number
  doc: string
}
export type Doc = Base & {
  kind: 'doc'
  name: string
  type: 'note' | 'file' | 'folder'
  project: string
  parent: string
  author: string
  editor: string
  version: number
  size?: number
  storage?: 'oss' | 'local'
  ext?: string
}
export type Comment = Base & { kind: 'comment'; target: string; author: string; body: string }
export type Entry = Space | Member | Project | Task | Doc | Comment
export type Activity = {
  seq: number
  actor: string
  action: string
  target: string
  title: string
  time: number
  demo?: number
}
export type Snapshot = {
  entries: Entry[]
  activity: Activity[]
  seq: number
  me: string
  oss: boolean
}
export type Revision = { doc: string; version: number; time: number; editor: string; body: string }
export const statusNames = ['待开始', '进行中', '已完成'] as const
export const priorities = ['高', '中', '低', '无'] as const
export const projectStates = ['进行中', '已完成', '已归档'] as const
export const dateOf = (time = Date.now()) => new Date(time + 8 * 3600000).toISOString().slice(0, 10)
export const offset = (date: string, n: number) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10)
export function weekday(date: string) {
  return (new Date(date).getUTCDay() + 6) % 7
}
export const dateLabel = (d: string) =>
  d ? Number(d.slice(5, 7)) + '月' + Number(d.slice(8)) + '日' : '未设日期'
export const dayLabel = (date: string, today: string) =>
  date === today
    ? '今天'
    : date === offset(today, 1)
      ? '明天'
      : date === offset(today, -1)
        ? '昨天'
        : dateLabel(date)
export const timeLabel = (at: number) => new Date(at + 8 * 3600000).toISOString().slice(11, 16)
export function relative(at: number, now: number) {
  const delta = Math.floor((now - at) / 60000)
  return delta < 1
    ? '刚刚'
    : delta < 60
      ? delta + ' 分钟前'
      : delta < 1440
        ? Math.floor(delta / 60) + ' 小时前'
        : dayLabel(dateOf(at), dateOf(now))
}
export function sizeLabel(n = 0) {
  return n < 1024
    ? n + ' B'
    : n < 1048576
      ? (n / 1024).toFixed(1) + ' KB'
      : (n / 1048576).toFixed(1) + ' MB'
}
export function group(entries: Entry[]) {
  return {
    space: entries.find((e): e is Space => e.kind === 'space')!,
    projects: entries.filter((e): e is Project => e.kind === 'project'),
    tasks: entries.filter((e): e is Task => e.kind === 'task'),
    docs: entries.filter((e): e is Doc => e.kind === 'doc'),
    members: entries.filter((e): e is Member => e.kind === 'member'),
    comments: entries.filter((e): e is Comment => e.kind === 'comment'),
  }
}
export function progress(tasks: Task[], id: string) {
  const part = tasks.filter((t) => t.project === id)
  const done = part.filter((t) => t.status === '已完成').length
  return { done, count: part.length, pc: part.length ? Math.round((done * 100) / part.length) : 0 }
}
export const dueOrder = (a: Task, b: Task) =>
  (a.due || '9999').localeCompare(b.due || '9999') ||
  priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
  b.at - a.at
export const newest = <T extends Base>(a: T, b: T) => b.at - a.at
export const MAX_FILE = 25 * 1024 * 1024
