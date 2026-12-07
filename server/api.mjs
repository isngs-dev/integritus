// Small API used by the dashboard: sign-in token + the AI assistant proxy.
// The Anthropic key lives only here (environment variable ANTHROPIC_API_KEY), never in the browser.
import Anthropic from '@anthropic-ai/sdk'
import { createHmac, pbkdf2Sync, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'

const SPEC = JSON.parse(readFileSync(new URL('../src/chat/chat-spec.json', import.meta.url), 'utf8'))
const env = k => (process.env[k] ?? '').trim()
const hash = () => env('AUTH_HASH') || env('VITE_AUTH_HASH')
const email = () => (env('AUTH_EMAIL') || env('VITE_AUTH_EMAIL') || 'it@isngs.com').toLowerCase()
const model = () => env('CHAT_MODEL') || 'claude-opus-5-5'
const FALLBACK_MODELS = ['claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5', 'claude-fable-5-2', 'claude-fable-5-1']
const secret = () => `${hash()}|ig-session`

const b64 = b => Buffer.from(b).toString('base64url')
const sign = p => createHmac('sha256', secret()).update(p).digest('base64url')
const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }

function checkPassword(pw) {
  const [, it, salt, want] = hash().split(':')
  if (!it || !salt || !want) return false
  const got = pbkdf2Sync(String(pw), Buffer.from(salt, 'hex'), Number(it), 32, 'sha256').toString('hex')
  return same(got, want)
}
const makeToken = days => { const p = b64(JSON.stringify({ e: email(), exp: Date.now() + days * 864e5 })); return { token: `${p}.${sign(p)}`, exp: Date.now() + days * 864e5 } }
function tokenOk(t) {
  if (!t || !hash()) return false
  const [p, s] = t.split('.')
  if (!p || !s || !same(sign(p), s)) return false
  try { return JSON.parse(Buffer.from(p, 'base64url').toString()).exp > Date.now() } catch { return false }
}

/* ---- tiny in-memory rate limiter ---- */
const hits = new Map()
function limited(key, max, windowMs) {
  const now = Date.now(), list = (hits.get(key) ?? []).filter(t => now - t < windowMs)
  list.push(now); hits.set(key, list)
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some(t => now - t < windowMs)) hits.delete(k)
  return list.length > max
}

const send = (res, code, obj) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(obj)) }
function body(req, maxBytes) {
  return new Promise((ok, no) => {
    let n = 0; const parts = []
    req.on('data', c => { n += c.length; if (n > maxBytes) { no(new Error('too large')); req.destroy() } else parts.push(c) })
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(parts).toString() || '{}')) } catch (e) { no(e) } })
    req.on('error', no)
  })
}
const ip = req => (req.headers['x-forwarded-for']?.toString().split(',')[0] ?? req.socket.remoteAddress ?? '').trim()

let client
const anthropic = () => (client ??= new Anthropic({ apiKey: env('ANTHROPIC_API_KEY') }))

export async function handle(req, res) {
  const path = (req.url ?? '').split('?')[0].replace(/^\/api/, '') || '/'
  try {
    if (path === '/status' && req.method === 'GET') return send(res, 200, { chat: !!env('ANTHROPIC_API_KEY') && !!hash(), model: model() })

    if (path === '/login' && req.method === 'POST') {
      if (!hash()) return send(res, 503, { error: 'Login is not set up on the server.' })
      if (limited(`login:${ip(req)}`, 10, 15 * 60e3)) return send(res, 429, { error: 'Too many attempts. Try again later.' })
      const b = await body(req, 10_000)
      if (String(b.email ?? '').trim().toLowerCase() !== email() || !checkPassword(b.password ?? '')) return send(res, 401, { error: 'Incorrect email or password.' })
      return send(res, 200, makeToken(b.keep ? 7 : 0.5))
    }

    if (path === '/chat' && req.method === 'POST') {
      const tok = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
      if (!tokenOk(tok)) return send(res, 401, { error: 'Please sign in again to use the assistant.' })
      if (!env('ANTHROPIC_API_KEY')) return send(res, 503, { error: 'The AI assistant is not configured yet (ANTHROPIC_API_KEY is missing on the server).' })
      if (limited(`chat:${tok.slice(-16)}`, 90, 10 * 60e3)) return send(res, 429, { error: 'Too many questions in a short time. Please wait a few minutes.' })
      const b = await body(req, 3_000_000)
      const messages = b.messages
      if (!Array.isArray(messages) || !messages.length || messages.length > 80 || messages[0]?.role !== 'user') return send(res, 400, { error: 'Bad request.' })

      const m = model()
      const params = {
        model: m, max_tokens: 16000,
        system: SPEC.system, tools: SPEC.tools, messages,
        thinking: { type: 'adaptive' },
        output_config: { effort: env('CHAT_EFFORT') || 'medium' },
        cache_control: { type: 'ephemeral' },
      }
      if (FALLBACK_MODELS.includes(m)) { params.betas = ['server-side-fallback-2026-07-01']; params.fallbacks = 'default' }
      const r = await anthropic().beta.messages.create(params)
      if (r.stop_reason === 'refusal') return send(res, 200, { content: [{ type: 'text', text: 'I cannot help with that request.' }], stop_reason: 'end_turn' })
      return send(res, 200, { content: r.content, stop_reason: r.stop_reason })
    }
    return send(res, 404, { error: 'Not found' })
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return send(res, 503, { error: 'The AI key on the server was rejected. Please check ANTHROPIC_API_KEY.' })
    if (e instanceof Anthropic.RateLimitError) return send(res, 429, { error: 'The AI service is busy. Please try again in a minute.' })
    if (e instanceof Anthropic.BadRequestError) { console.error('chat 400:', e.message); return send(res, 502, { error: 'The AI service rejected the request.' }) }
    if (e instanceof Anthropic.APIError) { console.error('chat api error', e.status, e.message); return send(res, 502, { error: 'The AI service had a problem. Please try again.' }) }
    console.error('api error', e)
    return send(res, 400, { error: 'Bad request.' })
  }
}
