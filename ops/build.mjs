import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { writeFileSync, readFileSync } from 'node:fs'
const common = {
  bundle: true,
  legalComments: 'eof',
  charset: 'utf8',
  define: { 'process.env.NODE_ENV': '"production"' },
}
await build({
  ...common,
  entryPoints: ['src/client.tsx'],
  outfile: 'public/app.js',
  jsx: 'automatic',
  external: ['/sky.svg'],
  target: 'es2020',
  minify: true,
})
await build({
  ...common,
  entryPoints: ['src/main.ts'],
  outfile: 'dist/main.cjs',
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  loader: { '.sql': 'text' },
})
const hash = createHash('sha256')
  .update(readFileSync('public/app.js'))
  .update(readFileSync('public/app.css'))
  .digest('hex')
  .slice(0, 12)
writeFileSync(
  'public/index.html',
  '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#6255e7"><meta name="referrer" content="no-referrer"><title>协屿 · 团队工作台</title><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/app.css?v=' +
    hash +
    '"></head><body><div id="root"><div class="gate">正在打开团队空间…</div></div><noscript>请启用 JavaScript 以使用协屿。</noscript><script src="/app.js?v=' +
    hash +
    '" defer></script></body></html>',
)
console.log('已生成独立部署文件。')
