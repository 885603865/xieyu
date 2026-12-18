import React, { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react'
import Workspace from './workspace'
import { authRequest } from './local-account'
import type { Snapshot } from './data'
import './globals.css'
import './login.css'

type Step = 'loading' | 'error' | 'login' | 'setup' | 'activate'
function Start() {
  const [workspace, setWorkspace] = useState<Snapshot>()
  const [step, setStep] = useState<Step>('loading')
  const [code, setCode] = useState(() =>
    location.hash.startsWith('#invite/') ? location.hash.slice(8) : '',
  )
  const [working, run] = useState(false),
    [error, showError] = useState(''),
    [plain, reveal] = useState(false)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
  const httpsRequired = location.protocol !== 'https:' && !local
  async function open() {
    try {
      if (code) {
        setStep('activate')
        return
      }
      const r = await fetch('/api/space', { cache: 'no-store' })
      if (r.ok) {
        setWorkspace(await r.json())
        return
      }
      if (r.status !== 401) throw Error('暂时无法连接工作台。请检查反向代理和服务状态。')
      const status = await fetch('/api/auth/status', { cache: 'no-store' })
      if (!status.ok) throw Error('暂时无法读取安装状态。')
      setStep((await status.json()).ready ? 'login' : 'setup')
    } catch (e) {
      setStep('error')
      showError((e as Error).message)
    }
  }
  useEffect(() => {
    void open()
  }, [])
  useEffect(() => {
    const checkHash = () => {
      if (location.hash.startsWith('#invite/')) location.reload()
    }
    window.addEventListener('hashchange', checkHash)
    return () => window.removeEventListener('hashchange', checkHash)
  }, [])
  if (workspace) return <Workspace initial={workspace} time={Date.now()} />
  if (step === 'loading')
    return (
      <div className="gate">
        <img src="/favicon.svg" width="44" alt="协屿" />
        正在打开团队空间…
      </div>
    )
  const setup = step === 'setup',
    invite = step === 'activate',
    create = setup || invite
  const primary = setup ? '创建工作空间' : invite ? '设置密码并登录' : '登录'
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (working) return
    showError('')
    const data = Object.fromEntries(new FormData(e.currentTarget))
    if (create && data.password !== data.confirm) {
      showError('两次输入的密码不一致。')
      return
    }
    delete data.confirm
    run(true)
    try {
      await authRequest(step, { ...data, ...(invite ? { code } : {}) })
      if (invite) history.replaceState(null, '', '/')
      const r = await fetch('/api/space', { cache: 'no-store' })
      if (!r.ok) {
        location.replace('/')
        return
      }
      setCode('')
      setWorkspace(await r.json())
    } catch (e) {
      showError((e as Error).message)
    } finally {
      run(false)
    }
  }
  return (
    <main className="welcome">
      <div className="accountbox">
        <div className="welcomehead">
          <div className="brand">
            <img src="/favicon.svg" width="34" alt="" />
            <strong>协屿</strong>
          </div>
          <h1>
            {httpsRequired
              ? '请使用 HTTPS 访问'
              : step === 'error'
                ? '连接失败'
                : setup
                  ? '创建团队空间'
                  : invite
                    ? '设置账号密码'
                    : '登录工作台'}
          </h1>
        </div>
        {httpsRequired ? (
          <div className="formfields">
            <p>请先为此域名部署有效的网站证书，再通过 HTTPS 打开站点。</p>
            <a className="btn primary" href={'https://' + location.host + '/' + location.hash}>
              使用 HTTPS 打开
            </a>
          </div>
        ) : step === 'error' ? (
          <div className="formfields">
            <p>{error}</p>
            <button className="btn primary" onClick={() => location.reload()}>
              重新加载
            </button>
          </div>
        ) : (
          <form className="formfields" onSubmit={submit}>
            {setup && (
              <>
                <label>
                  一次性安装码
                  <input
                    autoComplete="off"
                    required
                    minLength={32}
                    name="code"
                    placeholder="从数据目录的 setup-code.txt 复制"
                  />
                </label>
                <div className="formgrid">
                  <label>
                    空间名称
                    <input name="team" required maxLength={40} defaultValue="我的团队" />
                  </label>
                  <label>
                    显示名称
                    <input name="name" maxLength={32} required defaultValue="空间管理员" />
                  </label>
                </div>
                <label>
                  初始数据
                  <select name="mode" defaultValue="empty">
                    <option value="empty">空白空间 · 仅管理员</option>
                    <option value="demo">使用示例项目 · 按今天重排日期</option>
                  </select>
                </label>
              </>
            )}
            {invite && (
              <p className="muted loginhelp">
                输入管理员登记的邮箱，设置密码后即可进入团队空间。此链接仅可使用一次。
              </p>
            )}
            <label>
              {setup ? '管理员邮箱' : '登录邮箱'}
              <input
                autoComplete="username"
                type="email"
                name="email"
                maxLength={200}
                placeholder="name@example.com"
                required
              />
            </label>
            <label>
              {create ? '设置密码' : '密码'}
              <span className="passline">
                <input
                  type={plain ? 'text' : 'password'}
                  name="password"
                  autoComplete={create ? 'new-password' : 'current-password'}
                  minLength={create ? 12 : 1}
                  maxLength={128}
                  required
                  placeholder={create ? '至少 12 个字符' : '输入登录密码'}
                />
                <button
                  type="button"
                  className="icon"
                  aria-label={plain ? '隐藏密码' : '显示密码'}
                  onClick={() => reveal(!plain)}
                >
                  {plain ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </span>
            </label>
            {create && (
              <label>
                确认密码
                <input
                  type="password"
                  required
                  name="confirm"
                  autoComplete="new-password"
                  maxLength={128}
                  placeholder="再输入一次"
                />
              </label>
            )}
            {error && (
              <div className="loginerror" role="alert">
                {error}
              </div>
            )}
            <button className="btn primary" disabled={working}>
              {working ? '处理中…' : primary}
            </button>
            {invite ? (
              <a
                className="textbutton"
                href="/"
                onClick={(e) => {
                  e.preventDefault()
                  location.replace('/')
                  location.reload()
                }}
              >
                返回登录
              </a>
            ) : (
              <p className="loginhelp">
                {setup
                  ? '安装码由服务器首次启动时生成，初始化成功后自动失效。'
                  : '首次加入请使用管理员发送的邀请链接。忘记密码可联系管理员重置。'}
              </p>
            )}
          </form>
        )}
      </div>
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<Start />)
