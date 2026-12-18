import { writeFile, readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { uploads } from '../../db'
const env = process.env
function filePath(doc: Doc) {
  if (!/^[0-9a-f-]{36}$/.test(doc.id)) throw Error('Invalid object identifier')
  return join(uploads, doc.id)
}
import type { Doc } from '../../data'

type Settings = {
  OSS_BUCKET?: string
  OSS_REGION?: string
  OSS_ACCESS_KEY_ID?: string
  OSS_ACCESS_KEY_SECRET?: string
  OSS_SECURITY_TOKEN?: string
}
function config() {
  const e = env as Settings
  const bucket = e.OSS_BUCKET?.trim(),
    region = e.OSS_REGION?.trim(),
    id = e.OSS_ACCESS_KEY_ID,
    secret = e.OSS_ACCESS_KEY_SECRET,
    token = e.OSS_SECURITY_TOKEN
  if (
    !bucket ||
    !region ||
    !id ||
    !secret ||
    !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
    !/^[a-z]{2}[a-z0-9-]{2,38}$/.test(region)
  )
    return null
  return { bucket, region, id, secret, token }
}
export const isOSS = () => !!config()
const keyFor = (file: Doc) => 'xieyu/files/' + file.id
const encoder = new TextEncoder()
const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
async function mac(key: BufferSource, value: string) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ])
  return crypto.subtle.sign('HMAC', k, encoder.encode(value))
}
// Only service-created UUID keys are used in paths. OSS V4 signing stays on the server.
async function oss(method: 'PUT' | 'GET' | 'DELETE', key: string, body?: ArrayBuffer) {
  const conf = config()
  if (!conf) throw new Error('OSS_UNCONFIGURED')
  const { region, bucket, secret, id, token } = conf
  const stamp = new Date()
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}/, ''),
    date = stamp.slice(0, 8)
  const host = bucket + '.oss-' + region + '.aliyuncs.com',
    scope = [date, region, 'oss', 'aliyun_v4_request'].join('/')
  const headers: Record<string, string> = {
    'x-oss-content-sha256': 'UNSIGNED-PAYLOAD',
    'x-oss-date': stamp,
  }
  if (token) headers['x-oss-security-token'] = token
  if (method === 'PUT') headers['content-type'] = 'application/octet-stream'
  const canonical = [
    method,
    '/' + bucket + '/' + key,
    '',
    Object.keys(headers)
      .sort()
      .map((h) => h + ':' + headers[h] + '\n')
      .join(''),
    '',
    'UNSIGNED-PAYLOAD',
  ].join('\n')
  const hashed = hex(await crypto.subtle.digest('SHA-256', encoder.encode(canonical)))
  const text = ['OSS4-HMAC-SHA256', stamp, scope, hashed].join('\n')
  let k = await mac(encoder.encode('aliyun_v4' + secret), date)
  for (const next of [region, 'oss', 'aliyun_v4_request']) k = await mac(k, next)
  headers.Authorization =
    'OSS4-HMAC-SHA256 Credential=' + id + '/' + scope + ', Signature=' + hex(await mac(k, text))
  const response = await fetch('https://' + host + '/' + key, {
    method,
    headers,
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
  })
  if (!response.ok) throw new Error('OSS_HTTP_' + response.status)
  return response
}
export async function putFile(file: Doc, body: ArrayBuffer) {
  if (file.storage === 'oss') {
    await oss('PUT', keyFor(file), body)
    return
  }
  await writeFile(filePath(file), new Uint8Array(body), { flag: 'wx', mode: 0o600 })
}
export async function getFile(file: Doc) {
  if (file.storage === 'oss') return (await oss('GET', keyFor(file))).body
  return (await readFile(filePath(file))) as unknown as BodyInit
}
export async function removeFile(file: Doc) {
  if (file.storage === 'oss') {
    await oss('DELETE', keyFor(file))
    return
  }
  await unlink(filePath(file))
}
