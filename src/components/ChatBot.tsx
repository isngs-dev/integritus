import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { useApp } from '../store'
import { ask, historySize, type ApiMsg } from '../chat/engine'
import { getToken } from '../lib/session'

interface Turn { who: 'me' | 'ai'; text: string; error?: boolean }

const SUGGEST = [
  'Give me a quick summary of the whole dashboard',
  'Compare July vs August vs September: assignments and average score',
  'Which project has the highest average score?',
  'Which 5 states have the lowest scores?',
  'Which section of the forms is weakest?',
  'Who are the top shoppers by number of shops?',
]

/* ---------- a very small markdown renderer (headings, bold, lists, tables, code) ---------- */
const inline = (t: string): ReactNode[] =>
  t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) => (p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code> : <Fragment key={i}>{p}</Fragment>))
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())

function Md({ text }: { text: string }) {
  const lines = text.split('\n'), out: ReactNode[] = []
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (!l.trim()) continue
    if (/^\s*\|/.test(l) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? '')) {
      const head = cells(l), rows: string[][] = []
      i += 2
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]))
      i--
      out.push(<div className="cb-tw" key={i}><table><thead><tr>{head.map((h, k) => <th key={k}>{inline(h)}</th>)}</tr></thead><tbody>{rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody></table></div>)
    } else if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) {
      const ord = /^\s*\d+[.)]/.test(l), items: string[] = []
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*•]|\d+[.)])\s+/, ''))
      i--
      const L = ord ? 'ol' : 'ul'
      out.push(<L key={i}>{items.map((x, k) => <li key={k}>{inline(x)}</li>)}</L>)
    } else if (/^#{1,4}\s/.test(l)) out.push(<h4 key={i}>{inline(l.replace(/^#{1,4}\s+/, ''))}</h4>)
    else out.push(<p key={i}>{inline(l)}</p>)
  }
  return <>{out}</>
}

export default function ChatBot() {
  const { all } = useApp()
  const [open, setOpen] = useState(false)
  const [turns, setTurns] = useState<Turn[]>([])
  const [hist, setHist] = useState<ApiMsg[]>([])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState('')
  const [ready, setReady] = useState<boolean | null>(null)
  const [server, setServer] = useState(true) // false when the site is hosted without the Node server (plain static hosting)
  const end = useRef<HTMLDivElement>(null)
  const allRef = useRef(all)
  allRef.current = all

  useEffect(() => { if (open && ready === null) fetch('/api/status').then(r => r.json()).then(j => setReady(!!j.chat)).catch(() => { setServer(false); setReady(false) }) }, [open, ready])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [turns, step, open])

  const send = async (text: string) => {
    const t = text.trim()
    if (!t || busy) return
    setQ(''); setBusy(true); setTurns(x => [...x, { who: 'me', text: t }])
    try {
      const base = historySize(hist) > 250_000 ? [] : hist // a very long conversation starts fresh so it stays fast
      const r = await ask(base, t, allRef.current, setStep)
      setHist(r.history); setTurns(x => [...x, { who: 'ai', text: r.answer }])
    } catch (e) {
      setTurns(x => [...x, { who: 'ai', text: e instanceof Error ? e.message : 'Something went wrong.', error: true }])
    } finally { setBusy(false); setStep('') }
  }

  if (!open) return <button className="cb-fab" onClick={() => setOpen(true)} aria-label="Ask the AI assistant"><span>✦</span> Ask AI</button>

  const signedIn = !!getToken()
  return (
    <aside className="cb" role="dialog" aria-label="AI assistant">
      <header>
        <div><b>✦ Ask the dashboard</b><small>Answers come from your data, Jul – Sep 2026</small></div>
        <div className="cb-h">
          {turns.length > 0 && <button className="ghost" onClick={() => { setTurns([]); setHist([]) }}>New chat</button>}
          <button className="ghost" onClick={() => setOpen(false)} aria-label="Close">✕</button>
        </div>
      </header>
      <div className="cb-body">
        {ready === false && <div className="cb-note">{server ? 'The AI assistant is not switched on yet. The administrator needs to add the AI key on the server.' : 'The AI assistant needs the dashboard server. This site is running without it (static hosting), so the administrator must host it as a Node web service.'}</div>}
        {ready && !signedIn && <div className="cb-note">Please sign out and sign in again to use the assistant.</div>}
        {!turns.length && (
          <div className="cb-hello">
            <p>Ask anything about this dashboard: numbers, rankings, comparisons between months, projects or states, form scores, questions and answers.</p>
            <div className="cb-sug">{SUGGEST.map(s => <button key={s} onClick={() => void send(s)} disabled={busy || ready === false}>{s}</button>)}</div>
          </div>
        )}
        {turns.map((t, i) => <div key={i} className={`cb-m ${t.who} ${t.error ? 'err' : ''}`}>{t.who === 'ai' ? <Md text={t.text} /> : t.text}</div>)}
        {busy && <div className="cb-m ai cb-wait"><span className="cb-dots"><i /><i /><i /></span> {step}</div>}
        <div ref={end} />
      </div>
      <form className="cb-in" onSubmit={e => { e.preventDefault(); void send(q) }}>
        <textarea value={q} rows={1} placeholder="Ask a question…" onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(q) } }} />
        <button disabled={busy || !q.trim()}>Send</button>
      </form>
    </aside>
  )
}
