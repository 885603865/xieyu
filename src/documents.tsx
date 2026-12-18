'use client'
import React, { useEffect, useState, useRef } from 'react'
import {
  Plus,
  Upload,
  ChevronRight,
  FolderPlus,
  ArrowUpDown,
  FilePlus,
  Folder,
  FileText,
  Download,
  Pencil,
  Star,
  History,
  Link2,
  MoreHorizontal,
  Trash2,
  Copy,
  ExternalLink,
  X,
  Check,
  Bold,
  Italic,
  Heading2,
  List,
  ListChecks,
  Quote,
  Eye,
  ChevronLeft,
  RotateCcw,
  FileUp,
  CloudUpload,
  RefreshCw,
  MessageSquare,
} from 'lucide-react'
import { useHub, Avatar, Head, Pin, FileIcon, Tag, Empty, SearchBox, Menu, PillTabs } from './ui'
import {
  type Doc,
  type Revision,
  dateOf,
  relative,
  sizeLabel,
  newest,
  timeLabel,
  MAX_FILE,
} from './data'
import { Surface, SaveBar, Comments, Share } from './dialog'
import { ProjectSelect } from './sections'
const fileLink = (id: string) => '/api/space?doc=' + encodeURIComponent(id)
function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }))
  a.download = name + '.md'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
export function Docs() {
  const { docs, scope, find, me, move, show, open, state } = useHub()
  const [tab, setTab] = useState(scope.tab || 'all'),
    [q, search] = useState(''),
    [sort, order] = useState('new'),
    [project, select] = useState(scope.project || '')
  const parent = docs.find((d) => d.id === scope.doc && d.type === 'folder')
  const ancestors: Doc[] = []
  for (let it = parent; it; it = docs.find((d) => d.id === it!.parent)) ancestors.unshift(it)
  const goTab = (t: string) => {
    if (parent) move('docs', { tab: t })
    else {
      setTab(t)
      search('')
      select('')
    }
  }
  const shown = docs
    .filter((d) => {
      if (tab === 'pinned' && !me.pins.includes(d.id)) return false
      if (tab === 'mine' && d.author !== me.id) return false
      if (project && d.project !== project) return false
      if (tab === 'all' && !q && !project && d.parent !== (parent?.id || '')) return false
      return d.name.toLowerCase().includes(q.toLowerCase())
    })
    .sort(
      (a, b) =>
        Number(b.type === 'folder') - Number(a.type === 'folder') ||
        (sort === 'new' ? newest(a, b) : a.name.localeCompare(b.name, 'zh-CN')),
    )
  const destination = { project: project || parent?.project || '', parent: parent?.id || '' }
  return (
    <div className="stack">
      <div className="heading">
        <h1>共享文档</h1>
        <div className="row tools wrap">
          <button className="btn" onClick={() => show({ type: 'folder', ...destination })}>
            <FolderPlus />
            新建文件夹
          </button>
          <button className="btn" onClick={() => show({ type: 'upload', ...destination })}>
            <Upload />
            上传文件
          </button>
          <button className="btn primary" onClick={() => show({ type: 'note', ...destination })}>
            <Plus />
            新建文档
          </button>
        </div>
      </div>
      <section className="card tablecard">
        <div className="tabsrow">
          <PillTabs
            tabs={[
              ['all', '全部文档'],
              ['mine', '我创建的'],
              ['pinned', '星标文档'],
            ]}
            value={tab}
            set={goTab}
          />
        </div>
        <div className="filterrow">
          <SearchBox placeholder="搜索整个文档空间" value={q} set={search} />
          <ProjectSelect value={project} set={select} />
          <div className="grow" />
          <select value={sort} onChange={(e) => order(e.target.value)} aria-label="排序">
            <option value="new">最近更新</option>
            <option value="name">按名称排序</option>
          </select>
        </div>
        {parent && !q && !project && (
          <div className="row paths wrap">
            <button onClick={() => move('docs')}>全部文档</button>
            {ancestors.map((d) => (
              <React.Fragment key={d.id}>
                <ChevronRight size={15} />
                <button className="ellipsis" onClick={() => open(d)}>
                  {d.name}
                </button>
              </React.Fragment>
            ))}
            <Share id={parent.id} />
          </div>
        )}
        <DocumentRows docs={shown} />
      </section>
      <div className="row footnote">
        <span>共 {shown.length} 项</span>
        <span className="grow" />
        <button className="plain" onClick={() => move('settings')}>
          文件存储 · {state.oss ? '阿里云 OSS' : '服务器本地存储'}
          <ChevronRight size={15} />
        </button>
      </div>
    </div>
  )
}
export function DocumentRows({ docs }: { docs: Doc[] }) {
  const { open, show, person, me, project, now, copy, ask, mutate } = useHub()
  if (!docs.length) return <Empty>这里还没有文档或文件</Empty>
  return (
    <div className="doctable">
      <div className="tr th">
        <span>名称</span>
        <span>关联项目</span>
        <span>最近编辑</span>
        <span>更新时间</span>
        <span>操作</span>
      </div>
      {docs.map((d) => (
        <div key={d.id} className="tr">
          <button className="row docname" onClick={() => open(d)}>
            <FileIcon doc={d} />
            <span className="ellipsis">{d.name}</span>
          </button>
          <button className="tagspot" onClick={() => open(project(d.project) || d)}>
            <Tag p={project(d.project)} />
          </button>
          <span className="row who">
            <Avatar member={person(d.editor)} size={24} />
            <span className="ellipsis">{person(d.editor)?.name || '原成员'}</span>
          </span>
          <span className="muted" title={dateOf(d.at) + ' ' + timeLabel(d.at)}>
            {relative(d.at, now)}
          </span>
          <div className="row docactions">
            <Pin entry={d} />
            <Menu label="文档操作" trigger={<MoreHorizontal size={18} />} cls="icon">
              <button
                onClick={() => show({ type: d.type === 'folder' ? 'folder' : 'doc', id: d.id })}
              >
                <Pencil />
                重命名或移动
              </button>
              <button onClick={() => copy(d.id)}>
                <Link2 />
                复制链接
              </button>
              {d.type === 'file' && (
                <a href={fileLink(d.id)} download={d.name}>
                  <Download />
                  下载文件
                </a>
              )}
              {(me.admin || me.id === d.author) && (
                <button
                  className="error"
                  onClick={() =>
                    ask(
                      '确定删除「' + d.name + '」吗？删除后无法恢复。',
                      () => {
                        mutate({ op: 'remove', id: d.id, rev: d.rev }, '已删除')
                      },
                      '删除',
                    )
                  }
                >
                  <Trash2 />
                  删除
                </button>
              )}
            </Menu>
          </div>
        </div>
      ))}
    </div>
  )
}
function ParentSelect({
  current,
  parent,
  set,
}: {
  current?: Doc
  parent: string
  set: (p: string) => void
}) {
  const { docs } = useHub()
  const options = docs
    .filter((d) => d.type === 'folder')
    .map((d) => {
      let it: Doc | undefined = d
      const path = []
      while (it) {
        if (it.id === current?.id) return null
        path.unshift(it.name)
        const up: string = it.parent
        it = docs.find((f) => f.id === up)
      }
      return (
        <option key={d.id} value={d.id}>
          {path.join(' / ')}
        </option>
      )
    })
  return (
    <select value={parent} onChange={(e) => set(e.target.value)} aria-label="所在文件夹">
      <option value="">文档根目录</option>
      {options}
    </select>
  )
}
export function FileDialog({ item }: { item?: Doc }) {
  const { modal, me, show, mutate, dirty, state, busy, notice } = useHub()
  const [doc] = useState(item)
  const [name, rename] = useState(doc?.name || ''),
    [files, choose] = useState<File[]>([]),
    [running, setRunning] = useState(false)
  const [p, select] = useState(doc?.project || modal?.project || ''),
    [parent, move] = useState(doc?.parent || modal?.parent || '')
  const upload = modal?.type === 'upload',
    folder = modal?.type === 'folder',
    preview = modal?.type === 'file'
  const [hover, setHover] = useState(false),
    [error, onError] = useState(false)
  const add = (values: FileList | null) => {
    const next = Array.from(values || [])
    if (next.some((f) => !f.size || f.size > MAX_FILE)) {
      notice('文件需非空，且单个文件不超过 25 MB')
      return
    }
    if (next.some((f) => f.name.length > 128)) {
      notice('请将文件名缩短至 128 字以内')
      return
    }
    dirty(true)
    choose([...files, ...next])
  }
  async function save() {
    if (upload) {
      setRunning(true)
      let n = 0
      for (const file of files) {
        const res = await mutate(
          { op: 'doc', data: { type: 'file', name: file.name, project: p, parent } },
          undefined,
          file,
        )
        if (!res) {
          setRunning(false)
          return
        }
        n++
        choose(files.slice(n))
      }
      notice('已上传 ' + n + ' 个文件')
      setRunning(false)
      show(null, true)
      return
    }
    if (
      await mutate(
        {
          op: 'doc',
          id: doc?.id,
          rev: doc?.rev,
          data: { name, project: p, parent, type: doc?.type || 'folder' },
        },
        doc ? '已保存更改' : '文件夹已创建',
      )
    )
      show(null, true)
  }
  return (
    <Surface
      title={
        upload
          ? '上传文件'
          : !doc
            ? '新建文件夹'
            : preview
              ? '文件详情'
              : '编辑' + (folder ? '文件夹' : '文档信息')
      }
      extra={
        doc && (
          <>
            <Pin entry={doc} />
            <Share id={doc.id} />
          </>
        )
      }
    >
      <div className="scroll">
        <div className="formfields" onChangeCapture={() => dirty(true)}>
          {upload ? (
            <>
              <label
                className={'dropzone' + (hover ? ' zoneover' : '')}
                onDrop={(e) => {
                  e.preventDefault()
                  setHover(false)
                  add(e.dataTransfer.files)
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  setHover(true)
                }}
                onDragLeave={() => setHover(false)}
              >
                <CloudUpload size={34} />
                <b>点击选择文件或拖放至此</b>
                <small>
                  支持多个文件，每个最多 25 MB · {state.oss ? '阿里云 OSS' : '服务器本地存储'}
                </small>
                <input
                  disabled={running}
                  type="file"
                  multiple
                  hidden
                  onChange={(e) => {
                    add(e.target.files)
                    e.target.value = ''
                  }}
                />
              </label>
              {files.map((f, i) => (
                <div className="row" key={i}>
                  <FileText size={17} />
                  <span className="ellipsis">{f.name}</span>
                  <div className="grow" />
                  <small>{sizeLabel(f.size)}</small>
                  <button
                    className="icon tiny"
                    disabled={running}
                    aria-label="移除文件"
                    onClick={() => choose(files.filter((_, j) => i !== j))}
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </>
          ) : (
            <label>
              {folder ? '文件夹名称' : '名称'}
              <input
                autoFocus={!preview}
                maxLength={128}
                value={name}
                onChange={(e) => rename(e.target.value)}
                placeholder="输入名称"
              />
            </label>
          )}
          {preview && doc && (
            <>
              <div className="row wrap">
                <FileIcon doc={doc} />
                <span>
                  {sizeLabel(doc.size)} · {doc.storage === 'oss' ? '阿里云 OSS' : '服务器本地存储'}
                </span>
                <div className="grow" />
                <a className="btn" href={fileLink(doc.id)} download={doc.name}>
                  <Download />
                  下载原文件
                </a>
              </div>
              {/^(jpe?g|png|gif|webp)$/i.test(doc.ext || '') &&
                (error ? (
                  <small>预览失败，可下载原文件查看</small>
                ) : (
                  <img
                    className="filepreview"
                    alt={doc.name}
                    src={fileLink(doc.id) + '&preview=1'}
                    onError={() => onError(true)}
                  />
                ))}
            </>
          )}
          <div className="formgrid">
            <label>
              所在文件夹
              <ParentSelect current={doc} parent={parent} set={move} />
            </label>
            <label>
              关联项目
              <ProjectSelect value={p} set={select} all="不关联项目" />
            </label>
          </div>
        </div>
        {preview && doc && <Comments id={doc.id} />}
      </div>
      <SaveBar
        entry={doc}
        removeLabel={
          doc && (me.admin || doc.author === me.id) ? (folder ? '文件夹' : '文档') : undefined
        }
        label={upload ? (running ? '上传中…' : '开始上传') : doc ? '保存' : '创建'}
        disable={running || (upload ? !files.length : !name.trim())}
        onSave={save}
      />
    </Surface>
  )
}
function inline(text: string) {
  return text
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/)
    .map((s, i) =>
      s.startsWith('**') && s.endsWith('**') && s.length > 4 ? (
        <strong key={i}>{s.slice(2, -2)}</strong>
      ) : s.startsWith('*') && s.endsWith('*') && s.length > 2 ? (
        <em key={i}>{s.slice(1, -1)}</em>
      ) : (
        s
      ),
    )
}
function Markdown({ body }: { body: string }) {
  return (
    <div className="render">
      {body ? (
        body.split('\n').map((s, i) => {
          if (/^#{1,3} /.test(s)) return <h2 key={i}>{inline(s.replace(/^#+ /, ''))}</h2>
          if (s.startsWith('> ')) return <blockquote key={i}>{inline(s.slice(2))}</blockquote>
          if (/^- \[[ xX]\] /.test(s))
            return (
              <div className="row" key={i}>
                <input readOnly disabled type="checkbox" checked={s[3] !== ' '} />
                {inline(s.slice(6))}
              </div>
            )
          if (s.startsWith('- ')) return <div key={i}>•　{inline(s.slice(2))}</div>
          return <div key={i}>{s ? inline(s) : <br />}</div>
        })
      ) : (
        <span className="muted">此文档暂无内容</span>
      )}
    </div>
  )
}
type Read = { page: Revision; list: Omit<Revision, 'body'>[] }
export function NoteDialog({ item }: { item?: Doc }) {
  const { modal, show, mutate, dirty, busy, person, ask, me, notice } = useHub()
  const [base, setBase] = useState(item)
  const [name, rename] = useState(base?.name || ''),
    [p, select] = useState(base?.project || modal?.project || ''),
    [parent, move] = useState(base?.parent || modal?.parent || '')
  const [body, edit] = useState(''),
    [mode, setMode] = useState<'edit' | 'preview'>(base ? 'preview' : 'edit')
  const [history, toggle] = useState(false),
    [list, versions] = useState<Read['list']>([]),
    [old, older] = useState<Revision>()
  const [loading, load] = useState(!!base),
    [fail, setFail] = useState(false),
    [changed, setChanged] = useState(false)
  const editor = useRef<HTMLTextAreaElement>(null),
    request = useRef(0)
  const record = () => {
    dirty(true)
    setChanged(true)
  }
  async function read(doc: Doc, v?: number) {
    const token = ++request.current
    load(true)
    setFail(false)
    try {
      const res = await fetch(fileLink(doc.id) + '&v=' + (v || doc.version))
      if (!res.ok) throw Error()
      const { page, list } = (await res.json()) as Read
      if (request.current !== token) return
      versions(list)
      if (v) older(page)
      else {
        edit(page.body)
        setBase(doc)
        rename(doc.name)
        select(doc.project)
        move(doc.parent)
        dirty(false)
        setChanged(false)
        older(undefined)
      }
    } catch {
      setFail(true)
    } finally {
      if (request.current === token) load(false)
    }
  }
  useEffect(() => {
    if (base) read(base)
    return () => {
      request.current++
    }
  }, [])
  function format(prefix: string, suffix = '') {
    const el = editor.current
    if (!el) return
    const a = el.selectionStart,
      b = el.selectionEnd
    const sel = body.slice(a, b) || (suffix ? '文字' : '')
    const before = body.slice(0, a)
    const lead = !suffix && a && !before.endsWith('\n') ? '\n' : ''
    edit(before + lead + prefix + sel + suffix + body.slice(b))
    record()
    requestAnimationFrame(() => {
      el.focus()
      const start = a + lead.length + prefix.length
      el.setSelectionRange(start, start + sel.length)
    })
  }
  async function save() {
    if (!name.trim() || loading || fail || busy || old) return
    const value = await mutate(
      {
        op: 'doc',
        id: base?.id,
        rev: base?.rev,
        data: { name, body, project: p, parent, type: 'note' },
      },
      base ? '文档已保存' : '已创建共享文档',
    )
    if (value) show(null, true)
  }
  const stale = !!item && !!base && base.rev !== item.rev
  const content = old?.body ?? body
  const versionsButton = base && (
    <button
      className={'icon' + (history ? ' accent' : '')}
      title="历史版本"
      aria-label="历史版本"
      onClick={() => {
        toggle(!history)
        older(undefined)
      }}
    >
      <History size={19} />
    </button>
  )
  const tools: [React.ElementType, string, string, string?][] = [
    [Heading2, '标题', '## '],
    [Bold, '粗体', '**', '**'],
    [Italic, '斜体', '*', '*'],
    [List, '列表', '- '],
    [ListChecks, '待办', '- [ ] '],
    [Quote, '引用', '> '],
  ]
  return (
    <Surface
      className="notemodal"
      title={base ? '共享文档' : '新建共享文档'}
      extra={
        <>
          {base && (
            <>
              <Pin entry={base} />
              <Share id={base.id} />
            </>
          )}
          {versionsButton}
          <button
            title="导出 Markdown"
            aria-label="导出 Markdown"
            className="icon"
            disabled={loading || fail}
            onClick={() => download(name || '未命名文档', content)}
          >
            <Download size={19} />
          </button>
        </>
      }
    >
      <div className="scroll notes">
        {stale && (
          <div className="warning">
            有成员保存了更新版本。可先导出当前草稿，再载入最新版本。
            <button
              className="textbutton"
              onClick={() =>
                ask('载入新版本会替换当前编辑内容，继续吗？', () => read(item!), '载入')
              }
            >
              载入最新版本
            </button>
          </div>
        )}
        {history && (
          <div className="versionlist">
            {list.map((r) => (
              <button
                className={(old?.version || base?.version) === r.version ? 'active' : ''}
                onClick={() =>
                  r.version === base?.version ? older(undefined) : read(base!, r.version)
                }
                key={r.version}
              >
                版本 {r.version} · {person(r.editor)?.name || '原成员'} · {dateOf(r.time)}{' '}
                {timeLabel(r.time)}
              </button>
            ))}
          </div>
        )}
        <div className="docmeta" onChangeCapture={record}>
          {mode === 'edit' && !old ? (
            <>
              <input
                value={name}
                autoFocus={!base}
                maxLength={128}
                onChange={(e) => rename(e.target.value)}
                className="doctitle"
                placeholder="文档标题"
                aria-label="文档标题"
              />
              <div className="row wrap">
                <ParentSelect current={base} parent={parent} set={move} />
                <ProjectSelect value={p} set={select} all="不关联项目" />
              </div>
            </>
          ) : (
            <>
              <h1>{name || '未命名文档'}</h1>
              {base && (
                <div className="row muted docby">
                  <Avatar member={person(old?.editor || base.editor)} size={23} />
                  {person(old?.editor || base.editor)?.name || '原成员'} ·{' '}
                  {dateOf(old?.time || base.at)} · 版本 {old?.version || base.version}
                </div>
              )}
            </>
          )}
        </div>
        {loading ? (
          <div className="pad">正在读取文档…</div>
        ) : fail ? (
          <div className="pad">
            读取失败{' '}
            <button className="textbutton" onClick={() => base && read(base, old?.version)}>
              重试
            </button>
          </div>
        ) : old || mode === 'preview' ? (
          <Markdown body={content} />
        ) : (
          <>
            <div className="formatbar">
              {tools.map(([I, label, a, b]) => (
                <button
                  key={label}
                  title={label}
                  aria-label={label}
                  className="icon"
                  onClick={() => format(a, b)}
                >
                  <I size={17} />
                </button>
              ))}
              <div className="grow" />
              <small>Markdown</small>
            </div>
            <textarea
              ref={editor}
              maxLength={250000}
              className="writer"
              value={body}
              aria-label="文档正文"
              placeholder="开始编写正文…"
              onChange={(e) => {
                edit(e.target.value)
                record()
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                  e.preventDefault()
                  save()
                }
              }}
            />
          </>
        )}
        {base && !old && <Comments id={base.id} />}
      </div>
      {old ? (
        <div className="modalfoot">
          <button className="btn" onClick={() => older(undefined)}>
            回到当前版本
          </button>
          <button
            className="btn primary"
            onClick={() =>
              ask(
                '使用此版本的正文替换当前草稿？保存后会生成新版本。',
                () => {
                  edit(old.body)
                  record()
                  older(undefined)
                  toggle(false)
                  setMode('edit')
                },
                '恢复到草稿',
              )
            }
          >
            <RotateCcw />
            恢复此版本
          </button>
        </div>
      ) : (
        <div className="modalfoot">
          <small>
            {body.length} 字符{changed ? ' · 未保存' : ''}
          </small>
          <div className="grow" />
          {mode === 'preview' ? (
            <button
              disabled={fail || loading}
              className="btn primary"
              onClick={() => setMode('edit')}
            >
              <Pencil />
              编辑文档
            </button>
          ) : (
            <button className="btn" onClick={() => setMode('preview')}>
              <Eye />
              预览
            </button>
          )}
          {(mode === 'edit' || changed) && (
            <button
              className={'btn ' + (mode === 'edit' ? 'primary' : '')}
              onClick={save}
              disabled={!name.trim() || busy || stale || loading || fail}
            >
              {busy ? '保存中…' : '保存文档'}
            </button>
          )}
        </div>
      )}
    </Surface>
  )
}
