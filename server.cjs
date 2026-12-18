'use strict'
if (Number(process.versions.node.split('.')[0]) < 24) {
  console.error('协屿需要 Node.js 24 或更高版本，请在宝塔的 Node 版本管理器中切换版本。')
  process.exit(1)
}
process.umask(0o077)
process.chdir(__dirname)
const path = require('node:path')
const data = path.resolve(process.env.DATA_DIR || path.join(__dirname, 'var'))
process.env.DATA_DIR = data
const settings = path.join(data, 'config.env')
if (require('node:fs').existsSync(settings)) process.loadEnvFile(settings)
require('./dist/main.cjs')
