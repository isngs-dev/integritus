import usls from '../data/usls.json'
import yale from '../data/yale.json'
import mystery from '../data/mystery.json'
import dc from '../data/dc.json'
import { latestForm, type FormRec, type ListRow } from './forms'
import type { Rec } from './types'
import type { ParsedQ } from './htmlForm'

/** Question-level data read from the survey forms (US LawShield Partner Survey + Mystery Member, Yale Vehicle Inspection + DC Safety). */
export interface UQ { id: string; section: string; label: string; kind: 'yn' | 'yna' | 'multi' | 'drop'; opts: string[] }
export interface UForm { a: Record<string, number[]>; p: Record<string, [number, number]>; biz: string | null; city: string | null; st: string | null; mi?: number | null }

/** how a headline number on the page is built from one question */
export interface KpiSpec { label: string; icon: string; color?: string; qid: string; kind: 'yes' | 'no' | 'first'; note?: string; meanQid?: string }
export interface Survey {
  key: string
  client: string
  project: string
  title: string
  match: string // form title prefix
  sections: string[] // scored sections, in form order
  short: Record<string, string>
  qs: UQ[]
  forms: Record<string, UForm>
  kpis: KpiSpec[]
  info: { label: string; find: string }[] // headline facts: the question is found by the start of its text
  profile: { title: string; find: string }[]
  mileage?: boolean
  dynamic?: boolean // created from imported forms (no built-in data)
}

interface Raw { q: UQ[]; f: Record<string, UForm>; scored?: string[] }
const raw = (r: unknown) => r as Raw

export const SURVEYS: Record<string, Survey> = {
  usls: {
    key: 'usls', client: 'US LawShield', project: 'Partner Survey', title: 'US LawShield: Partner Survey', match: 'US LawShield: Partner',
    sections: ['Pre-Visit Phone Call & Website Validation', 'Brand Presence & Marketing Materials', 'Employee Engagement & Product Knowledge', 'Training & Compliance', 'Partnership Health'],
    short: {
      'Pre-Visit Phone Call & Website Validation': 'Pre-Visit Call & Website', 'Brand Presence & Marketing Materials': 'Brand Presence & Marketing',
      'Employee Engagement & Product Knowledge': 'Employee Engagement', 'Training & Compliance': 'Training & Compliance', 'Partnership Health': 'Partnership Health',
    },
    qs: raw(usls).q, forms: raw(usls).f,
    kpis: [{ label: 'Survey completed', icon: '✔', qid: 'gen_complete', kind: 'yes' }],
    info: [{ label: 'Main business type', find: 'Business Type' }, { label: 'Common POS brand', find: 'What brand of POS' }],
    profile: [{ title: 'Business type', find: 'Business Type' }, { title: 'Survey completed?', find: 'Were you able to complete' }],
  },
  mystery: {
    key: 'mystery', client: 'US LawShield', project: 'Mystery Member', title: 'US LawShield: Mystery Member', match: 'US LawShield: Mystery',
    sections: raw(mystery).scored ?? [], short: {}, qs: raw(mystery).q, forms: raw(mystery).f, kpis: [],
    info: [{ label: 'Common joining month', find: 'Month you joined' }, { label: 'Signup experience', find: 'How was your signup' }],
    profile: [{ title: 'Month joined as a mystery member', find: 'Month you joined' }, { title: 'Signup experience', find: 'How was your signup' }, { title: 'First month as a mystery member?', find: 'Is this your first month' }],
  },
  yale: {
    key: 'yale', client: 'Yale Appliance', project: 'Vehicle Inspection Audit', title: 'Yale Appliance: Vehicle Inspection Audit', match: 'Yale Appliance: Vehicle',
    sections: raw(yale).scored ?? [], short: {}, qs: raw(yale).q, forms: raw(yale).f, kpis: [],
    info: [{ label: 'Main vehicle type', find: 'Vehicle Type' }, { label: 'Main plate state', find: 'License Plate State' }],
    profile: [{ title: 'Vehicle type', find: 'Vehicle Type' }, { title: 'License plate state', find: 'License Plate State' }, { title: 'Interior cleanliness', find: '4. Interior' }],
    mileage: true,
  },
  dc: {
    key: 'dc', client: 'Yale Appliance', project: 'DC Safety Audit', title: 'Yale Appliance: DC Safety Audit', match: 'Yale Appliance: DC Safety',
    sections: raw(dc).scored ?? [], short: {}, qs: raw(dc).q, forms: raw(dc).f, kpis: [], info: [], profile: [],
  },
}

/** the question of a survey that starts with this text (used for the headline facts) */
export const qidOf = (sv: Survey, find: string) => sv.qs.find(q => q.label.toLowerCase().startsWith(find.toLowerCase()))?.id
/** every section that has questions, in form order (scored or not) */
export const questionSections = (sv: Survey) => [...new Set(sv.qs.map(q => q.section))]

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
    const date = rec.dueDate ?? f.shopDate ?? rec.shopDate // the assignment's own date, always inside Jul–Sep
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

/* ---------- forms imported at run time ---------- */
export interface ImportedForm { rec: FormRec; qs: ParsedQ[]; city: string | null; st: string | null }
const BASE = Object.fromEntries(Object.entries(SURVEYS).map(([k, sv]) => [k, { qs: sv.qs.map(q => ({ ...q, opts: [...q.opts] })), forms: { ...sv.forms }, sections: [...sv.sections] }]))
const norm = (t: string) => t.toLowerCase().replace(/^\d+[a-z]?\.\s*/, '').replace(/[:\s]+$/, '').replace(/\s+/g, ' ').trim()

function surveyFor(rec: FormRec): Survey {
  const hit = Object.values(SURVEYS).find(s => rec.title.startsWith(s.match))
  if (hit) return hit
  const i = rec.title.indexOf(':')
  const key = 'x' + rec.title.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24)
  return (SURVEYS[key] = {
    key, client: i < 0 ? rec.title : rec.title.slice(0, i).trim(), project: i < 0 ? rec.title : rec.title.slice(i + 1).trim(), title: rec.title, match: rec.title,
    sections: [], short: {}, qs: [], forms: {}, kpis: [], info: [], profile: [], dynamic: true,
  })
}

/** Rebuild the survey data from the bundled forms plus the imported ones (an imported form replaces the bundled form of the same shop). */
export function applyImportedSurveys(items: ImportedForm[]) {
  for (const k of Object.keys(SURVEYS)) {
    if (SURVEYS[k].dynamic) { delete SURVEYS[k]; continue }
    SURVEYS[k].qs = BASE[k].qs.map(q => ({ ...q, opts: [...q.opts] }))
    SURVEYS[k].forms = { ...BASE[k].forms }
    SURVEYS[k].sections = [...BASE[k].sections]
  }
  const shops = new Set(items.map(i => i.rec.shopId))
  for (const sv of Object.values(SURVEYS)) for (const id of Object.keys(sv.forms)) if (shops.has(id.split('-')[0])) delete sv.forms[id]
  for (const it of items) {
    if (it.rec.title.startsWith('Speedway')) continue // Speedway has its own page
    const sv = surveyFor(it.rec)
    it.rec.sections.filter(s => s.m).forEach(s => { if (!sv.sections.includes(s.n)) sv.sections.push(s.n) })
    const a: Record<string, number[]> = {}, p: Record<string, [number, number]> = {}
    for (const pq of it.qs) {
      if (pq.kind === 'text' || pq.kind === 'area' || pq.opts.length < 2) continue
      if (pq.kind === 'drop' && pq.opts.every(o => /^\d{1,2}$/.test(o)) && pq.opts.length > 8) continue
      let q = sv.qs.find(x => norm(x.label) === norm(pq.label) && x.section === pq.section) ?? sv.qs.find(x => norm(x.label) === norm(pq.label))
      if (!q) {
        let n = sv.qs.length + 1
        while (sv.qs.some(x => x.id === 'x' + n)) n++
        q = { id: 'x' + n, section: pq.section, label: pq.label, kind: pq.kind as UQ['kind'], opts: [] }
        sv.qs.push(q)
      }
      const idx: number[] = []
      for (const i of pq.sel) {
        const o = pq.opts[i]
        let k = q.opts.findIndex(x => norm(x) === norm(o))
        if (k < 0) { q.opts.push(o); k = q.opts.length - 1 }
        idx.push(k)
      }
      if (idx.length) a[q.id] = idx
      if (pq.pts) p[q.id] = pq.pts
    }
    const mi = Number(it.qs.find(x => x.label.toLowerCase().startsWith('vehicle mileage'))?.text?.replace(/,/g, ''))
    sv.forms[it.rec.id] = { a, p, biz: null, city: it.city, st: it.st, mi: Number.isFinite(mi) ? mi : null }
  }
  for (const sv of Object.values(SURVEYS)) {
    if (!sv.dynamic) continue
    sv.profile = sv.qs.filter(q => q.kind === 'drop' || q.kind === 'multi').slice(0, 2).map(q => ({ title: q.label.length > 60 ? q.label.slice(0, 58) + '…' : q.label, find: q.label.slice(0, 40) }))
  }
}
