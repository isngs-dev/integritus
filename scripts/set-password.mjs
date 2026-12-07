// Sets the dashboard login password. The password is typed here (hidden) and never leaves this machine:
// only a salted PBKDF2 hash is written to .env.local (and printed, so it can be pasted into the host's environment variables).
import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const ITER = 210000
const ask = q => new Promise(res => {
  process.stdout.write(q)
  const stdin = process.stdin
  let buf = ''
  stdin.setRawMode?.(true); stdin.resume(); stdin.setEncoding('utf8')
  const on = ch => {
    for (const c of ch) {
      if (c === '\r' || c === '\n') { stdin.setRawMode?.(false); stdin.pause(); stdin.off('data', on); process.stdout.write('\n'); return res(buf) }
      if (c === '\u0003') process.exit(1)
      if (c === '\u007f' || c === '\b') buf = buf.slice(0, -1); else buf += c
    }
  }
  stdin.on('data', on)
})

const p1 = await ask('New password (min 10 characters): ')
if (p1.length < 10) { console.error('Too short: use at least 10 characters.'); process.exit(1) }
const p2 = await ask('Repeat password: ')
if (p1 !== p2) { console.error('The two passwords do not match.'); process.exit(1) }

const salt = randomBytes(16)
const hash = pbkdf2Sync(p1, salt, ITER, 32, 'sha256')
const value = `pbkdf2:${ITER}:${salt.toString("hex")}:${hash.toString("hex")}`

const file = '.env.local'
const lines = existsSync(file) ? readFileSync(file, 'utf8').split(/\r?\n/).filter(l => l && !l.startsWith('VITE_AUTH_HASH=')) : []
lines.push(`VITE_AUTH_HASH=${value}`)
writeFileSync(file, lines.join('\n') + '\n')

console.log('\nPassword saved to .env.local (this file is git-ignored).')
console.log('For the live site, add this environment variable on your host (e.g. Render -> Environment) and redeploy:\n')
console.log(`VITE_AUTH_HASH=${value}\n`)
