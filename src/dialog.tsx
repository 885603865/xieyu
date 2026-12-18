'use client'
import React, { useEffect, useRef, useState } from 'react'
import { X, Send, Trash2, Link2, Check } from 'lucide-react'
import { useHub, Avatar } from './ui'
import { relative, type Entry, type Member } from './data'
export function Surface({
  title,
  className = '',
  close,
  children,
  extra,
}: {
  title: React.ReactNode
  className?: string
  close?: () => void
  children: React.ReactNode
  extra?: React.ReactNode
}) {
  const { show, busy } = useHub()
  const panel = useRef<HTMLDivElement>(null)
  const dismiss = close || (() => show(null))
  useEffect(() => {
    const el = panel.current!
    const last = document.activeElement as HTMLElement | null
    if (!el.contains(document.activeElement)) el.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !el.contains(document.activeElement)) return
      const nodes = Array.from(
        el.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),a[href]',
        ),
      ).filter((n) => n.offsetWidth > 0)
      if (!nodes.length) return
      if (e.shiftKey && (document.activeElement === nodes[0] || document.activeElement === el)) {
        nodes[nodes.length - 1].focus()
        e.preventDefault()
      } else if (!e.shiftKey && document.activeElement === nodes[nodes.length - 1]) {
        nodes[0].focus()
        e.preventDefault()
      }
    }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      last?.focus?.()
    }
  }, [])
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) dismiss()
      }}
    >
      <div
        className={'modal ' + className}
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : '详情'}
      >
        <div className="modalhead">
          <h2>{title}</h2>
          <div className="row">
            {extra}
            <button
              type="button"
              className="icon"
              aria-label="关闭"
              disabled={busy}
              onClick={dismiss}
            >
              <X size={20} />
            </button>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}
export function SaveBar({
  entry,
  label = '保存',
  removeLabel,
  disable = false,
  more,
  onSave,
}: {
  entry?: Entry
  label?: string
  removeLabel?: string
  disable?: boolean
  more?: React.ReactNode
  onSave: () => void
}) {
  const { busy, ask, mutate, show } = useHub()
  return (
    <div className="modalfoot">
      {entry && removeLabel && (
        <button
          type="button"
          className="icon error"
          disabled={busy}
          aria-label={'删除' + removeLabel}
          title={'删除' + removeLabel}
          onClick={() =>
            ask(
              '删除后将无法恢复，确定删除此' + removeLabel + '吗？',
              async () => {
                if (
                  await mutate(
                    { op: 'remove', id: entry.id, rev: entry.rev },
                    '已删除' + removeLabel,
                  )
                )
                  show(null, true)
              },
              '确认删除',
            )
          }
        >
          <Trash2 size={18} />
        </button>
      )}
      {more}
      <div className="grow" />
      <button type="button" disabled={busy} className="btn" onClick={() => show(null)}>
        取消
      </button>
      <button className="btn primary" type="button" disabled={disable || busy} onClick={onSave}>
        {busy ? '处理中…' : label}
      </button>
    </div>
  )
}
export function Comments({ id }: { id: string }) {
  const { comments, person, now, me, busy, mutate, ask } = useHub()
  const [text, set] = useState('')
  const list = comments.filter((c) => c.target === id).sort((a, b) => a.at - b.at)
  async function send() {
    if (text.trim() && (await mutate({ op: 'comment', id, data: { body: text } }, '评论已发送')))
      set('')
  }
  return (
    <div className="comments">
      <h3>
        讨论 <span className="muted">{list.length}</span>
      </h3>
      {list.map((c) => (
        <div key={c.id} className="comment">
          <Avatar member={person(c.author)} size={29} />
          <div className="grow">
            <div className="row">
              <b>{person(c.author)?.name || '原成员'}</b>
              <small>{relative(c.at, now)}</small>
            </div>
            <p>{c.body}</p>
          </div>
          {(c.author === me.id || me.admin) && (
            <button
              type="button"
              className="icon tiny"
              aria-label="删除评论"
              onClick={() =>
                ask(
                  '删除这条评论吗？',
                  () => {
                    mutate({ op: 'remove', id: c.id, rev: c.rev }, '已删除评论')
                  },
                  '删除',
                )
              }
            >
              <Trash2 size={14} />
            </button>
          )}
        </div>
      ))}
      <div className="row commentbox">
        <input
          value={text}
          placeholder="写下评论，按 Enter 发送"
          maxLength={4000}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              send()
            }
          }}
        />
        <button
          type="button"
          aria-label="发送评论"
          disabled={busy || !text.trim()}
          onClick={send}
          className="icon accent"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  )
}
export function Share({ id }: { id: string }) {
  const { copy } = useHub()
  return (
    <button
      className="icon"
      type="button"
      onClick={() => copy(id)}
      aria-label="复制链接"
      title="复制链接"
    >
      <Link2 size={18} />
    </button>
  )
}
