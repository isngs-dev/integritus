import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { formsByShop, fmtPct, latestForm, scoreColor, type FormRec } from '../lib/forms'
import { fmtDate } from '../lib/dates'

/** Table cell: score of the latest form + button(s) that open the viewer. */
export function FormCell({ shopId }: { shopId: string }) {
  const { setOpenForm } = useApp()
  const f = latestForm(shopId)
  if (!f) return <span className="na" title="No form PDF for this shop">-</span>
  const n = formsByShop.get(String(shopId))!.length
  return (
    <button className="ghost sm formbtn" onClick={() => setOpenForm(String(shopId))} title="Open form">
      <b style={{ color: scoreColor(f.pct) }}>{fmtPct(f.pct)}</b> · {n} form{n > 1 ? 's' : ''} ↗
    </button>
  )
}

function Field({ k, v }: { k: string; v: string }) { return <div><span className="muted">{k}</span><b>{v}</b></div> }

export default function FormViewer() {
  const { openForm, setOpenForm, all } = useApp()
  const versions = openForm ? formsByShop.get(openForm) ?? [] : []
  const [vi, setVi] = useState(0)
  const [text, setText] = useState<string | null>(null)
  const [showText, setShowText] = useState(false)
  useEffect(() => { setVi(Math.max(0, versions.length - 1)); setShowText(false); setText(null) }, [openForm]) // eslint-disable-line react-hooks/exhaustive-deps
  const f: FormRec | undefined = versions[Math.min(vi, versions.length - 1)]
  useEffect(() => {
    if (!showText || !f) return
    let live = true
    setText(null)
    fetch(`${import.meta.env.BASE_URL}forms/${f.id}.txt`).then(r => (r.ok ? r.text() : Promise.reject(r.status))).then(t => live && setText(t)).catch(() => live && setText('Could not load the full form text.'))
    return () => { live = false }
  }, [showText, f?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!openForm) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setOpenForm(null)
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [openForm, setOpenForm])
  if (!openForm || !f) return null
  const rec = all.find(r => r.shopId === openForm && !r.demo)
  const scored = f.sections.filter(s => s.p != null)
  return (
    <div className="modal" onClick={() => setOpenForm(null)}>
      <div className="modal-b formview" onClick={e => e.stopPropagation()}>
        <div className="fv-head">
          <div>
            <h3>{f.title}</h3>
            <p className="muted">Shop ID {f.shopId}{rec ? ` · ${rec.shopCode} ${rec.shopName}${rec.state ? ', ' + rec.state : ''}` : ' · not in the assignment sheet'}</p>
          </div>
          <button className="ghost" onClick={() => setOpenForm(null)} aria-label="Close">✕</button>
        </div>
        {versions.length > 1 && (
          <div className="seg fv-tabs">{versions.map((x, i) => <button key={x.id} className={i === vi ? 'on' : ''} onClick={() => { setVi(i); setShowText(false) }}>Form {x.v}</button>)}</div>
        )}
        <div className="fv-score">
          <div className="fv-big" style={{ color: scoreColor(f.pct) }}>{fmtPct(f.pct)}</div>
          <div><b>Overall score</b><br /><span className="muted">{f.got ?? '-'} / {f.max ?? '-'} points{f.groupAvg != null ? ` · group avg ${f.groupAvg}%` : ''}</span></div>
        </div>
        <div className="fv-grid">
          <Field k="Shopper" v={f.shopper} />
          <Field k="Status" v={rec?.status ?? '-'} />
          <Field k="Due date" v={fmtDate(f.dueDate)} />
          <Field k="Shop date" v={fmtDate(f.shopDate)} />
          <Field k="Submitted" v={fmtDate(f.subDate)} />
          <Field k="Reporting date" v={fmtDate(f.repDate)} />
          <Field k="Pages" v={String(f.pages)} />
          <Field k="Source file" v={f.file} />
        </div>
        <h4>Section scores</h4>
        <div className="fv-secs">
          {f.sections.map(s => (
            <div key={s.n} className="fv-sec">
              <span>{s.n}</span>
              {s.p == null ? <em className="muted">not scored</em> : <><div className="fv-bar"><i style={{ width: `${Math.min(100, s.p)}%`, background: scoreColor(s.p) }} /></div><b>{fmtPct(s.p)} <small className="muted">({s.g}/{s.m})</small></b></>}
            </div>
          ))}
          {!scored.length && <p className="muted">This form has no scored sections.</p>}
        </div>
        <h4>Comments</h4>
        <p className="fv-narr">{f.narrative ?? <span className="na">-</span>}</p>
        <button className="ghost" onClick={() => setShowText(s => !s)}>{showText ? 'Hide' : 'Show'} full form text</button>
        {showText && <pre className="fv-text">{text ?? 'Loading…'}</pre>}
      </div>
    </div>
  )
}
