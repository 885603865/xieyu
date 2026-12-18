import React, { useState } from 'react'
import { Link2, KeyRound, Copy, Check } from 'lucide-react'
import { useHub } from './ui'
import { Surface } from './dialog'
import type { Member } from './data'

export async function authRequest(action: string, payload: unknown = {}) {
  const res = await fetch('/api/auth/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Xieyu': '1' },
    body: JSON.stringify(payload),
  })
  const result = await res.json().catch(() => ({ error: '请求失败，请检查服务状态。' }))
  if (!res.ok) throw Error(result.error || '无法完成请求。')
  return result as { ok?: boolean; code?: string }
}
export function PasswordDialog() {
  const { show, notice } = useHub()
  const [error, set] = useState(''),
    [busy, send] = useState(false)
  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const data = Object.fromEntries(new FormData(e.currentTarget))
    if (data.repeat !== data.password) {
      set('两次密码输入不一致。')
      return
    }
    if (data.current === data.password) {
      set('请使用不同的新密码。')
      return
    }
    try {
      send(true)
      await authRequest('password', { current: data.current, password: data.password })
      notice('密码已更新，其他设备需重新登录')
      show(null, true)
    } catch (err) {
      set((err as Error).message)
    } finally {
      send(false)
    }
  }
  return (
    <Surface title="修改登录密码">
      <form className="scroll formfields" onSubmit={save}>
        <label>
          当前密码
          <input
            required
            type="password"
            autoComplete="current-password"
            name="current"
            maxLength={128}
          />
        </label>
        <label>
          新密码
          <input
            required
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            name="password"
            placeholder="至少 12 个字符"
          />
        </label>
        <label>
          确认新密码
          <input
            required
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            name="repeat"
          />
        </label>
        {error && (
          <p className="loginerror" role="alert">
            {error}
          </p>
        )}
        <button disabled={busy} className="btn primary">
          {busy ? '正在保存…' : '保存新密码'}
        </button>
      </form>
    </Surface>
  )
}
export function Invitation({ m }: { m: Member }) {
  const { me, notice } = useHub()
  const [link, set] = useState(''),
    [busy, hold] = useState(false)
  const purpose = m.linked ? '密码重置' : '邀请'
  if (!me.admin || m.admin || m.disabled) return null
  if (!m.email)
    return <p className="hint invitehint">请在「编辑资料」登记该成员的邮箱，再生成邀请链接。</p>
  async function generate(revoke = false) {
    try {
      hold(true)
      const r = await authRequest(revoke ? 'revoke' : 'invite', { id: m.id })
      set(r.code ? location.origin + '/#invite/' + r.code : '')
      if (revoke) notice('该成员未使用的链接已撤销')
    } catch (err) {
      notice((err as Error).message)
    } finally {
      hold(false)
    }
  }
  return (
    <div className="inviter">
      <div className="spread wrap">
        <button className="btn" disabled={busy} onClick={() => generate()}>
          <Link2 />
          {link ? '重新生成' : '生成'}
          {purpose}链接
        </button>
        <button className="textbutton" disabled={busy} onClick={() => generate(true)}>
          撤销链接
        </button>
      </div>
      {link && (
        <div className="row">
          <input
            readOnly
            aria-label={purpose + '链接'}
            value={link}
            onFocus={(e) => e.target.select()}
            className="grow"
          />
          <button
            className="btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link)
                notice('链接已复制，请仅发给本人')
              } catch {
                notice('请选中链接手动复制')
              }
            }}
          >
            <Copy />
            复制
          </button>
        </div>
      )}
      <p>
        链接 24 小时内可使用一次，重新生成后旧链接失效。请仅发给该成员本人。
        {m.linked ? '重置后所有旧会话会失效。' : ''}
      </p>
    </div>
  )
}
