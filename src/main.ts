import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { auth, current, prepareSetup, recover } from './auth'
import { sql, check, Problem } from './db'
import { openSpace, read, write, json } from './api/space/server'
import { MAX_FILE } from './data'

if (process.argv[2] === 'recover') {
  recover()
  sql.close()
  process.exit(0)
}
const port = Number(process.env.PORT || 3210)
const bind = process.env.XIEYU_IN_CONTAINER === 'yes' ? '0.0.0.0' : '127.0.0.1'
const canonical = (process.env.PUBLIC_ORIGIN || '').replace(/\/$/, '')
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('请检查 PORT 设置')
if (canonical && (new URL(canonical).origin !== canonical || !canonical.startsWith('https://')))
  throw new Error('PUBLIC_ORIGIN 应为 https://域名，不能带子路径')
const publicFiles = new Map<string, { mime: string; bytes: Buffer }>()
for (const [path, mime] of Object.entries({
  '/': 'text/html; charset=utf-8',
  '/app.css': 'text/css; charset=utf-8',
  '/app.js': 'text/javascript; charset=utf-8',
  '/sky.svg': 'image/svg+xml',
  '/favicon.svg': 'image/svg+xml',
})) {
  publicFiles.set(path, {
    mime,
    bytes: readFileSync(join('public', path === '/' ? 'index.html' : path.slice(1))),
  })
}
prepareSetup()
function policy(res: ServerResponse) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; form-action 'self'; connect-src 'self'",
  )
  res.setHeader('Cache-Control', 'private, no-store')
}
async function send(response: Response, res: ServerResponse) {
  res.statusCode = response.status
  response.headers.forEach((v, k) => res.setHeader(k, v))
  if (response.body) await pipeline(Readable.fromWeb(response.body as any), res)
  else res.end()
}
function posting(req: IncomingMessage) {
  const origin = req.headers.origin
  check(req.headers['x-xieyu'] === '1' && origin, '请从本站页面提交。', 403)
  let from: URL
  try {
    from = new URL(origin)
  } catch {
    throw new Problem('请求来源无效', 403)
  }
  if (canonical) check(from.origin === canonical, '请使用配置的站点域名访问。', 403)
  else
    check(
      from.host.toLowerCase() === String(req.headers.host || '').toLowerCase(),
      '反向代理需要保留原始 Host，请检查站点配置。',
      403,
    )
  check(
    !req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin',
    '请求来源无效',
    403,
  )
  check(
    from.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(from.hostname),
    '请先为域名启用 HTTPS。',
    403,
  )
  return from.protocol === 'https:'
}
async function readBody(req: IncomingMessage, limit: number) {
  const size = Number(req.headers['content-length'] || 0)
  check(size <= limit, '上传内容超过大小限制', 413)
  const blocks: Buffer[] = []
  let n = 0
  for await (const part of req) {
    n += part.length
    if (n > limit) throw new Problem('上传内容超过大小限制', 413)
    blocks.push(part)
  }
  return new Uint8Array(Buffer.concat(blocks, n))
}
async function handle(incoming: IncomingMessage, res: ServerResponse) {
  policy(res)
  const url = new URL(incoming.url || '/', 'http://localhost')
  const { pathname } = url
  const method = incoming.method
  if (method === 'GET' || method === 'HEAD') {
    const file = publicFiles.get(pathname)
    if (file) {
      res.setHeader('Content-Type', file.mime)
      res.setHeader('Content-Length', file.bytes.length)
      if (pathname !== '/') res.setHeader('Cache-Control', 'public, max-age=600')
      res.end(method === 'GET' ? file.bytes : undefined)
      return
    }
    if (pathname === '/healthz') {
      await send(json({ ok: true }), res)
      return
    }
  }
  check(pathname === '/api/space' || pathname.startsWith('/api/auth/'), '地址不存在', 404)
  check(method === 'GET' || method === 'POST', '请求方法错误', 405)
  const secure = method === 'POST' ? posting(incoming) : false
  const headers = new Headers()
  for (const k of ['cookie', 'content-type', 'x-xieyu'])
    if (incoming.headers[k]) headers.set(k, String(incoming.headers[k]))
  const req0 = new Request(url, { method, headers })
  const inSpace = pathname === '/api/space'
  if (inSpace) current(req0)
  if (method === 'POST') {
    const typ = headers.get('content-type') || ''
    check(
      typ.startsWith('application/json') || (inSpace && typ.startsWith('multipart/form-data')),
      '提交格式不正确',
      415,
    )
  }
  const limit = inSpace
    ? headers.get('content-type')?.startsWith('multipart')
      ? MAX_FILE + 128 * 1024
      : 2 * 1024 * 1024
    : 8192
  const req =
    method === 'POST'
      ? new Request(url, { method, headers, body: await readBody(incoming, limit) })
      : req0
  if (!inSpace) {
    const ip = String(
      incoming.headers['x-real-ip'] || incoming.socket.remoteAddress || 'local',
    ).slice(0, 80)
    await send(await auth(pathname.slice('/api/auth/'.length), req, ip, secure), res)
    return
  }
  const actor = current(req)
  if (method === 'POST' && incoming.headers['x-xieyu-actor'])
    check(incoming.headers['x-xieyu-actor'] === actor.id, '登录账号已改变，请刷新后再试。', 409)
  const state = await openSpace(actor.id)
  await send(await (method === 'GET' ? read(req, state) : write(req, state)), res)
}
const server = createServer(async (req, res) => {
  try {
    await handle(req, res)
  } catch (e) {
    if (res.headersSent || res.destroyed) {
      res.destroy()
      return
    }
    let status = 500,
      message = '操作失败，请检查服务日志或稍后重试。'
    if (e instanceof Problem) {
      status = e.status
      message = e.message
    } else if (e instanceof z.ZodError || e instanceof SyntaxError) {
      status = 400
      message = '请检查邮箱、必填项与密码长度。'
    } else if (String(e).includes('OSS_')) {
      status = 502
      message = '阿里云 OSS 请求失败，请检查配置与权限。'
    } else if ((e as any)?.code === 'ENOENT') {
      status = 404
      message = '找不到此文件，请检查本地存储目录。'
    } else
      console.error(
        '请求处理失败',
        new Date().toISOString(),
        (e as Error)?.name,
        (e as any)?.code || '',
      )
    await send(json({ error: message }, status), res).catch(() => res.destroy())
  }
})
server.requestTimeout = 125000
server.headersTimeout = 30000
server.listen(port, bind, () => console.log('协屿服务已启动 http://' + bind + ':' + port))
function stop() {
  server.close(() => {
    sql.close()
    process.exit(0)
  })
  server.closeIdleConnections()
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
