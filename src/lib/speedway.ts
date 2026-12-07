import raw from '../data/speedway.json'
import { latestForm, type FormRec, type ListRow } from './forms'
import type { Rec } from './types'
import type { ParsedQ } from './htmlForm'

/** Question-level data read from the Speedway "Delivery Verification Audit 7-MD" form PDFs. */
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const INV = ['Full Delivery Audit', 'Partial Delivery Audit', 'No Audit Completed']
export const ZIP = ['All totes had zip ties attached', 'Some of the totes had zip ties attached to them', 'None of the totes had zip ties attached to them', 'N/A*']
export const ISS = ['Store Closed', 'Technology Issue (7MD Scanner)', 'Schedule Issue (Early or late truck delivery)', 'Refused Access',
  'Communication Issue: (Store Team worked freight prior to auditors arrival)', 'Other (Explanation provided in Comments)']
export const YN = ['Yes', 'No']

export interface SpRec {
  id: string; day: number | null; inv: number | null; wait: number | null; conduct: number | null
  items: number | null; fill: number | null; zip: number | null; iss: number[]
  yn: (number | null)[] // successful, present, issues, reported  (1 = Yes, 0 = No)
  store: string | null; city: string | null; st: string | null
}
const STATIC_SP = raw as SpRec[]
const SP = new Map(STATIC_SP.map(x => [x.id, x]))
export const spOf = (formId: string) => SP.get(formId)
/** answers of Speedway forms imported at run time (they replace the bundled form of the same shop) */
export function setImportedSp(items: SpRec[]) {
  SP.clear()
  STATIC_SP.forEach(x => SP.set(x.id, x))
  items.forEach(x => SP.set(x.id, x))
}
/** Speedway answers read straight from a parsed admin review page, found by the wording of the question */
export function spFromParsed(id: string, qs: ParsedQ[], city: string | null, st: string | null): SpRec {
  const q = (start: string) => qs.find(x => x.label.toLowerCase().startsWith(start.toLowerCase()))
  const pick = (start: string) => { const x = q(start); return x && x.sel.length ? x.opts[x.sel[0]] : null }
  const yn = (start: string) => { const v = pick(start); return v == null ? null : v === 'Yes' ? 1 : 0 }
  const day = pick('Day of the week'), inv = pick('Inventory Verification Type'), zip = pick('How many totes'), iss = pick('If yes, what issue')
  const numOf = (start: string) => { const t = q(start)?.text?.replace(/[%,]/g, ''); const n = t ? Number(t) : NaN; return Number.isFinite(n) ? n : null }
  return {
    id,
    day: day ? DAYS.indexOf(day) : null, inv: inv ? INV.indexOf(inv) : null,
    wait: q('Total time spent waiting')?.secs ?? null, conduct: q('Total time spent conducting')?.secs ?? null,
    items: numOf('Total number of items'), fill: numOf('What was the total fill rate'),
    zip: zip && ZIP.findIndex(z => zip === z || zip.startsWith(z.slice(0, 20))) >= 0 ? ZIP.findIndex(z => zip === z || zip.startsWith(z.slice(0, 20))) : null,
    iss: iss && ISS.includes(iss) ? [ISS.indexOf(iss)] : [],
    yn: [yn('Were you successful'), yn('Were you present'), yn('Did you have any issues'), yn('If yes, did you report')],
    store: q('Store Number')?.text || null, city, st,
  }
}
export const isSpeedway = (f: FormRec) => f.title.startsWith('Speedway')

/* ---------- score bands, in the dashboard's green shading (light = low, deep green = high) ---------- */
export const BANDS = [
  { lo: 0, label: '0 – 74.99', color: '#efe0b0', ink: '#2b3a5c' },
  { lo: 75, label: '75 – 84.99', color: '#d9b95f', ink: '#8a6a14' },
  { lo: 85, label: '85 – 94.99', color: '#c29a2c', ink: '#b5871a' },
  { lo: 95, label: '95 – 100', color: '#1a2338', ink: '#1a2338' },
]
const bandOf = (p: number) => [...BANDS].reverse().find(b => p >= b.lo)!
export const bandColor = (p: number | null | undefined) => (p == null ? '#8a968f' : bandOf(p).color)
/** readable text colour for a score */
export const bandInk = (p: number | null | undefined) => (p == null ? '#8a968f' : bandOf(p).ink)
/** finer tiers for distributions (most forms score 0, 50 or 100) */
export const TIERS = [
  { key: 't0', label: '0%', color: '#c8553d', test: (p: number) => p <= 0 },
  { key: 't1', label: '1 – 49%', color: '#e5c76b', test: (p: number) => p > 0 && p < 50 },
  { key: 't2', label: '50%', color: '#b5871a', test: (p: number) => p === 50 },
  { key: 't3', label: '51 – 99%', color: '#5b8bd0', test: (p: number) => p > 50 && p < 100 },
  { key: 't4', label: '100%', color: '#1a2338', test: (p: number) => p >= 100 },
]
export const tierOf = (p: number) => TIERS.find(t => t.test(p))!

/* ---------- evaluations ---------- */
export interface Ev { rec: Rec; f: FormRec; sp: SpRec; score: number | null; state: string; date: string | null; ts: number | null }

/** One evaluation per shop = the form of record (latest version) of every Speedway assignment in `recs`. */
export function buildEvals(recs: Rec[]): Ev[] {
  const out: Ev[] = []
  for (const rec of recs) {
    if (rec.demo) continue
    const f = latestForm(rec.shopId)
    if (!f || !isSpeedway(f)) continue
    const sp = spOf(f.id)
    if (!sp) continue
    const date = rec.dueDate ?? f.shopDate ?? rec.shopDate // the assignment's own date, always inside Jul–Sep
    out.push({ rec, f, sp, score: f.pct, state: rec.state || sp.st || '', date, ts: date ? Date.parse(date) : null })
  }
  return out
}
export const evRows = (evs: Ev[]): ListRow[] => evs.map(e => ({ key: e.rec.key, rec: e.rec, f: e.f, open: e.rec.shopId }))

/* ---------- the questions of the form ---------- */
export interface Q {
  key: string
  section: 'General Information' | 'Delivery Verification'
  label: string
  kind: 'cat' | 'multi' | 'num' | 'time'
  options?: string[]
  pick?: (s: SpRec) => number | null
  picks?: (s: SpRec) => number[]
  val?: (s: SpRec) => number | null
  pts?: (s: SpRec) => [number, number] | null
  unit?: string
}
const yn = (i: number) => (s: SpRec) => (s.yn[i] == null ? null : s.yn[i] === 1 ? 0 : 1)

export const QS: Q[] = [
  { key: 'day', section: 'General Information', label: 'Day of the week:', kind: 'cat', options: DAYS, pick: s => s.day },
  { key: 'inv', section: 'General Information', label: 'Inventory Verification Type:', kind: 'cat', options: INV, pick: s => s.inv },
  { key: 'wait', section: 'General Information', label: 'Total time spent waiting to begin the delivery verification:', kind: 'time', val: s => s.wait },
  { key: 'conduct', section: 'General Information', label: 'Total time spent conducting the delivery verification:', kind: 'time', val: s => s.conduct },
  { key: 'succ', section: 'Delivery Verification', label: 'Were you successful in conducting the delivery verification audit?', kind: 'cat', options: YN, pick: yn(0), pts: s => (s.yn[0] == null ? null : [s.yn[0] === 1 ? 1 : 0, 1]) },
  { key: 'present', section: 'Delivery Verification', label: 'Were you present to conduct the delivery driver check-in?', kind: 'cat', options: YN, pick: yn(1) },
  { key: 'items', section: 'Delivery Verification', label: 'Total number of items or totes scanned:', kind: 'num', val: s => s.items },
  { key: 'zip', section: 'Delivery Verification', label: 'How many totes had zip ties attached to them when you conducted the inventory verification?', kind: 'cat', options: ZIP, pick: s => s.zip, pts: s => (s.zip == null || s.zip === 3 ? null : [s.zip === 0 ? 1 : 0, 1]) },
  { key: 'fill', section: 'Delivery Verification', label: 'What was the total fill rate percentage from the audit report screen?', kind: 'num', unit: '%', val: s => s.fill },
  { key: 'issues', section: 'Delivery Verification', label: 'Did you have any issues while completing or attempting the delivery verification?', kind: 'cat', options: YN, pick: yn(2) },
  { key: 'issueType', section: 'Delivery Verification', label: 'If yes, what issue did you encounter: (Please check all that apply)', kind: 'multi', options: ISS, picks: s => s.iss },
  { key: 'reported', section: 'Delivery Verification', label: 'If yes, did you report this concern to your Integritus business partner?', kind: 'cat', options: YN, pick: yn(3) },
]

export const fmtDur = (sec: number | null | undefined) => {
  if (sec == null) return '-'
  const s = Math.round(sec)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

export interface OptStat { idx: number; label: string; n: number; pct: number }
export interface QStat {
  q: Q; answered: number; opts: OptStat[]; mean: number | null; median: number | null; values: number[]
  score: number | null; scored: number; impact: number | null
}
/** Answers of one question across the given evaluations: option breakdown, mean, question score and potential impact. */
export function summarize(evs: Ev[], q: Q): QStat {
  const opts: OptStat[] = (q.options ?? []).map((label, idx) => ({ idx, label, n: 0, pct: 0 }))
  let answered = 0
  const values: number[] = []
  for (const e of evs) {
    if (q.kind === 'cat') { const k = q.pick!(e.sp); if (k != null) { opts[k].n++; answered++ } }
    else if (q.kind === 'multi') { const ks = q.picks!(e.sp); ks.forEach(k => { opts[k].n++; answered++ }) }
    else { const v = q.val!(e.sp); if (v != null) { values.push(v); answered++ } }
  }
  opts.forEach(o => (o.pct = answered ? (o.n / answered) * 100 : 0))
  let got = 0, max = 0, scored = 0, lost = 0
  if (q.pts) for (const e of evs) { const p = q.pts(e.sp); if (p) { got += p[0]; max += p[1]; scored++; lost += p[1] - p[0] } }
  // Potential impact = overall-score points the group would gain if every shop had earned full marks on this question (form is worth 2 points)
  return { q, answered, opts, mean: mean(values), median: median(values), values, score: max ? (got / max) * 100 : null, scored, impact: q.pts && evs.length ? (lost / 2 / evs.length) * 100 : null }
}
export const evsWith = (evs: Ev[], q: Q, idx: number) => evs.filter(e => (q.kind === 'multi' ? q.picks!(e.sp).includes(idx) : q.pick!(e.sp) === idx))

export const avgScore = (evs: Ev[]) => mean(evs.filter(e => e.score != null).map(e => e.score as number))

/** Answer text per question, as printed on the form (used by the form viewer). */
export function answerRows(s: SpRec) {
  return QS.map(q => {
    let a: string
    if (q.kind === 'cat') { const k = q.pick!(s); a = k == null ? '-' : q.options![k] }
    else if (q.kind === 'multi') a = s.iss.length ? s.iss.map(k => q.options![k]).join('; ') : '-'
    else { const v = q.val!(s); a = v == null ? '-' : q.kind === 'time' ? `${fmtDur(v)} min:sec` : `${+v.toFixed(2)}${q.unit ?? ''}` }
    return { q, a, pts: q.pts?.(s) ?? null }
  })
}

/** equal-width histogram clipped at the 95th percentile (last bin is "N+") so a few outliers do not flatten the chart */
export function histogram(values: number[], bins = 8, scale = 1) {
  const v = values.map(x => x / scale).sort((a, b) => a - b)
  if (!v.length) return []
  const cap = v[Math.max(0, Math.ceil(v.length * 0.95) - 1)]
  const lo = v[0]
  const raw = Math.max((cap - lo) / bins, 1e-9)
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw) ?? raw
  const start = Math.floor(lo / step) * step
  const nb = Math.max(1, Math.ceil((cap - start) / step + 1e-9))
  const out = Array.from({ length: nb }, (_, i) => ({ name: `${+(start + i * step).toFixed(1)}–${+(start + (i + 1) * step).toFixed(1)}`, value: 0 }))
  out[nb - 1].name = `${+(start + (nb - 1) * step).toFixed(1)}+`
  v.forEach(x => { out[Math.min(nb - 1, Math.max(0, Math.floor((x - start) / step)))].value++ })
  return out
}

export const STATE_NAMES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
}
