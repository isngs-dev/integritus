import usls from '../data/usls.json'
import yale from '../data/yale.json'
import { latestForm, type FormRec, type ListRow } from './forms'
import type { Rec } from './types'

/** Question-level data read from the survey form PDFs (US LawShield Partner Survey, Yale Vehicle Inspection Audit). */
export interface UQ { id: string; section: string; label: string; kind: 'yn' | 'yna' | 'multi' | 'drop'; opts: string[] }
export interface UForm { a: Record<string, number[]>; p: Record<string, [number, number]>; biz: string | null; city: string | null; st: string | null; mi?: number | null }

/** how a headline number on the page is built from one question */
export interface KpiSpec { label: string; icon: string; color?: string; qid: string; kind: 'yes' | 'no' | 'first'; note?: string; meanQid?: string }
export interface Survey {
  key: 'usls' | 'yale'
  client: string
  title: string
  match: string // form title prefix
  sections: string[] // scored sections, in form order
  short: Record<string, string>
  qs: UQ[]
  forms: Record<string, UForm>
  kpis: KpiSpec[]
  info: { label: string; qid: string }[]
  profile: { title: string; qid: string }[]
  mileage?: boolean
}

const build = (raw: unknown) => raw as { q: UQ[]; f: Record<string, UForm> }
const U = build(usls), Y = build(yale)

export const SURVEYS: Record<'usls' | 'yale', Survey> = {
  usls: {
    key: 'usls', client: 'US LawShield', title: 'US LawShield: Partner Survey', match: 'US LawShield',
    sections: ['Pre-Visit Phone Call & Website Validation', 'Brand Presence & Marketing Materials', 'Employee Engagement & Product Knowledge', 'Training & Compliance', 'Partnership Health'],
    short: {
      'Pre-Visit Phone Call & Website Validation': 'Pre-Visit Call & Website', 'Brand Presence & Marketing Materials': 'Brand Presence & Marketing',
      'Employee Engagement & Product Knowledge': 'Employee Engagement', 'Training & Compliance': 'Training & Compliance', 'Partnership Health': 'Partnership Health',
    },
    qs: U.q, forms: U.f,
    kpis: [
      { label: 'Survey completed', icon: '✔', qid: 'gen_complete', kind: 'yes' },
      { label: 'USLS signage seen', icon: '⚑', color: '#8b5e3c', qid: 'q3', kind: 'yes' },
      { label: 'DealerShield cling', icon: '⛨', qid: 'q4', kind: 'yes' },
      { label: 'Offer training classes', icon: '▤', color: '#8b5e3c', qid: 'train_offer', kind: 'yes' },
      { label: 'Very satisfied partners', icon: '☺', qid: 'q19', kind: 'first', meanQid: 'q20' },
    ],
    info: [{ label: 'Main business type', qid: 'gen_type' }, { label: 'Common POS brand', qid: 'gen_pos' }],
    profile: [{ title: 'Business type', qid: 'gen_type' }, { title: 'Survey completed?', qid: 'gen_complete' }],
  },
  yale: {
    key: 'yale', client: 'Yale Appliance', title: 'Yale Appliance: Vehicle Inspection Audit', match: 'Yale Appliance: Vehicle',
    sections: ['Exterior', 'Interior & Cleanliness', 'Safety', 'Compliance'],
    short: {}, qs: Y.q, forms: Y.f,
    kpis: [
      { label: 'No exterior damage', icon: '✔', qid: 'y1', kind: 'no' },
      { label: 'No safety concerns', icon: '⛨', color: '#8b5e3c', qid: 'y3', kind: 'no' },
      { label: 'Properly in uniform', icon: '☺', qid: 'y5', kind: 'yes' },
      { label: 'Fire extinguisher present', icon: '⚑', color: '#8b5e3c', qid: 'y7', kind: 'yes' },
      { label: 'First aid kit present', icon: '✚', qid: 'y8', kind: 'yes' },
      { label: 'Valid registration', icon: '▤', color: '#8b5e3c', qid: 'y10', kind: 'yes' },
      { label: 'Oil change up to date', icon: '◷', qid: 'y14', kind: 'yes' },
    ],
    info: [{ label: 'Main vehicle type', qid: 'veh_type' }, { label: 'Main plate state', qid: 'plate_state' }],
    profile: [{ title: 'Vehicle type', qid: 'veh_type' }, { title: 'License plate state', qid: 'plate_state' }, { title: 'Interior cleanliness', qid: 'y4' }],
    mileage: true,
  },
}

/** the survey a form belongs to (if we have its question data) */
export const surveyOf = (f: FormRec): Survey | undefined => Object.values(SURVEYS).find(s => f.title.startsWith(s.match) && s.forms[f.id])

export interface UEv { rec: Rec; f: FormRec; u: UForm; score: number | null; state: string; date: string | null; ts: number | null; month: string | null }

/** One evaluation per shop = the form of record (latest version) of every assignment of this survey in `recs`. */
export function buildUEvals(recs: Rec[], sv: Survey): UEv[] {
  const out: UEv[] = []
  for (const rec of recs) {
    if (rec.demo) continue
    const f = latestForm(rec.shopId)
    if (!f || !f.title.startsWith(sv.match)) continue
    const u = sv.forms[f.id]
    if (!u) continue
    const date = f.shopDate ?? rec.shopDate
    out.push({ rec, f, u, score: f.pct, state: rec.state || u.st || '', date, ts: date ? Date.parse(date) : null, month: date ? date.slice(0, 7) : null })
  }
  return out
}
export const uRows = (evs: UEv[]): ListRow[] => evs.map(e => ({ key: e.rec.key, rec: e.rec, f: e.f, open: e.rec.shopId }))

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
export const uAvg = (evs: UEv[]) => mean(evs.filter(e => e.score != null).map(e => e.score as number))
export const avgMileage = (evs: UEv[]) => mean(evs.map(e => e.u.mi).filter((v): v is number => v != null))

export interface UOpt { idx: number; label: string; n: number; pct: number }
export interface UStat {
  q: UQ; answered: number; opts: UOpt[]
  yesPct: number | null // yes / (yes + no), N/A left out
  mean: number | null // 0-10 rating question only
  score: number | null; scored: number; lost: number | null
}

/** Answers of one question across the evaluations: breakdown, yes-rate, question score and points it costs. */
export function uSummarize(evs: UEv[], q: UQ): UStat {
  const opts: UOpt[] = q.opts.map((label, idx) => ({ idx, label, n: 0, pct: 0 }))
  let answered = 0, got = 0, max = 0, scored = 0, lost = 0
  const nums: number[] = []
  for (const e of evs) {
    const a = e.u.a[q.id]
    if (a?.length) { answered++; a.forEach(i => { opts[i].n++ }); if (q.id === 'q20') nums.push(a[0]) }
    const p = e.u.p[q.id]
    if (p && p[1] > 0) { got += p[0]; max += p[1]; scored++; if (e.f.max) lost += ((p[1] - p[0]) / e.f.max) * 100 }
  }
  opts.forEach(o => (o.pct = answered ? (o.n / answered) * 100 : 0))
  const yn = q.kind === 'yn' || q.kind === 'yna'
  const yes = yn ? opts[0].n : 0, no = yn ? opts[1].n : 0
  return {
    q, answered, opts, yesPct: yn && yes + no ? (yes / (yes + no)) * 100 : null,
    mean: mean(nums), score: max ? (got / max) * 100 : null, scored, lost: scored && evs.length ? lost / evs.length : null,
  }
}
export const uWith = (evs: UEv[], q: UQ, idx: number) => evs.filter(e => e.u.a[q.id]?.includes(idx))

export interface SecRow { name: string; got: number; max: number; pct: number | null; n: number }
/** Points earned / possible per section (from the score summary at the top of each form). Score = average of the evaluations' own section scores. */
export function sectionRows(evs: UEv[], sv: Survey): SecRow[] {
  return sv.sections.map(name => {
    let got = 0, max = 0
    const ps: number[] = []
    for (const e of evs) { const s = e.f.sections.find(x => x.n === name); if (s && s.m) { got += s.g ?? 0; max += s.m; if (s.p != null) ps.push(s.p) } }
    return { name, got, max, n: ps.length, pct: mean(ps) }
  })
}
export function overallRow(evs: UEv[]) {
  let got = 0, max = 0
  for (const e of evs) if (e.f.max) { got += e.f.got ?? 0; max += e.f.max }
  return { got, max, pct: uAvg(evs) }
}

/** printed answer text per question, used by the form viewer */
export function uAnswerRows(u: UForm, sv: Survey) {
  return sv.qs.map(q => {
    const a = u.a[q.id]
    const text = a?.length ? a.map(i => q.opts[i]).join('; ') : '-'
    return { q, a: text, pts: u.p[q.id] ?? null }
  })
}
