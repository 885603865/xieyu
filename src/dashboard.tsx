'use client'
import { useState } from 'react'
import {
  Plus,
  SlidersHorizontal,
  Check,
  Sun,
  Moon,
  ChevronRight,
  Clock,
  FilePlus,
} from 'lucide-react'
import {
  type Task,
  relative,
  offset,
  weekday,
  progress,
  dayLabel,
  dateOf,
  newest,
  dateLabel,
  dueOrder,
  priorities,
} from './data'
import {
  useHub,
  Avatar,
  Pin,
  Head,
  Menu,
  Priority,
  FileIcon,
  ProjectIcon,
  Due,
  Tag,
  Complete,
  ActivityList,
  Empty,
  colors,
  PillTabs,
} from './ui'

function intro(time: number) {
  const hour = new Date(time + 28800000).getUTCHours()
  return hour < 6 || hour >= 18 ? '晚上好' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : '下午好'
}
export function Dashboard() {
  const { now, today, me, tasks, projects, docs, state, move, open, person, show } = useHub()
  const mine = tasks.filter((t) => t.assignee === me.id)
  const pending = mine.filter((t) => t.status !== '已完成').sort(dueOrder)
  const due = pending.filter((t) => t.due === today)
  const done = mine
    .filter((t) => t.status === '已完成')
    .sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0))
  const week = done.filter((t) => dateOf(t.doneAt || 0) >= offset(today, -weekday(today)))
  const current = projects.filter((p) => p.status === '进行中').sort(newest)
  const recent = docs.filter((d) => d.type !== 'folder').sort(newest)
  const [tab, choose] = useState('pending')
  const [filter, setFilter] = useState('')
  const list = (tab === 'today' ? due : tab === 'done' ? done : pending).filter(
    (t) => !filter || t.priority === filter,
  )
  const metrics = [
    ['待办任务', pending.length, () => move('tasks')],
    ['今日到期', due.length, () => move('tasks', { tab: 'today' })],
    ['进行中项目', current.length, () => move('projects', { tab: '进行中' })],
    ['本周完成', week.length, () => move('tasks', { tab: 'week' })],
  ] as const
  return (
    <div className="dashboard">
      <section className="hero">
        <div className="hello">
          <h1>
            {intro(now)}，<span className="ellipsis">{me.name}</span>
          </h1>
          {intro(now) === '晚上好' ? (
            <Moon size={24} color="#e6a12e" fill="#ffcd57" strokeWidth={1.6} />
          ) : (
            <Sun size={25} color="#f4a92b" fill="#ffca4f" strokeWidth={2.1} />
          )}
          <span className="todaylabel">
            {Number(today.slice(0, 4))}年{dateLabel(today)}
            <span>星期{'一二三四五六日'[weekday(today)]}</span>
          </span>
        </div>
        <div className="stats">
          {metrics.map(([label, n, action]) => (
            <button key={label} onClick={action}>
              <strong>{n}</strong>
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>
      <div className="dashgrid">
        <section className="card mine">
          <Head title="我的任务" more={() => move('tasks', { tab })}>
            <button
              className="icon tiny"
              aria-label="新建任务"
              title="新建任务"
              onClick={() => show({ type: 'task' })}
            >
              <Plus size={19} />
            </button>
            <span className="divider" />
          </Head>
          <div className="tabsrow">
            <PillTabs
              tabs={[
                ['pending', '待办', pending.length],
                ['today', '今日到期', due.length],
                ['done', '已完成'],
              ]}
              value={tab}
              set={choose}
            />
            <Menu
              label="按优先级筛选"
              trigger={
                <>
                  <SlidersHorizontal size={15} />
                  {filter ? filter + '优先级' : '筛选'}
                </>
              }
              cls={'plain filterbtn' + (filter ? ' accent' : '')}
            >
              {['', ...priorities].map((p) => (
                <button key={p} onClick={() => setFilter(p)}>
                  {p ? (p === '无' ? '无优先级' : p + '优先级') : '所有优先级'}
                  {filter === p && <Check size={15} />}
                </button>
              ))}
            </Menu>
          </div>
          <div className="quicktasks">
            {list.slice(0, 5).map((t) => (
              <QuickTask task={t} key={t.id} />
            ))}
            {!list.length && (
              <Empty>
                {filter
                  ? '没有符合条件的任务'
                  : tab === 'today'
                    ? '今天到期的任务都处理好了'
                    : '暂无任务'}
                <button
                  className="textbutton"
                  onClick={() => (filter ? setFilter('') : show({ type: 'task' }))}
                >
                  {filter ? '清除筛选' : '新建任务'}
                </button>
              </Empty>
            )}
          </div>
        </section>
        <section className="card progs">
          <Head title="项目进展" more={() => move('projects')} />
          <div className="proglist">
            {current.slice(0, 4).map((p) => {
              const { done, count, pc } = progress(tasks, p.id)
              return (
                <button
                  className="prog"
                  key={p.id}
                  onClick={() => open(p)}
                  style={colors(p.color)}
                  title={p.name + ' · 已完成 ' + done + ' / ' + count + ' 项任务'}
                >
                  <ProjectIcon color={p.color} />
                  <div className="progcontent">
                    <div className="spread">
                      <span className="ellipsis">{p.name}</span>
                      <b>{pc}%</b>
                    </div>
                    <div className="meter">
                      <i style={{ width: pc + '%' }} />
                    </div>
                  </div>
                </button>
              )
            })}
            {!current.length && (
              <Empty
                action={
                  <button onClick={() => show({ type: 'project' })} className="textbutton">
                    新建项目
                  </button>
                }
              >
                暂无进行中的项目
              </Empty>
            )}
          </div>
        </section>
        <section className="card recents">
          <Head title="最近文档" more={() => move('docs')} />
          <div className="recentlist">
            {recent.slice(0, 5).map((d) => (
              <button key={d.id} className="recent" onClick={() => open(d)}>
                <FileIcon doc={d} />
                <span className="ellipsis">{d.name}</span>
                <span className="row who">
                  <Avatar member={person(d.editor)} size={23} />
                  <span className="ellipsis">{person(d.editor)?.name || '原成员'}</span>
                </span>
                <small>{relative(d.at, now)}</small>
              </button>
            ))}
            {!recent.length && (
              <Empty
                action={
                  <button className="textbutton" onClick={() => show({ type: 'note' })}>
                    新建文档
                  </button>
                }
              >
                暂无共享文档
              </Empty>
            )}
          </div>
        </section>
        <section className="card events">
          <Head title="团队动态" more={() => move('activity')} />
          <ActivityList compact list={state.activity.slice(0, 4)} />
        </section>
      </div>
    </div>
  )
}
function QuickTask({ task: t }: { task: Task }) {
  const { open, project } = useHub()
  const p = project(t.project)
  return (
    <div className={'quicktask' + (t.status === '已完成' ? ' finished' : '')}>
      <Complete task={t} />
      <button className="tasklabel" onClick={() => open(t)}>
        <span className="ellipsis">{t.name}</span>
        <Priority value={t.priority} />
      </button>
      <button className="tagspot" onClick={() => open(p || t)}>
        <Tag p={p} />
      </button>
      <button className="duespot" onClick={() => open(t)}>
        <Due task={t} />
      </button>
    </div>
  )
}
