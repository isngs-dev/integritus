import { byMonth, byWeek, groupBy, statusSummary, countBy, toRows } from './analytics'
import { fmtDate, monthLabel } from './dates'
import { latestForm } from './forms'
import { buildEvals, QS, summarize } from './speedway'
import { buildUEvals, uSummarize, SURVEYS } from './usls'
import { emptyFilters, type Rec } from './types'

/* ---------- slide model: everything is positioned in inches on a 13.333 x 7.5 slide ---------- */
export const W = 13.333
export const H = 7.5
export const C = { dark: '#0c4a2a', brand: '#1e8e4e', mid: '#3aa66a', light: '#cdebd8', bg: '#f1f7f3', brown: '#8b5e3c', text: '#161a17', muted: '#6f7770', card: '#ffffff', line: '#dcebe2' }

interface Box { id: string; x: number; y: number; w: number; h: number }
export interface BarRow { label: string; value: number; text: string }
export type El = Box & (
  | { t: 'text'; text: string; size: number; bold?: boolean; color?: string; align?: 'left' | 'center' | 'right'; bullets?: boolean }
  | { t: 'kpi'; label: string; value: string; color?: string }
  | { t: 'bars'; title?: string; rows: BarRow[]; color?: string }
  | { t: 'cols'; title?: string; rows: BarRow[]; color?: string }
  | { t: 'table'; head: string[]; rows: string[][] }
)
export interface Slide { id: string; dark?: boolean; els: El[] }
export interface Deck { id: string; name: string; slides: Slide[]; savedAt?: string }

export const uid = () => Math.random().toString(36).slice(2, 9)
const text = (x: number, y: number, w: number, h: number, t: string, size: number, o: Partial<Extract<El, { t: 'text' }>> = {}): El => ({ id: uid(), x, y, w, h, t: 'text', text: t, size, ...o })
export const newText = (): El => text(0.8, 5.6, 6, 1.2, 'Click to edit this text', 16, { color: C.text })

/** a slide with a heading and a footer; the rest is filled in by the caller */
function base(title: string, scope: string, els: El[]): Slide {
  return {
    id: uid(),
    els: [
      text(0.6, 0.35, 12.1, 0.8, title, 28, { bold: true, color: C.dark }),
      ...els,
      text(0.6, 7.0, 9, 0.3, `Integritus Analytics  ·  ${scope}`, 10, { color: C.muted }),
    ],
  }
}
export const blankSlide = (): Slide => ({ id: uid(), els: [text(0.6, 0.35, 12.1, 0.8, 'New slide', 28, { bold: true, color: C.dark }), text(0.8, 1.5, 11.7, 4.8, 'Add your points here', 18, { color: C.text, bullets: true })] })

const pct = (n: number | null | undefined, d = 1) => (n == null ? '-' : `${n.toFixed(d)}%`)
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const nm = (n: number) => n.toLocaleString('en-US')

export interface DeckOptions { project: string; month: string; dateField: 'dueDate' | 'shopDate' }

/** Build the report for one project (or all) and one month (or all months) from the records and their forms. */
export function buildDeck(allRecs: Rec[], o: DeckOptions): Deck {
  const recs = allRecs.filter(r => !r.demo && (!o.project || r.formName === o.project) && (!o.month || (r[o.dateField] ?? '').startsWith(o.month)))
  const scope = o.project || 'All projects'
  const dates = recs.map(r => r[o.dateField]).filter((d): d is string => !!d).sort()
  const period = o.month ? monthLabel(o.month) : dates.length ? `${fmtDate(dates[0])} – ${fmtDate(dates[dates.length - 1])}` : 'All dates'
  const s = statusSummary(recs)
  const withForm = recs.map(r => ({ r, f: latestForm(r.shopId) })).filter(x => x.f)
  const scored = withForm.filter(x => x.f!.pct != null)
  const pcts = scored.map(x => x.f!.pct as number)
  const meanScore = avg(pcts)
  const slides: Slide[] = []

  /* 1 · title */
  slides.push({
    id: uid(), dark: true,
    els: [
      text(0.9, 1.9, 11.5, 1.6, scope, 44, { bold: true, color: '#ffffff' }),
      text(0.9, 3.55, 11.5, 0.6, 'Analytics report', 24, { color: '#8fd3a8' }),
      text(0.9, 4.4, 11.5, 0.5, period, 20, { color: '#ffffff' }),
      text(0.9, 5.0, 11.5, 0.5, `${nm(s.total)} assignments  ·  ${nm(withForm.length)} forms  ·  ${s.shoppers} shoppers  ·  ${s.states} states`, 16, { color: '#cdebd8' }),
      text(0.9, 6.7, 11.5, 0.4, `Integritus Analytics  ·  generated ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, 12, { color: '#8fd3a8' }),
    ],
  })

  /* shared figures */
  const shoppers = groupBy(recs, r => r.shopper).sort((a, b) => b.total - a.total)
  const states = groupBy(recs, r => r.state || 'Unknown').sort((a, b) => b.total - a.total)
  const scoreBy = (key: (r: Rec) => string) => {
    const m = new Map<string, number[]>()
    scored.forEach(x => (m.get(key(x.r)) ?? m.set(key(x.r), []).get(key(x.r))!).push(x.f!.pct as number))
    return m
  }
  const sectionAvg = (() => {
    const m = new Map<string, number[]>()
    withForm.forEach(x => x.f!.sections.forEach(sec => { if (sec.p != null) (m.get(sec.n) ?? m.set(sec.n, []).get(sec.n)!).push(sec.p) }))
    return [...m].map(([n, v]) => ({ n, v: avg(v) as number, c: v.length })).sort((a, b) => b.v - a.v)
  })()
  const byShopperScore = scoreBy(r => r.shopper), byStateScore = scoreBy(r => r.state || 'Unknown')
  const best = (m: Map<string, number[]>, min = 3) => [...m].filter(([, v]) => v.length >= min).map(([k, v]) => [k, avg(v) as number] as const).sort((a, b) => b[1] - a[1])

  /* 2 · executive summary */
  const bullets: string[] = [
    `${nm(s.total)} assignments in ${period}: ${nm(s.finalized)} finalized (${pct(s.rate)}), ${nm(s.excluded)} excluded.`,
    s.onTimeRate != null ? `${pct(s.onTimeRate)} of shops were done on or before the due date; ${nm(s.late)} were shopped late.` : 'Shop dates are not available for an on-time check.',
    meanScore != null ? `${nm(withForm.length)} forms are linked; the average form score is ${pct(meanScore)} (${pcts.filter(p => p >= 90).length} at 90% or more, ${pcts.filter(p => p < 70).length} below 70%).` : 'No forms are linked to these assignments.',
    shoppers[0] ? `${shoppers[0].name} did the most shops (${nm(shoppers[0].total)}); work is spread across ${s.shoppers} shoppers and ${s.states} states.` : '',
  ].filter(Boolean)
  const kp = (label: string, value: string, color = C.brand): El => ({ id: uid(), x: 0, y: 1.45, w: 1.95, h: 1.5, t: 'kpi', label, value, color })
  const kpis = [kp('Assignments', nm(s.total)), kp('Finalized', nm(s.finalized), C.mid), kp('Excluded', nm(s.excluded), C.brown), kp('Completion rate', pct(s.rate), C.dark), kp('On-time', s.onTimeRate == null ? '-' : pct(s.onTimeRate), C.mid), kp('Forms', nm(withForm.length), C.brand)]
  kpis.forEach((k, i) => { k.x = 0.5 + i * 2.07 })
  slides.push(base('Executive summary', scope, [...kpis, text(0.6, 3.3, 12.1, 0.4, 'Highlights', 18, { bold: true, color: C.brand }), text(0.6, 3.8, 12.1, 3.0, bullets.join('\n'), 17, { color: C.text, bullets: true })]))

  /* 3 · workload & status */
  const series = o.month ? byWeek(recs, { ...emptyFilters, dateField: o.dateField }) : byMonth(recs, { ...emptyFilters, dateField: o.dateField })
  const cols: BarRow[] = series.map(x => ({ label: o.month ? fmtDate(x.name).replace(/, \d{4}$/, '') : monthLabel(x.name), value: x.value, text: String(x.value) }))
  const statusRows = toRows(countBy(recs, r => r.status)).map(x => ({ label: x.name, value: x.value, text: String(x.value) }))
  const projGroups = groupBy(recs, r => r.formName).sort((a, b) => b.total - a.total)
  const right2: BarRow[] = projGroups.length > 1
    ? projGroups.map(g => ({ label: g.name.length > 30 ? g.name.slice(0, 29) + '…' : g.name, value: g.rate, text: pct(g.rate) }))
    : [{ label: 'On time', value: s.lateKnown - s.late, text: String(s.lateKnown - s.late) }, { label: 'Shopped late', value: s.late, text: String(s.late) }, { label: 'No shop date', value: s.missingShopDate, text: String(s.missingShopDate) }]
  slides.push(base('Workload and status', scope, [
    { id: uid(), x: 0.6, y: 1.4, w: 6.6, h: 5.4, t: 'cols', title: o.month ? 'Assignments per week' : 'Assignments per month', rows: cols, color: C.brand },
    { id: uid(), x: 7.6, y: 1.4, w: 5.1, h: 2.5, t: 'bars', title: 'Status', rows: statusRows, color: C.mid },
    { id: uid(), x: 7.6, y: 4.2, w: 5.1, h: 2.6, t: 'bars', title: projGroups.length > 1 ? 'Completion rate by project' : 'Timeliness', rows: right2, color: C.brown },
  ]))

  /* 4 · forms & scores */
  const bands = [['Below 50%', 0, 50], ['50 – 69%', 50, 70], ['70 – 89%', 70, 90], ['90% and above', 90, 101]] as const
  const kf = (label: string, value: string, i: number, color = C.brand): El => ({ id: uid(), x: 0.5 + i * 3.1, y: 1.4, w: 2.95, h: 1.3, t: 'kpi', label, value, color })
  slides.push(base('Forms and scores', scope, withForm.length ? [
    kf('Forms', nm(withForm.length), 0), kf('Average score', pct(meanScore), 1, C.dark), kf('Scored 90% or more', nm(pcts.filter(p => p >= 90).length), 2, C.mid), kf('Scored below 70%', nm(pcts.filter(p => p < 70).length), 3, C.brown),
    { id: uid(), x: 0.6, y: 3.0, w: 5.9, h: 3.8, t: 'bars', title: 'Score distribution (number of forms)', rows: bands.map(([n, lo, hi]) => ({ label: n, value: pcts.filter(p => p >= lo && p < hi).length, text: String(pcts.filter(p => p >= lo && p < hi).length) })), color: C.brand },
    { id: uid(), x: 6.9, y: 3.0, w: 5.8, h: 3.8, t: 'bars', title: 'Average score by section', rows: sectionAvg.slice(0, 7).map(x => ({ label: x.n.length > 32 ? x.n.slice(0, 31) + '…' : x.n, value: x.v, text: pct(x.v) })), color: C.mid },
  ] : [text(0.8, 2, 11, 1, 'No forms are linked to the assignments in this selection.', 20, { color: C.muted })]))

  /* 5 · shoppers */
  slides.push(base('Shopper performance', scope, [
    { id: uid(), x: 0.6, y: 1.4, w: 12.1, h: 5.4, t: 'table', head: ['Shopper', 'Assignments', 'Finalized', 'Completion', 'Avg form score', 'Late shops'],
      rows: shoppers.slice(0, 9).map(g => [g.name, nm(g.total), nm(g.finalized), pct(g.rate), byShopperScore.get(g.name) ? pct(avg(byShopperScore.get(g.name)!)) : '-', String(g.late)]) },
  ]))

  /* 6 · geography */
  slides.push(base('Geographic view', scope, [
    { id: uid(), x: 0.6, y: 1.4, w: 6.2, h: 5.4, t: 'bars', title: 'Assignments by state', rows: states.slice(0, 10).map(g => ({ label: g.name, value: g.total, text: String(g.total) })), color: C.brand },
    { id: uid(), x: 7.2, y: 1.4, w: 5.5, h: 5.4, t: 'table', head: ['State', 'Assignments', 'Completion', 'Avg score'], rows: states.slice(0, 10).map(g => [g.name, nm(g.total), pct(g.rate), byStateScore.get(g.name) ? pct(avg(byStateScore.get(g.name)!)) : '-']) },
  ]))

  /* 7 · findings (+ question highlights when the project has its own question data) */
  const find: string[] = []
  if (sectionAvg.length > 1) find.push(`Strongest section: ${sectionAvg[0].n} (${pct(sectionAvg[0].v)}). Weakest: ${sectionAvg[sectionAvg.length - 1].n} (${pct(sectionAvg[sectionAvg.length - 1].v)}).`)
  const bs = best(byShopperScore), bst = best(byStateScore, 5)
  if (bs.length > 1) find.push(`Best average form score by shopper: ${bs[0][0]} (${pct(bs[0][1])}); lowest: ${bs[bs.length - 1][0]} (${pct(bs[bs.length - 1][1])}).`)
  if (bst.length > 1) find.push(`Best state by form score: ${bst[0][0]} (${pct(bst[0][1])}); lowest: ${bst[bst.length - 1][0]} (${pct(bst[bst.length - 1][1])}).`)
  if (states[0]) find.push(`${states[0].name} has the most assignments (${nm(states[0].total)}, ${pct((states[0].total / (s.total || 1)) * 100, 0)} of the total).`)
  if (s.excluded) find.push(`${nm(s.excluded)} assignments were excluded - check why before the next cycle.`)
  if (pcts.filter(p => p < 70).length) find.push(`${nm(pcts.filter(p => p < 70).length)} forms scored below 70%: review them with the shoppers involved.`)
  const hi = highlights(recs, o.project)
  const els7: El[] = [text(0.6, 1.4, hi ? 5.6 : 12.1, 0.4, 'Key findings', 18, { bold: true, color: C.brand }), text(0.6, 1.9, hi ? 5.6 : 12.1, 4.9, find.join('\n') || 'No findings for this selection.', 15, { color: C.text, bullets: true })]
  if (hi) els7.push({ id: uid(), x: 6.5, y: 1.4, w: 6.2, h: 5.4, t: 'table', head: hi.head, rows: hi.rows })
  slides.push(base(hi ? 'Findings and question highlights' : 'Key findings', scope, els7))

  const name = `${scope}${o.month ? ' - ' + monthLabel(o.month) : ''}`
  return { id: uid(), name, slides }
}

/** the answers that stand out in the form questions of a project (Speedway or one of the surveys) */
function highlights(recs: Rec[], project: string): { head: string[]; rows: string[][] } | null {
  if (!project) return null
  if (project.startsWith('Speedway')) {
    const evs = buildEvals(recs)
    if (!evs.length) return null
    const rows = QS.filter(q => q.kind === 'cat').map(q => summarize(evs, q)).filter(st => st.answered).map(st => { const top = st.opts.slice().sort((a, b) => b.n - a.n)[0]; return [st.q.label.replace(/:$/, ''), top.label, pct(top.pct)] })
    return { head: ['Question', 'Most common answer', 'Share'], rows: rows.slice(0, 8).map(r => [r[0].length > 52 ? r[0].slice(0, 51) + '…' : r[0], r[1].length > 28 ? r[1].slice(0, 27) + '…' : r[1], r[2]]) }
  }
  const sv = Object.values(SURVEYS).find(x => project.startsWith(x.match) && Object.keys(x.forms).length)
  if (!sv) return null
  const evs = buildUEvals(recs, sv)
  if (!evs.length) return null
  const yn = sv.qs.filter(q => q.kind === 'yn' || q.kind === 'yna').map(q => uSummarize(evs, q)).filter(st => st.yesPct != null)
  const rows = yn.sort((a, b) => (a.yesPct as number) - (b.yesPct as number)).slice(0, 8).map(st => [st.q.label.replace(/^\d+[A-D]?\.\s*/, '').slice(0, 56), pct(st.yesPct), pct(100 - (st.yesPct as number))])
  return rows.length ? { head: ['Lowest Yes-rate questions', 'Yes', 'No'], rows } : null
}

/* ---------- saved decks (browser storage) ---------- */
const KEY = 'ig.decks'
export const loadDecks = (): Deck[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Deck[] } catch { return [] } }
export function saveDeck(d: Deck) {
  const all = loadDecks().filter(x => x.id !== d.id)
  all.unshift({ ...d, savedAt: new Date().toISOString() })
  try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, 20))) } catch { /* storage full */ }
  return all
}
export function deleteDeck(id: string) {
  const all = loadDecks().filter(x => x.id !== id)
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* ignore */ }
  return all
}

/* ---------- export ---------- */
const hex = (c?: string) => (c ?? '#000000').replace('#', '')
const maxOf = (rows: BarRow[]) => Math.max(1, ...rows.map(r => r.value))
const fileOf = (d: Deck) => d.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'report'

export async function exportPptx(d: Deck) {
  const { default: Pptx } = await import('pptxgenjs')
  const p = new Pptx()
  p.layout = 'LAYOUT_WIDE'
  for (const sl of d.slides) {
    const s = p.addSlide()
    s.background = { color: hex(sl.dark ? C.dark : C.bg) }
    for (const e of sl.els) {
      if (e.t === 'text') {
        const lines = e.text.split('\n')
        if (e.bullets) s.addText(lines.map(l => ({ text: l, options: { bullet: true, breakLine: true } })), { x: e.x, y: e.y, w: e.w, h: e.h, fontSize: e.size, color: hex(e.color), bold: e.bold, align: e.align ?? 'left', valign: 'top', fontFace: 'Calibri', margin: 0, paraSpaceAfter: 6 })
        else s.addText(e.text, { x: e.x, y: e.y, w: e.w, h: e.h, fontSize: e.size, color: hex(e.color), bold: e.bold, align: e.align ?? 'left', valign: 'top', fontFace: 'Calibri', margin: 0 })
      } else if (e.t === 'kpi') {
        s.addShape(p.ShapeType.roundRect, { x: e.x, y: e.y, w: e.w, h: e.h, fill: { color: 'FFFFFF' }, line: { color: hex(C.line), width: 1 }, rectRadius: 0.12 })
        s.addText(e.label, { x: e.x + 0.15, y: e.y + 0.12, w: e.w - 0.3, h: 0.35, fontSize: 12, color: hex(C.muted), fontFace: 'Calibri', margin: 0 })
        s.addText(e.value, { x: e.x + 0.15, y: e.y + e.h * 0.4, w: e.w - 0.3, h: e.h * 0.5, fontSize: e.h > 1.4 ? 30 : 26, bold: true, color: hex(e.color), fontFace: 'Calibri', margin: 0, valign: 'middle' })
      } else if (e.t === 'bars') {
        if (e.title) s.addText(e.title, { x: e.x, y: e.y, w: e.w, h: 0.35, fontSize: 14, bold: true, color: hex(C.dark), fontFace: 'Calibri', margin: 0 })
        const top = e.y + (e.title ? 0.5 : 0), rowH = Math.min(0.5, (e.h - (e.title ? 0.5 : 0)) / Math.max(1, e.rows.length)), mx = maxOf(e.rows)
        const lw = e.w * 0.38, bw = e.w * 0.46
        e.rows.forEach((r, i) => {
          const y = top + i * rowH
          s.addText(r.label, { x: e.x, y, w: lw, h: rowH, fontSize: 11, color: hex(C.text), fontFace: 'Calibri', margin: 0, valign: 'middle' })
          s.addShape(p.ShapeType.roundRect, { x: e.x + lw, y: y + rowH * 0.2, w: Math.max(0.04, (bw * r.value) / mx), h: rowH * 0.6, fill: { color: hex(e.color ?? C.brand) }, line: { color: hex(e.color ?? C.brand), width: 0 }, rectRadius: 0.05 })
          s.addText(r.text, { x: e.x + lw + Math.max(0.04, (bw * r.value) / mx) + 0.08, y, w: 0.9, h: rowH, fontSize: 11, bold: true, color: hex(C.text), fontFace: 'Calibri', margin: 0, valign: 'middle' })
        })
      } else if (e.t === 'cols') {
        if (e.title) s.addText(e.title, { x: e.x, y: e.y, w: e.w, h: 0.35, fontSize: 14, bold: true, color: hex(C.dark), fontFace: 'Calibri', margin: 0 })
        const top = e.y + (e.title ? 0.6 : 0.2), ch = e.h - (e.title ? 0.6 : 0.2) - 0.5, n = Math.max(1, e.rows.length), slot = e.w / n, bw = Math.min(0.9, slot * 0.6), mx = maxOf(e.rows)
        e.rows.forEach((r, i) => {
          const bh = Math.max(0.03, (ch * r.value) / mx), x = e.x + i * slot + (slot - bw) / 2
          s.addShape(p.ShapeType.rect, { x, y: top + ch - bh, w: bw, h: bh, fill: { color: hex(e.color ?? C.brand) }, line: { color: hex(e.color ?? C.brand), width: 0 } })
          s.addText(r.text, { x: x - 0.2, y: top + ch - bh - 0.3, w: bw + 0.4, h: 0.28, fontSize: 11, bold: true, align: 'center', color: hex(C.text), fontFace: 'Calibri', margin: 0 })
          s.addText(r.label, { x: e.x + i * slot, y: top + ch + 0.06, w: slot, h: 0.4, fontSize: 10, align: 'center', color: hex(C.muted), fontFace: 'Calibri', margin: 0 })
        })
      } else if (e.t === 'table') {
        const head = e.head.map(h => ({ text: h, options: { bold: true, color: 'FFFFFF', fill: { color: hex(C.brand) }, fontSize: 12 } }))
        const body = e.rows.map((r, i) => r.map((c, j) => ({ text: c, options: { fontSize: 12, color: hex(C.text), align: (j === 0 ? 'left' : 'right') as 'left' | 'right', fill: { color: i % 2 ? 'F6FAF7' : 'FFFFFF' } } })))
        s.addTable([head, ...body], { x: e.x, y: e.y, w: e.w, fontFace: 'Calibri', border: { type: 'solid', pt: 0.5, color: hex(C.line) }, rowH: 0.42, colW: e.head.map((_, j) => (j === 0 ? e.w * 0.38 : (e.w * 0.62) / Math.max(1, e.head.length - 1))) })
      }
    }
  }
  await p.writeFile({ fileName: `${fileOf(d)}.pptx` })
}

export async function buildPdf(d: Deck) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'in', format: [W, H] })
  doc.setLineWidth(0.01)
  const rgb = (c?: string) => { const h = hex(c); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)] as [number, number, number] }
  const fill = (c?: string) => doc.setFillColor(...rgb(c))
  const ink = (c?: string) => doc.setTextColor(...rgb(c))
  const stroke = (c?: string) => doc.setDrawColor(...rgb(c))
  const clip = (t: string, w: number) => { let s = t; while (s.length > 1 && doc.getTextWidth(s) > w) s = s.slice(0, -2) + '…'; return s }
  d.slides.forEach((sl, i) => {
    if (i) doc.addPage([W, H], 'landscape')
    fill(sl.dark ? C.dark : C.bg); doc.rect(0, 0, W, H, 'F')
    for (const e of sl.els) {
      if (e.t === 'text') {
        doc.setFont('helvetica', e.bold ? 'bold' : 'normal'); doc.setFontSize(e.size); ink(e.color)
        const lh = (e.size / 72) * 1.3
        let y = e.y + (e.size / 72) * 0.85
        for (const line of e.text.split('\n')) {
          const wrapped = doc.splitTextToSize((e.bullets ? '•  ' : '') + line, e.w) as string[]
          for (const w of wrapped) {
            if (y > e.y + e.h + 0.4) break
            const x = e.align === 'center' ? e.x + e.w / 2 : e.align === 'right' ? e.x + e.w : e.x
            doc.text(w, x, y, { align: e.align ?? 'left' }); y += lh
          }
          if (e.bullets) y += 0.06
        }
      } else if (e.t === 'kpi') {
        fill('#ffffff'); stroke(C.line); doc.roundedRect(e.x, e.y, e.w, e.h, 0.12, 0.12, 'FD')
        doc.setFont('helvetica', 'normal'); doc.setFontSize(12); ink(C.muted); doc.text(clip(e.label, e.w - 0.3), e.x + 0.15, e.y + 0.38)
        doc.setFont('helvetica', 'bold'); doc.setFontSize(e.h > 1.4 ? 30 : 26); ink(e.color); doc.text(clip(e.value, e.w - 0.3), e.x + 0.15, e.y + e.h * 0.78)
      } else if (e.t === 'bars') {
        if (e.title) { doc.setFont('helvetica', 'bold'); doc.setFontSize(14); ink(C.dark); doc.text(e.title, e.x, e.y + 0.25) }
        const top = e.y + (e.title ? 0.5 : 0), rowH = Math.min(0.5, (e.h - (e.title ? 0.5 : 0)) / Math.max(1, e.rows.length)), mx = maxOf(e.rows)
        const lw = e.w * 0.38, bw = e.w * 0.46
        e.rows.forEach((r, k) => {
          const y = top + k * rowH, w = Math.max(0.04, (bw * r.value) / mx)
          doc.setFont('helvetica', 'normal'); doc.setFontSize(11); ink(C.text); doc.text(clip(r.label, lw - 0.1), e.x, y + rowH * 0.62)
          fill(e.color ?? C.brand); doc.roundedRect(e.x + lw, y + rowH * 0.2, w, rowH * 0.6, 0.05, 0.05, 'F')
          doc.setFont('helvetica', 'bold'); doc.text(r.text, e.x + lw + w + 0.08, y + rowH * 0.62)
        })
      } else if (e.t === 'cols') {
        if (e.title) { doc.setFont('helvetica', 'bold'); doc.setFontSize(14); ink(C.dark); doc.text(e.title, e.x, e.y + 0.25) }
        const top = e.y + (e.title ? 0.6 : 0.2), ch = e.h - (e.title ? 0.6 : 0.2) - 0.5, n = Math.max(1, e.rows.length), slot = e.w / n, bw = Math.min(0.9, slot * 0.6), mx = maxOf(e.rows)
        e.rows.forEach((r, k) => {
          const bh = Math.max(0.03, (ch * r.value) / mx), x = e.x + k * slot + (slot - bw) / 2
          fill(e.color ?? C.brand); doc.rect(x, top + ch - bh, bw, bh, 'F')
          doc.setFont('helvetica', 'bold'); doc.setFontSize(11); ink(C.text); doc.text(r.text, x + bw / 2, top + ch - bh - 0.08, { align: 'center' })
          doc.setFont('helvetica', 'normal'); doc.setFontSize(10); ink(C.muted); doc.text(clip(r.label, slot - 0.05), e.x + k * slot + slot / 2, top + ch + 0.25, { align: 'center' })
        })
      } else if (e.t === 'table') {
        const cw = e.head.map((_, j) => (j === 0 ? e.w * 0.38 : (e.w * 0.62) / Math.max(1, e.head.length - 1))), rh = 0.42
        let y = e.y
        const row = (cells: string[], head: boolean, odd: boolean) => {
          fill(head ? C.brand : odd ? '#f6faf7' : '#ffffff'); stroke(C.line); doc.rect(e.x, y, e.w, rh, 'FD')
          let x = e.x
          cells.forEach((c, j) => {
            doc.setFont('helvetica', head ? 'bold' : 'normal'); doc.setFontSize(12); ink(head ? '#ffffff' : C.text)
            const t = clip(c, cw[j] - 0.2)
            if (j === 0) doc.text(t, x + 0.1, y + rh * 0.64); else doc.text(t, x + cw[j] - 0.1, y + rh * 0.64, { align: 'right' })
            x += cw[j]
          })
          y += rh
        }
        row(e.head, true, false)
        e.rows.forEach((r, k) => row(r, false, k % 2 === 1))
      }
    }
  })
  return doc
}
export async function exportPdf(d: Deck) { (await buildPdf(d)).save(`${fileOf(d)}.pdf`) }
