import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve, sep, extname } from 'node:path'
import { spawn } from 'node:child_process'

const root = resolve('dist')
const origin = 'http://127.0.0.1:43827'
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'}
const server = createServer(async (req, res) => {
  try {
    const page = decodeURIComponent(new URL(req.url, origin).pathname)
    const path = resolve(root, '.' + (page === '/' ? '/index.html' : page))
    if (!path.startsWith(root + sep)) throw new Error()
    const bytes = await readFile(path)
    res.writeHead(200, {'Content-Type': mime[extname(path)] || 'application/octet-stream', 'Cache-Control':'no-cache'})
    res.end(bytes)
  } catch {
    res.writeHead(404)
    res.end()
  }
})
server.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? '既に起動中です。ブラウザで ' + origin + ' を開いてください。' : error.message)
  process.exitCode = 1
})
server.listen(43827, '127.0.0.1', () => {
  console.log('麻雀成績帳 ' + origin + '\nこの画面を閉じると終了します。')
  if (process.platform === 'win32' && !process.argv.includes('--no-open'))
    spawn('rundll32.exe', ['url.dll,FileProtocolHandler', origin], {detached:true,stdio:'ignore'}).unref()
})
