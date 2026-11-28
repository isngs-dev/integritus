import { Fragment, useEffect, useState } from 'react'
import { answerRows, spOf, type SpRec } from '../lib/speedway'
import { surveyOf, uAnswerRows, type Survey, type UForm } from '../lib/usls'
import { useApp } from '../store'
import { formsByShop, fmtPct, latestForm, scoreColor, type FormRec, type ListRow } from '../lib/forms'
import { fmtDate } from '../lib/dates'
import { DataTable, statusColor, type Col } from './ui'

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

/** Popup list opened by the KPI cards: every form behind the number, each one opens its pages. */
export function FormListModal() {
  const { formList, setFormList, openForm, setOpenForm } = useApp()
  useEffect(() => {
    if (!formList) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && !openForm && setFormList(null)
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [formList, openForm, setFormList])
  if (!formList) return null
  const cols: Col<ListRow>[] = [
    { key: 'open', label: 'Form', get: r => (r.open ? 'open' : null), render: r => (r.open ? <button className="primary sm" onClick={() => setOpenForm(r.open)}>Open ↗</button> : <span className="na">no form</span>) },
    { key: 'id', label: 'Shop ID', get: r => r.rec?.shopId ?? r.f?.shopId ?? null },
    { key: 'proj', label: 'Project / Form', get: r => r.rec?.formName ?? r.f?.title ?? null },
    { key: 'shop', label: 'Shop', get: r => (r.rec ? `${r.rec.shopCode} ${r.rec.shopName}`.trim() : null) },
    { key: 'st', label: 'State', get: r => r.rec?.state ?? null },
    { key: 'shopper', label: 'Shopper', get: r => r.rec?.shopper ?? r.f?.shopper ?? null },
    { key: 'status', label: 'Status', get: r => r.rec?.status ?? null, render: r => (r.rec ? <span className="badge" style={{ background: statusColor(r.rec.status) + '22', color: statusColor(r.rec.status) }}>{r.rec.status}</span> : <span className="na">-</span>) },
    { key: 'v', label: 'Version', get: r => r.f?.v ?? null, num: true, render: r => (r.f ? `Form ${r.f.v}` : <span className="na">-</span>) },
    { key: 'score', label: 'Score', get: r => r.f?.pct ?? null, num: true, render: r => (r.f ? <b style={{ color: scoreColor(r.f.pct) }}>{fmtPct(r.f.pct)}</b> : <span className="na">-</span>) },
  ]
  return (
    <div className="modal" onClick={() => setFormList(null)}>
      <div className="modal-b formlist" onClick={e => e.stopPropagation()}>
        <div className="fv-head">
          <div><h3>{formList.title}</h3><p className="muted">{formList.rows.length.toLocaleString()} {formList.sub ?? 'rows'} · click “Open form” to see the actual form pages</p></div>
          <button className="ghost" onClick={() => setFormList(null)} aria-label="Close">✕</button>
        </div>
        <DataTable rows={formList.rows} cols={cols} rowKey={r => r.key} pageSize={12} />
      </div>
    </div>
  )
}

/** US LawShield forms: Information + Question list view built from the answers read out of the PDF. */
function UslsAnswers({ f, u, sv }: { f: FormRec; u: UForm; sv: Survey }) {
  const rows = uAnswerRows(u, sv)
  const secs = [...(sv.qs.some(q => q.section === 'General Information') ? ['General Information'] : []), ...sv.sections]
  return (
    <>
      <h4>Form details <small className="muted">(analytic view of the answers)</small></h4>
      <div className="fv-grid fv-info">
        <Field k="ID #" v={f.shopId} />
        <Field k="Company / Survey" v={f.title} />
        <Field k="Report date" v={fmtDate(f.repDate)} />
        {u.biz && <Field k="Partner" v={u.biz} />}
        {(u.city || u.st) && <Field k="City, state" v={[u.city, u.st].filter(Boolean).join(', ')} />}
        {u.mi != null && <Field k="Vehicle mileage" v={`${u.mi.toLocaleString()} mi`} />}
        <Field k="Overall score" v={`${fmtPct(f.pct)} (${f.got ?? '-'}/${f.max ?? '-'})`} />
      </div>
      <table className="fv-qa">
        <thead><tr><th>Question</th><th>Answer</th><th>Points</th></tr></thead>
        <tbody>
          {secs.map(sec => {
            const s = f.sections.find(x => x.n === sec)
            return (
              <Fragment key={sec}>
                <tr className="fv-qsec"><td colSpan={3}>{sec}{s?.p != null ? ` — ${fmtPct(s.p)} (${s.g}/${s.m})` : ''}</td></tr>
                {rows.filter(r => r.q.section === sec).map(r => (
                  <tr key={r.q.id}>
                    <td>{r.q.label}</td>
                    <td className="fv-a">{r.a}</td>
                    <td>{r.pts ? <b style={{ color: r.pts[0] === r.pts[1] ? '#1e8e4e' : '#a1422b' }}>{r.pts[0]}/{r.pts[1]}</b> : <span className="na">-</span>}</td>
                  </tr>
                ))}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

function Field({ k, v }: { k: string; v: string }) { return <div><span className="muted">{k}</span><b>{v}</b></div> }

/** Speedway forms: the form rebuilt as a clean "Information + Question list" view (answers read from the PDF). */
function SpeedwayAnswers({ f, sp }: { f: FormRec; sp: SpRec }) {
  const rows = answerRows(sp)
  const dv = f.sections.find(s => s.n === 'Delivery Verification')
  const secs = ['General Information', 'Delivery Verification'] as const
  return (
    <>
      <h4>Form details <small className="muted">(analytic view of the answers)</small></h4>
      <div className="fv-grid fv-info">
        <Field k="ID #" v={f.shopId} />
        <Field k="Company / Survey" v={f.title} />
        <Field k="Report date" v={fmtDate(f.repDate)} />
        <Field k="Location" v={`7-ELEVEN ${sp.store ?? '-'}`} />
        <Field k="City, state" v={[sp.city, sp.st].filter(Boolean).join(', ') || '-'} />
        <Field k="Overall score" v={`${fmtPct(f.pct)} (${f.got ?? '-'}/${f.max ?? '-'})`} />
      </div>
      <table className="fv-qa">
        <thead><tr><th>Question</th><th>Answer</th><th>Points</th></tr></thead>
        <tbody>
          {secs.map(sec => (
            <Fragment key={sec}>
              <tr className="fv-qsec"><td colSpan={3}>{sec}{sec === 'Delivery Verification' && dv?.p != null ? ` — ${fmtPct(dv.p)} (${dv.g}/${dv.m})` : ''}</td></tr>
              {rows.filter(r => r.q.section === sec).map(r => (
                <tr key={r.q.key}>
                  <td>{r.q.label}</td>
                  <td className="fv-a">{r.a}</td>
                  <td>{r.pts ? <b style={{ color: r.pts[0] === r.pts[1] ? '#1e8e4e' : '#a1422b' }}>{r.pts[0]}/{r.pts[1]}</b> : <span className="na">-</span>}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </>
  )
}

export default function FormViewer() {
  const { openForm, setOpenForm, all } = useApp()
  const [sid, vq] = (openForm ?? '').split('|')
  const versions = openForm ? formsByShop.get(sid) ?? [] : []
  const [vi, setVi] = useState(0)
  const [text, setText] = useState<string | null>(null)
  const [showText, setShowText] = useState(false)
  const [lb, setLb] = useState<number | null>(null) // open page in the lightbox (1-based)
  useEffect(() => { const k = vq ? versions.findIndex(x => String(x.v) === vq) : -1; setVi(k >= 0 ? k : Math.max(0, versions.length - 1)); setShowText(false); setText(null); setLb(null) }, [openForm]) // eslint-disable-line react-hooks/exhaustive-deps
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
    const np = versions[Math.min(vi, versions.length - 1)]?.np ?? 0
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (lb != null) setLb(null); else setOpenForm(null) }
      else if (lb != null && e.key === 'ArrowRight') setLb(p => Math.min(np, (p ?? 1) + 1))
      else if (lb != null && e.key === 'ArrowLeft') setLb(p => Math.max(1, (p ?? 1) - 1))
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [openForm, setOpenForm, lb, vi, versions])
  if (!openForm || !f) return null
  const rec = all.find(r => r.shopId === sid && !r.demo)
  const scored = f.sections.filter(s => s.p != null)
  const np = f.np ?? 0
  const src = (i: number) => `${import.meta.env.BASE_URL}formpages/${f.id}/${i}.webp`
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
        <h4>Form pages {np > 0 && <small className="muted">({np} pages · click a page to open it)</small>}</h4>
        {np > 0 ? (
          <div className="fv-pages">{Array.from({ length: np }, (_, i) => i + 1).map(i => (
            <button key={i} className="fv-thumb" onClick={() => setLb(i)} title={`Open page ${i}`}><img src={src(i)} loading="lazy" alt={`Form ${f.shopId} page ${i}`} /><span>{i}</span></button>
          ))}</div>
        ) : <p className="muted">Page images are not available for this form.</p>}
        {spOf(f.id) && <SpeedwayAnswers f={f} sp={spOf(f.id)!} />}
        {(() => { const sv = surveyOf(f); return sv ? <UslsAnswers f={f} u={sv.forms[f.id]} sv={sv} /> : null })()}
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
      {lb != null && np > 0 && (
        <div className="lightbox" onClick={e => { e.stopPropagation(); setLb(null) }}>
          <div className="lb-bar" onClick={e => e.stopPropagation()}>
            <button className="ghost" disabled={lb <= 1} onClick={() => setLb(lb - 1)}>‹ Prev</button>
            <span>{f.title} · Form {f.v} · page {lb} / {np}</span>
            <button className="ghost" disabled={lb >= np} onClick={() => setLb(lb + 1)}>Next ›</button>
            <a className="ghost" href={src(lb)} target="_blank" rel="noreferrer">Open image ↗</a>
            <button className="ghost" onClick={() => setLb(null)}>✕</button>
          </div>
          <div className="lb-img" onClick={e => e.stopPropagation()}><img src={src(lb)} alt={`Page ${lb}`} /></div>
        </div>
      )}
    </div>
  )
}
