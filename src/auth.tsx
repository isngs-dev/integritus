import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react'
import { AUTH_KEY as KEY } from './lib/session'

/* Login gate. The password is never stored in the code: only a salted PBKDF2 hash (VITE_AUTH_HASH, made by `npm run set-password`). */
const EMAIL = (import.meta.env.VITE_AUTH_EMAIL as string | undefined)?.trim().toLowerCase() || 'it@isngs.com'
const HASH = (import.meta.env.VITE_AUTH_HASH as string | undefined)?.trim() || ''
const LOCK = 'ig.lock'
const App = lazy(() => import('./App')) // the dashboard code is only downloaded after a successful sign-in

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map(x => x.toString(16).padStart(2, '0')).join('')
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map(h => parseInt(h, 16)))
const fp = () => HASH.slice(-12) // a new password invalidates every old session

async function verify(pw: string): Promise<boolean> {
  const [, it, salt, want] = HASH.split(':')
  if (!it || !salt || !want) return false
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits'])
  const got = hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(salt), iterations: Number(it) }, key, 256))
  let d = 0; for (let i = 0; i < want.length; i++) d |= got.charCodeAt(i) ^ want.charCodeAt(i)
  return d === 0 && got.length === want.length
}

const read = (s: Storage) => { try { const v = JSON.parse(s.getItem(KEY) ?? 'null'); return v && v.exp > Date.now() && v.fp === fp() } catch { return false } }
const signedIn = () => !!HASH && (read(sessionStorage) || read(localStorage))

type View = 'login' | 'forgot'

function Login({ onOk }: { onOk: () => void }) {
  const [view, setView] = useState<View>('login')
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [show, setShow] = useState(false)
  const [keep, setKeep] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    const t = () => { try { const l = JSON.parse(localStorage.getItem(LOCK) ?? 'null'); setWait(l && l.until > Date.now() ? Math.ceil((l.until - Date.now()) / 1000) : 0) } catch { setWait(0) } }
    t(); const id = setInterval(t, 1000); return () => clearInterval(id)
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || wait > 0) return
    setBusy(true); setErr('')
    const ok = email.trim().toLowerCase() === EMAIL && await verify(pw)
    if (ok) {
      localStorage.removeItem(LOCK)
      // the server hands out a token for the AI assistant (absent when there is no server, e.g. a plain static host)
      const tok = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: email.trim(), password: pw, keep }) })
        .then(r => (r.ok ? r.json() : null)).then(j => (j?.token as string | undefined)).catch(() => undefined)
      const v = JSON.stringify({ exp: Date.now() + (keep ? 7 * 864e5 : 12 * 36e5), fp: fp(), tok })
      ;(keep ? localStorage : sessionStorage).setItem(KEY, v)
      onOk(); return
    }
    let n = 1; try { n = (JSON.parse(localStorage.getItem(LOCK) ?? 'null')?.n ?? 0) + 1 } catch { /* ignore */ }
    const until = n >= 5 ? Date.now() + Math.min(300, 15 * 2 ** (n - 5)) * 1000 : 0 // 5 wrong tries, then a growing pause
    localStorage.setItem(LOCK, JSON.stringify({ n, until }))
    setErr('Incorrect email or password.'); setPw(''); setBusy(false)
  }

  const mail = `mailto:${EMAIL}?subject=${encodeURIComponent('Integritus Analytics: password reset request')}&body=${encodeURIComponent(`Please reset the password for ${email.trim() || EMAIL}.`)}`

  return (
    <div className="login">
      <div className="login-card">
        <img className="login-logo" src={`${import.meta.env.BASE_URL}favicon.png`} alt="" />
        <h1>Integritus Analytics</h1>
        <p className="login-sub">Confidential. Authorised users only.</p>

        {!HASH ? (
          <div className="login-err">Login is not set up yet. Run <code>npm run set-password</code>, then restart the app.</div>
        ) : view === 'login' ? (
          <form onSubmit={submit} autoComplete="on">
            <label>Email<input type="email" name="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com" required autoFocus /></label>
            <label>Password
              <span className="login-pw">
                <input type={show ? 'text' : 'password'} name="password" autoComplete="current-password" value={pw} onChange={e => setPw(e.target.value)} placeholder="Password" required />
                <button type="button" className="login-eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
              </span>
            </label>
            <div className="login-row">
              <label className="login-keep"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} /> Keep me signed in</label>
              <button type="button" className="login-link" onClick={() => { setView('forgot'); setErr('') }}>Forgot password?</button>
            </div>
            {err && <div className="login-err" role="alert">{err}</div>}
            {wait > 0 && <div className="login-err" role="alert">Too many attempts. Try again in {wait}s.</div>}
            <button className="login-go" disabled={busy || wait > 0}>{busy ? 'Checking…' : 'Sign in'}</button>
          </form>
        ) : (
          <div className="login-forgot">
            <h2>Forgot password</h2>
            <p>For security the password can only be reset by the administrator. Enter your email and send the request.</p>
            <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com" /></label>
            <a className="login-go" href={mail}>Email reset request</a>
            <button type="button" className="login-link" onClick={() => setView('login')}>← Back to sign in</button>
          </div>
        )}
      </div>
    </div>
  )
}

export default function AuthGate() {
  const [ok, setOk] = useState(signedIn)
  if (!ok) return <Login onOk={() => setOk(true)} />
  return <Suspense fallback={<div className="loading"><div className="spin" /></div>}><App /></Suspense>
}
