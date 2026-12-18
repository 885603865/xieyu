'use client'
import React, { useEffect, useState, useRef, useCallback } from 'react'
import { authRequest } from './local-account'
import {
  KeyRound,
  LogOut,
  ChevronDown,
  ChevronRight,
  PanelLeft,
  Plus,
  Bell,
  Search,
  Settings,
  Menu as Bars,
  CircleHelp,
  Check,
  Building2,
  UserRound,
  Link2,
  RefreshCw,
  X,
  CloudOff,
  Star,
} from 'lucide-react'
import { dateOf, group, type Snapshot, type Entry, type Member, type Project } from './data'
import {
  Context,
  nav,
  Avatar,
  Menu,
  NewMenu,
  ProjectIcon,
  type View,
  type Modal,
  type Scope,
  type Hub,
  type Change,
  type Result,
} from './ui'
import { Dashboard } from './dashboard'
import { ProjectPage, Tasks, CalendarView, Members, ActivityPage } from './sections'
import { Docs } from './documents'
import { Dialogs, SettingsPage } from './editors'
import { Surface } from './dialog'
type Destination = { view: View; scope: Scope }
type Question = { message: string; ok: () => void; label: string }
const titles = {
  home: '工作台',
  tasks: '我的任务',
  projects: '项目管理',
  docs: '共享文档',
  calendar: '团队日历',
  members: '团队成员',
  settings: '空间设置',
  activity: '团队动态',
}
export default function Workspace({ initial, time }: { initial: Snapshot; time: number }) {
  const [state, replace] = useState(initial),
    [now, setNow] = useState(time)
  const [{ view, scope }, go] = useState<Destination>({ view: 'home', scope: {} })
  const [modal, setModal] = useState<Modal | null>(null)
  const [confirm, setConfirm] = useState<Question | null>(null)
  const [collapsed, collapse] = useState(false),
    [mobile, setMobile] = useState(false),
    [pinsOpen, togglePins] = useState(true)
  const [toast, setToast] = useState(''),
    [offline, setOffline] = useState(false),
    [busy, setBusy] = useState(false)
  const [blocked, deny] = useState('')
  const seq = useRef(initial.seq),
    sending = useRef(false),
    modified = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const data = group(state.entries)
  const { members, projects, tasks, space } = data
  const today = dateOf(now)
  const person = (id: string) => members.find((m) => m.id === id)
  const project = (id: string) => projects.find((m) => m.id === id)
  const find = (id: string) => state.entries.find((e) => e.id === id)
  const me = person(state.me)!
  const unread = state.activity.some((a) => a.actor !== me.id && a.time > me.read)
  const mine = tasks.filter((t) => t.assignee === me.id && t.status !== '已完成').length
  const pins = me.pins.map(project).filter((p): p is Project => !!p && p.status !== '已归档')
  const ask = (message: string, ok: () => void, label = '确定') =>
    setConfirm({ message, ok, label })
  function notice(message: string) {
    if (timer.current) clearTimeout(timer.current)
    setToast(message)
    timer.current = setTimeout(() => setToast(''), 3300)
  }
  const update = useCallback((s: Snapshot) => {
    if (s.seq >= seq.current) {
      seq.current = s.seq
      replace(s)
    }
    setOffline(false)
    setNow(Date.now())
  }, [])
  const sync = useCallback(async () => {
    if (document.hidden) return
    setNow(Date.now())
    try {
      const res = await fetch('/api/space?seq=' + seq.current, { cache: 'no-store' })
      if ([401, 403].includes(res.status)) {
        deny(((await res.json()) as { error: string }).error)
        return
      }
      if (!res.ok) throw Error()
      if (res.status !== 204) {
        const next = (await res.json()) as Snapshot
        if (next.me !== initial.me) {
          location.reload()
          return
        }
        update(next)
      }
      setOffline(false)
    } catch {
      setOffline(true)
    }
  }, [update])
  async function mutate(change: Change, msg?: string, file?: File): Promise<Result | undefined> {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    const headers: Record<string, string> = { 'x-xieyu': '1', 'x-xieyu-actor': state.me }
    let body: FormData | string
    if (file) {
      body = new FormData()
      body.append('file', file)
      body.append('meta', JSON.stringify(change))
    } else {
      headers['content-type'] = 'application/json'
      body = JSON.stringify(change)
    }
    try {
      const response = await fetch('/api/space', { method: 'POST', headers, body })
      const result = (await response.json()) as Result & { error?: string }
      if (!response.ok) {
        if (response.status === 401) deny('会话已结束，请重新登录。')
        if (response.status === 409) await sync()
        notice(result.error || '保存失败，请稍后重试')
        return
      }
      update(result)
      if (result.warning || msg) notice(result.warning || msg!)
      return result
    } catch {
      notice('连接中断，请重试或刷新确认保存结果')
      setOffline(true)
    } finally {
      sending.current = false
      setBusy(false)
    }
  }
  function guarded(action: () => void, force = false) {
    const done = () => {
      modified.current = false
      setMobile(false)
      action()
    }
    if (modified.current && !force) ask('有尚未保存的修改，确认放弃这些修改吗？', done, '放弃修改')
    else done()
  }
  function show(m: Modal | null, force = false) {
    guarded(() => setModal(m), force)
  }
  function move(v: View, q: Scope = {}) {
    guarded(() => {
      setModal(null)
      go({ view: v, scope: q })
      window.scrollTo(0, 0)
      const suffix = new URLSearchParams(
        Object.entries(q).filter(([, v]) => !!v) as string[][],
      ).toString()
      const url = '#' + v + (suffix ? '?' + suffix : '')
      if (url !== location.hash) history.pushState(null, '', url)
    })
  }
  function open(item?: Entry) {
    if (!item) return notice('这条记录已被移除')
    if (item.kind === 'project') move('projects', { project: item.id })
    if (item.kind === 'task') show({ type: 'task', id: item.id })
    if (item.kind === 'doc')
      item.type === 'folder'
        ? move('docs', { doc: item.id })
        : show({ type: item.type, id: item.id })
    if (item.kind === 'member') show({ type: 'viewMember', id: item.id })
    if (item.kind === 'space') move('settings')
  }
  async function copy(id?: string) {
    const url = location.origin + location.pathname + (id ? '#item/' + encodeURIComponent(id) : '')
    try {
      await navigator.clipboard.writeText(url)
      notice('链接已复制，仅已授权成员可访问')
    } catch {
      const t = document.createElement('textarea')
      document.body.appendChild(t)
      t.value = url
      t.select()
      const ok = document.execCommand('copy')
      t.remove()
      if (ok) notice('链接已复制')
      else window.prompt('复制链接', url)
    }
  }
  useEffect(() => {
    collapse(localStorage.getItem('xy-sidebar') === '1')
    const id = setInterval(sync, 15000)
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearInterval(id)
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [sync])
  useEffect(() => {
    const load = () => {
      const [hash, params] = location.hash.slice(1).split('?')
      if (hash.startsWith('item/')) {
        open(find(hash.slice(5)))
        return
      }
      const opts = Object.fromEntries(new URLSearchParams(params))
      guarded(() => {
        setModal(null)
        go({ view: Object.hasOwn(titles, hash) ? (hash as View) : 'home', scope: opts })
        window.scrollTo(0, 0)
      })
    }
    if (location.hash) load()
  }, [])
  useEffect(() => {
    function pop() {
      const [hash, params] = location.hash.slice(1).split('?')
      if (hash.startsWith('item/')) open(find(hash.slice(5)))
      else
        guarded(() => {
          setModal(null)
          go({
            view: Object.hasOwn(titles, hash) ? (hash as View) : 'home',
            scope: Object.fromEntries(new URLSearchParams(params)),
          })
        })
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (confirm) setConfirm(null)
        else if (modal) show(null)
        else setMobile(false)
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!confirm) show({ type: 'search' })
      }
    }
    const unload = (e: BeforeUnloadEvent) => {
      if (modified.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('popstate', pop)
    window.addEventListener('keydown', key)
    window.addEventListener('beforeunload', unload)
    return () => {
      window.removeEventListener('popstate', pop)
      window.removeEventListener('keydown', key)
      window.removeEventListener('beforeunload', unload)
    }
  })
  useEffect(() => {
    document.body.style.overflow = modal || confirm || mobile ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [modal, confirm, mobile])
  const hub: Hub = {
    ...data,
    state,
    me,
    now,
    today,
    scope,
    view,
    modal,
    move,
    open,
    show,
    mutate,
    notice,
    busy,
    ask,
    dirty: (v) => (modified.current = v),
    copy,
    find,
    project,
    person,
  }
  if (blocked)
    return (
      <div className="gate">
        <h2>访问受限</h2>
        <p>{blocked}</p>
        <a className="btn primary" href="/">
          重新登录
        </a>
      </div>
    )
  return (
    <Context.Provider value={hub}>
      <div className={'shell' + (collapsed ? ' collapsed' : '') + (mobile ? ' mobileOpen' : '')}>
        {mobile && (
          <button className="veil" onClick={() => setMobile(false)} aria-label="收起导航" />
        )}
        <aside className="sidebar">
          <div className="brandrow">
            <button className="brand" onClick={() => move('home')} aria-label="协屿工作台">
              <img src="/favicon.svg" width={36} height={36} alt="" />
              <strong>协屿</strong>
            </button>
            <button
              className="icon fold"
              aria-label="折叠侧栏"
              onClick={() => {
                if (mobile) setMobile(false)
                else {
                  localStorage.setItem('xy-sidebar', collapsed ? '0' : '1')
                  collapse(!collapsed)
                }
              }}
            >
              <PanelLeft size={19} />
            </button>
          </div>
          <div className="sidebody">
            <nav>
              {nav.map(([id, text, Icon]) => (
                <button
                  key={id}
                  className={
                    'navlink' +
                    (view === id && !(id === 'projects' && scope.project) ? ' chosen' : '')
                  }
                  title={text}
                  onClick={() => move(id)}
                >
                  <Icon size={20} />
                  <span>{text}</span>
                  {id === 'tasks' && mine > 0 && <small>{mine}</small>}
                </button>
              ))}
            </nav>
            <div className="rule" />
            <div className="sidegroup">
              <button className="pinlabel" onClick={() => togglePins(!pinsOpen)}>
                星标项目
                <ChevronDown size={14} style={{ transform: pinsOpen ? '' : 'rotate(-90deg)' }} />
              </button>
              <button
                className="icon tiny"
                title="新建项目"
                aria-label="新建项目"
                onClick={() => show({ type: 'project' })}
              >
                <Plus size={17} />
              </button>
            </div>
            {pinsOpen && (
              <div className="pinlist">
                {pins.map((p) => (
                  <button
                    key={p.id}
                    title={p.name}
                    className={
                      'navlink projectnav' +
                      (scope.project === p.id && view === 'projects' ? ' chosen' : '')
                    }
                    onClick={() => open(p)}
                  >
                    <ProjectIcon color={p.color} small />
                    <span>{p.name}</span>
                  </button>
                ))}
                {!pins.length && (
                  <button onClick={() => move('projects')} className="sidehint">
                    给常用项目添加星标
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="sidebottom">
            <button
              className={'navlink' + (view === 'settings' ? ' chosen' : '')}
              onClick={() => move('settings')}
              title="空间设置"
            >
              <Settings size={19} />
              <span>空间设置</span>
            </button>
            <button className="navlink" onClick={() => show({ type: 'help' })} title="使用帮助">
              <CircleHelp size={19} />
              <span>使用帮助</span>
            </button>
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <div className="row crumbs">
              <button
                className="icon mobilebutton"
                onClick={() => setMobile(true)}
                aria-label="展开导航"
              >
                <Bars size={20} />
              </button>
              {collapsed && (
                <button
                  className="icon expand"
                  aria-label="展开侧栏"
                  onClick={() => {
                    collapse(false)
                    localStorage.setItem('xy-sidebar', '0')
                  }}
                >
                  <PanelLeft size={19} />
                </button>
              )}
              <Menu
                cls="spacebutton"
                side="left"
                label={space.name}
                trigger={
                  <>
                    <span className="ellipsis">{space.name}</span>
                    <ChevronDown size={15} />
                  </>
                }
              >
                <button onClick={() => move('members')}>
                  <Building2 />
                  管理团队成员
                </button>
                <button onClick={() => copy()}>
                  <Link2 />
                  复制空间链接
                </button>
                <button onClick={() => move('settings')}>
                  <Settings />
                  空间设置
                </button>
              </Menu>
              <span className="crumbslash">/</span>
              <button className="vtitle" onClick={() => move(view)}>
                {titles[view]}
              </button>
            </div>
            <div className="row righttools">
              {offline && (
                <button className="icon error" title="同步失败，点击重试" onClick={sync}>
                  <CloudOff size={19} />
                </button>
              )}
              <button
                className="topsearch"
                aria-label="全局搜索"
                onClick={() => show({ type: 'search' })}
              >
                <Search size={17} />
                <span>搜索任务、项目、文档</span>
                <kbd>Ctrl K</kbd>
              </button>
              <NewMenu project={scope.project} />
              <span className="divider" />
              <button
                className="icon alerts"
                title="消息通知"
                aria-label="消息通知"
                onClick={() => show({ type: 'alerts' })}
              >
                <Bell size={20} />
                {unread && <i />}
              </button>
              <Menu
                cls="profilebutton"
                label="个人菜单"
                trigger={
                  <>
                    <Avatar member={me} size={34} />
                    <ChevronDown size={15} />
                  </>
                }
              >
                <div className="menutitle ellipsis">{me.name}</div>
                <button onClick={() => show({ type: 'member', id: me.id })}>
                  <UserRound />
                  个人资料
                </button>
                <button onClick={() => show({ type: 'password' })}>
                  <KeyRound />
                  修改密码
                </button>
                <button onClick={() => move('docs', { tab: 'pinned' })}>
                  <Star />
                  星标文档
                </button>
                <button onClick={() => move('settings')}>
                  <Settings />
                  空间设置
                </button>
                <button
                  onClick={() =>
                    ask(
                      '确认退出当前设备的登录吗？',
                      async () => {
                        try {
                          await authRequest('logout')
                          location.replace('/')
                          location.reload()
                        } catch (err) {
                          notice((err as Error).message)
                        }
                      },
                      '退出登录',
                    )
                  }
                >
                  <LogOut />
                  退出登录
                </button>
              </Menu>
            </div>
          </header>
          <main className="content" key={view + JSON.stringify(scope)}>
            {view === 'home' ? (
              <Dashboard />
            ) : view === 'projects' ? (
              <ProjectPage />
            ) : view === 'tasks' ? (
              <Tasks />
            ) : view === 'docs' ? (
              <Docs />
            ) : view === 'calendar' ? (
              <CalendarView />
            ) : view === 'members' ? (
              <Members />
            ) : view === 'settings' ? (
              <SettingsPage />
            ) : (
              <ActivityPage />
            )}
          </main>
        </div>
      </div>
      {modal && <Dialogs key={JSON.stringify(modal)} />}
      {confirm && (
        <Surface title="请确认" className="smallmodal" close={() => setConfirm(null)}>
          <div className="pad">{confirm.message}</div>
          <div className="modalfoot">
            <button className="btn" onClick={() => setConfirm(null)}>
              取消
            </button>
            <button
              className="btn danger"
              onClick={() => {
                setConfirm(null)
                confirm.ok()
              }}
            >
              {confirm.label}
            </button>
          </div>
        </Surface>
      )}
      {toast && (
        <div role="status" className="toast">
          {toast}
          <button onClick={() => setToast('')}>
            <X size={15} />
          </button>
        </div>
      )}
    </Context.Provider>
  )
}
