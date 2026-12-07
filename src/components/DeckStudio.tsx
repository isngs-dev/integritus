import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../store'
import { monthLabel, monthOf } from '../lib/dates'
import { C, H, W, blankSlide, buildDeck, deleteDeck, exportPdf, exportPptx, loadDecks, newText, saveDeck, uid, type BarRow, type Deck, type El, type Slide } from '../lib/deck'

const PX = 96 // 1 inch on the 1280 x 720 stage

/* ---------- one slide, drawn on the stage (also used for the thumbnails and the slideshow) ---------- */
function Bars({ rows, color }: { rows: BarRow[]; color?: string }) {
  const mx = Math.max(1, ...rows.map(r => r.value))
  return <div className="dk-bars">{rows.map(r => <div key={r.label} className="dk-brow"><span className="dk-bl">{r.label}</span><span className="dk-bt"><i style={{ width: `${Math.max(1, (r.value / mx) * 100)}%`, background: color ?? C.brand }} /></span><b>{r.text}</b></div>)}</div>
}
function Cols({ rows, color }: { rows: BarRow[]; color?: string }) {
  const mx = Math.max(1, ...rows.map(r => r.value))
  return <div className="dk-cols">{rows.map(r => <div key={r.label} className="dk-col"><b>{r.text}</b><span className="dk-cb"><s style={{ flex: `${100 - Math.max(1, (r.value / mx) * 100)} 1 0` }} /><i style={{ flex: `${Math.max(1, (r.value / mx) * 100)} 1 0`, background: color ?? C.brand }} /></span><em>{r.label}</em></div>)}</div>
}

function SlideStage({ slide, scale, edit, onChange }: { slide: Slide; scale: number; edit?: boolean; onChange?: (s: Slide) => void }) {
  const patch = (id: string, p: Partial<El>) => onChange?.({ ...slide, els: slide.els.map(e => (e.id === id ? ({ ...e, ...p } as El) : e)) })
  const drag = (e: El, mode: 'move' | 'size') => (ev: React.PointerEvent) => {
    ev.preventDefault(); ev.stopPropagation()
    const sx = ev.clientX, sy = ev.clientY, o = { x: e.x, y: e.y, w: e.w, h: e.h }
    const mv = (m: PointerEvent) => {
      const dx = (m.clientX - sx) / (PX * scale), dy = (m.clientY - sy) / (PX * scale)
      if (mode === 'move') patch(e.id, { x: Math.max(-0.5, Math.min(W - 0.5, o.x + dx)), y: Math.max(-0.2, Math.min(H - 0.3, o.y + dy)) })
      else patch(e.id, { w: Math.max(0.6, o.w + dx), h: Math.max(0.3, o.h + dy) })
    }
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up) }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up)
  }
  return (
    <div className="dk-frame" style={{ width: W * PX * scale, height: H * PX * scale }}>
      <div className="dk-slide" style={{ width: W * PX, height: H * PX, transform: `scale(${scale})`, background: slide.dark ? C.dark : C.bg }}>
        {slide.els.map(e => (
          <div key={e.id} className={`dk-el ${edit ? 'ed' : ''}`} style={{ left: e.x * PX, top: e.y * PX, width: e.w * PX, height: e.h * PX }}>
            {e.t === 'text' && (edit
              ? <textarea value={e.text} style={{ fontSize: (e.size * PX) / 72, color: e.color, fontWeight: e.bold ? 700 : 400, textAlign: e.align }} onChange={ev => patch(e.id, { text: ev.target.value })} />
              : <div className="dk-text" style={{ fontSize: (e.size * PX) / 72, color: e.color, fontWeight: e.bold ? 700 : 400, textAlign: e.align }}>
                {e.bullets ? e.text.split('\n').map((l, i) => <div key={i} className="dk-bul">{l}</div>) : e.text}
              </div>)}
            {e.t === 'kpi' && (
              <div className="dk-kpi">
                {edit ? <input className="l" value={e.label} onChange={ev => patch(e.id, { label: ev.target.value })} /> : <span className="l">{e.label}</span>}
                {edit ? <input className="v" style={{ color: e.color }} value={e.value} onChange={ev => patch(e.id, { value: ev.target.value })} /> : <b className="v" style={{ color: e.color }}>{e.value}</b>}
              </div>
            )}
            {e.t === 'bars' && <div className="dk-chart">{e.title && <h5>{e.title}</h5>}<Bars rows={e.rows} color={e.color} /></div>}
            {e.t === 'cols' && <div className="dk-chart">{e.title && <h5>{e.title}</h5>}<Cols rows={e.rows} color={e.color} /></div>}
            {e.t === 'table' && (
              <table className="dk-table"><thead><tr>{e.head.map((h, j) => <th key={j} style={{ textAlign: j ? 'right' : 'left' }}>{h}</th>)}</tr></thead>
                <tbody>{e.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={{ textAlign: j ? 'right' : 'left' }}>{c}</td>)}</tr>)}</tbody></table>
            )}
            {edit && (
              <>
                <span className="dk-h mv" title="Drag to move" onPointerDown={drag(e, 'move')}>⠿</span>
                <span className="dk-h sz" title="Drag to resize" onPointerDown={drag(e, 'size')} />
                <button className="dk-h x" title="Delete this item" onClick={() => onChange?.({ ...slide, els: slide.els.filter(x => x.id !== e.id) })}>✕</button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Fits the slide to the width of its box */
function Fit({ children, max = 1 }: { children: (scale: number) => React.ReactNode; max?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(900)
  useEffect(() => { const el = ref.current; if (!el) return; const ro = new ResizeObserver(() => setW(el.clientWidth)); ro.observe(el); setW(el.clientWidth); return () => ro.disconnect() }, [])
  return <div ref={ref} style={{ width: '100%' }}>{children(Math.min(max, (w || 900) / (W * PX)))}</div>
}

/* ---------- slideshow ---------- */
function Show({ deck, start, onClose }: { deck: Deck; start: number; onClose: () => void }) {
  const [i, setI] = useState(start)
  const box = useRef<HTMLDivElement>(null)
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight })
  useEffect(() => {
    box.current?.requestFullscreen?.().catch(() => undefined)
    const key = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') setI(x => Math.min(deck.slides.length - 1, x + 1))
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') setI(x => Math.max(0, x - 1))
      else if (e.key === 'Escape') onClose()
    }
    const rs = () => setVp({ w: window.innerWidth, h: window.innerHeight })
    const fs = () => { if (!document.fullscreenElement) onClose() }
    window.addEventListener('keydown', key); window.addEventListener('resize', rs); document.addEventListener('fullscreenchange', fs)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('resize', rs); document.removeEventListener('fullscreenchange', fs); if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const scale = Math.min(vp.w / (W * PX), (vp.h - 6) / (H * PX))
  return (
    <div className="dk-show" ref={box} onClick={() => setI(x => Math.min(deck.slides.length - 1, x + 1))}>
      <SlideStage slide={deck.slides[i]} scale={scale} />
      <div className="dk-show-bar" onClick={e => e.stopPropagation()}>
        <button onClick={() => setI(x => Math.max(0, x - 1))} disabled={i === 0}>‹</button>
        <span>{i + 1} / {deck.slides.length}</span>
        <button onClick={() => setI(x => Math.min(deck.slides.length - 1, x + 1))} disabled={i === deck.slides.length - 1}>›</button>
        <button onClick={onClose}>✕</button>
      </div>
    </div>
  )
}

/* ---------- the studio ---------- */
export default function DeckStudio({ onClose }: { onClose: () => void }) {
  const { all, filters } = useApp()
  const recs = useMemo(() => all.filter(r => !r.demo), [all])
  const projects = useMemo(() => [...new Set(recs.map(r => r.formName))].sort(), [recs])
  const [project, setProject] = useState(filters.projects.length === 1 ? filters.projects[0] : '')
  const months = useMemo(() => [...new Set(recs.filter(r => !project || r.formName === project).map(r => r.dueDate).filter((d): d is string => !!d).map(monthOf))].sort(), [recs, project])
  const [month, setMonth] = useState(filters.months.length === 1 && !filters.from && !filters.to ? filters.months[0] : '')
  const [from, setFrom] = useState(filters.from)
  const [to, setTo] = useState(filters.to)
  const [deck, setDeck] = useState<Deck | null>(null)
  const [cur, setCur] = useState(0)
  const [edit, setEdit] = useState(false)
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState('')
  const [saved, setSaved] = useState<Deck[]>(() => loadDecks())
  const [note, setNote] = useState('')
  const m = months.includes(month) ? month : ''

  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !show) onClose() }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose, show])
  const flash = (t: string) => { setNote(t); setTimeout(() => setNote(''), 2500) }
  const create = () => { setDeck(buildDeck(recs, { project, month: m, from, to, dateField: 'dueDate' })); setCur(0); setEdit(false) }
  const setSlide = (s: Slide) => setDeck(d => d && { ...d, slides: d.slides.map((x, i) => (i === cur ? s : x)) })
  const add = (s: Slide, at: number) => setDeck(d => { if (!d) return d; const sl = [...d.slides]; sl.splice(at, 0, s); return { ...d, slides: sl } })
  const del = () => { if (!deck || deck.slides.length < 2) return; setDeck({ ...deck, slides: deck.slides.filter((_, i) => i !== cur) }); setCur(c => Math.max(0, Math.min(c, deck.slides.length - 2))) }
  const move = (d: number) => { if (!deck) return; const j = cur + d; if (j < 0 || j >= deck.slides.length) return; const sl = [...deck.slides]; [sl[cur], sl[j]] = [sl[j], sl[cur]]; setDeck({ ...deck, slides: sl }); setCur(j) }
  const run = async (kind: 'pptx' | 'pdf') => { if (!deck) return; setBusy(kind); try { await (kind === 'pptx' ? exportPptx(deck) : exportPdf(deck)); flash(kind === 'pptx' ? 'PowerPoint downloaded' : 'PDF downloaded') } catch (e) { flash('Could not create the file: ' + (e as Error).message) } finally { setBusy('') } }

  /* step 1: choose what the report is about */
  if (!deck) {
    return (
      <div className="dk-wrap" onClick={onClose}>
        <div className="dk-setup" onClick={e => e.stopPropagation()}>
          <div className="dk-head"><h2>Present · build a report</h2><button className="ghost" onClick={onClose} aria-label="Close">✕</button></div>
          <p className="muted">Pick a project and a period (a month or a from – to date range). A detailed report of 16 or more slides with the dashboard's analytics is made for you. You can edit it, add to it, save it and download it as PowerPoint or PDF.</p>
          <div className="dk-form">
            <label>Project
              <select value={project} onChange={e => setProject(e.target.value)}>
                <option value="">All projects</option>
                {projects.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label>Month
              <select value={from || to ? '' : m} onChange={e => { setMonth(e.target.value); setFrom(''); setTo('') }}>
                <option value="">{from || to ? 'Using the date range' : 'All months'}</option>
                {months.map(x => <option key={x} value={x}>{monthLabel(x)}</option>)}
              </select>
            </label>
            <div className="dk-dates">
              <label>From date<input type="date" min="2026-07-01" max="2026-09-30" value={from} onChange={e => { setFrom(e.target.value); setMonth('') }} /></label>
              <label>To date<input type="date" min="2026-07-01" max="2026-09-30" value={to} onChange={e => { setTo(e.target.value); setMonth('') }} /></label>
              {(from || to) && <button className="ghost sm" onClick={() => { setFrom(''); setTo('') }}>Clear dates</button>}
            </div>
          </div>
          <button className="primary" onClick={create}>Create report</button>
          {saved.length > 0 && (
            <>
              <h4 className="dv-sub">Saved reports</h4>
              <div className="dk-saved">{saved.map(d => (
                <div key={d.id}><button className="ghost" onClick={() => { setDeck(d); setCur(0); setEdit(false) }}><b>{d.name}</b><small>{d.slides.length} slides · saved {d.savedAt ? new Date(d.savedAt).toLocaleString() : ''}</small></button>
                  <button className="ghost sm danger" onClick={() => confirm('Delete this saved report?') && setSaved(deleteDeck(d.id))}>Delete</button></div>
              ))}</div>
            </>
          )}
        </div>
      </div>
    )
  }

  /* step 2: view / edit */
  const slide = deck.slides[cur]
  return (
    <div className="dk-wrap full">
      <div className="dk-bar">
        <button className="ghost" onClick={() => setDeck(null)}>← New report</button>
        <input className="dk-name" value={deck.name} onChange={e => setDeck({ ...deck, name: e.target.value })} aria-label="Report name" />
        <span className="dk-sp" />
        <button className={edit ? 'primary' : 'ghost'} onClick={() => setEdit(e => !e)}>{edit ? '✔ Done editing' : '✎ Edit'}</button>
        <button className="ghost" onClick={() => setShow(true)}>▶ Slideshow</button>
        <button className="ghost" onClick={() => { setSaved(saveDeck(deck)); flash('Saved. It is in "Saved reports" next time.') }}>💾 Save</button>
        <button className="primary" disabled={!!busy} onClick={() => run('pptx')}>{busy === 'pptx' ? 'Making…' : '⬇ PowerPoint'}</button>
        <button className="primary" disabled={!!busy} onClick={() => run('pdf')}>{busy === 'pdf' ? 'Making…' : '⬇ PDF'}</button>
        <button className="ghost" onClick={onClose} aria-label="Close">✕</button>
      </div>
      {note && <div className="dk-note">{note}</div>}
      <div className="dk-body">
        <aside className="dk-thumbs">
          {deck.slides.map((s, i) => (
            <button key={s.id} className={i === cur ? 'on' : ''} onClick={() => setCur(i)}>
              <Fit>{sc => <SlideStage slide={s} scale={sc} />}</Fit><span>{i + 1}</span>
            </button>
          ))}
        </aside>
        <main className="dk-main">
          {edit && (
            <div className="dk-tools">
              <button className="ghost sm" onClick={() => setSlide({ ...slide, els: [...slide.els, { ...newText(), id: uid() }] })}>＋ Text box</button>
              <button className="ghost sm" onClick={() => add(blankSlide(), cur + 1)}>＋ New slide</button>
              <button className="ghost sm" onClick={() => add({ ...slide, id: uid(), els: slide.els.map(e => ({ ...e, id: uid() })) }, cur + 1)}>⧉ Duplicate slide</button>
              <button className="ghost sm" onClick={() => move(-1)} disabled={cur === 0}>▲ Move up</button>
              <button className="ghost sm" onClick={() => move(1)} disabled={cur === deck.slides.length - 1}>▼ Move down</button>
              <button className="ghost sm danger" onClick={del} disabled={deck.slides.length < 2}>Delete slide</button>
              <span className="muted">Type in any text. Drag ⠿ to move, the corner to resize, ✕ to remove an item.</span>
            </div>
          )}
          <Fit>{sc => <SlideStage slide={slide} scale={sc} edit={edit} onChange={setSlide} />}</Fit>
          <div className="dk-nav"><button className="ghost" disabled={cur === 0} onClick={() => setCur(cur - 1)}>‹ Previous</button><span>Slide {cur + 1} of {deck.slides.length}</span><button className="ghost" disabled={cur === deck.slides.length - 1} onClick={() => setCur(cur + 1)}>Next ›</button></div>
        </main>
      </div>
      {show && <Show deck={deck} start={cur} onClose={() => setShow(false)} />}
    </div>
  )
}
