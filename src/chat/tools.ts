/* The assistant's hands: every number it quotes is computed here, from the same data the dashboard shows. */
import { latestForm, type FormRec } from '../lib/forms'
import { clientOfTitle } from '../lib/forms'
import { inWindow, monthLabel, monthOf, weekStart, weekday } from '../lib/dates'
import { isExcluded, isFinal, lateDays } from '../lib/analytics'
import { buildEvals, fmtDur, QS, STATE_NAMES, spOf, summarize, answerRows } from '../lib/speedway'
import { SURVEYS, buildUEvals, uAnswerRows, uSummarize, type Survey } from '../lib/usls'
import type { Rec } from '../lib/types'

type Args = Record<string, unknown>
interface Row { rec: Rec; f?: FormRec; project: string; client: string; score: number | null; month: string }

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const r1 = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? null : Math.round(v * 10) / 10)
const r2 = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? null : Math.round(v * 100) / 100)
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
function normMonth(s: string): string {
  const t = s.trim().toLowerCase()
  const iso = t.match(/^(\d{4})-(\d{1,2})/)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}`
  const i = MONTHS.findIndex(m => t.startsWith(m))
  return i >= 0 ? `2026-${String(i + 1).padStart(2, '0')}` : t
}

const rowsOf = (all: Rec[]): Row[] =>
  all.filter(r => !r.demo && inWindow(r.dueDate)).map(rec => {
    const f = latestForm(rec.shopId)
    return { rec, f, project: rec.formName, client: clientOfTitle(rec.formName), score: f?.pct ?? null, month: monthOf(rec.dueDate as string) }
  })

const stateMatches = (rec: Rec, q: string) => {
  const t = q.trim().toUpperCase()
  return rec.state.toUpperCase() === t || (STATE_NAMES[rec.state] ?? '').toUpperCase() === t
}

function filterRows(rows: Row[], a: Args): Row[] {
  const client = str(a.client).toLowerCase(), project = str(a.project).toLowerCase(), shopper = str(a.shopper).toLowerCase()
  const status = str(a.status).toLowerCase(), state = str(a.state), month = str(a.month) ? normMonth(str(a.month)) : ''
  const from = str(a.from), to = str(a.to), smin = num(a.score_min), smax = num(a.score_max)
  return rows.filter(x => {
    const r = x.rec
    if (client && !x.client.toLowerCase().includes(client)) return false
    if (project && !x.project.toLowerCase().includes(project)) return false
    if (shopper && !r.shopper.toLowerCase().includes(shopper)) return false
    if (status && r.status.toLowerCase() !== status) return false
    if (state && !stateMatches(r, state)) return false
    if (month && x.month !== month) return false
    if (from && (r.dueDate as string) < from) return false
    if (to && (r.dueDate as string) > to) return false
    if (smin != null && (x.score == null || x.score < smin)) return false
    if (smax != null && (x.score == null || x.score > smax)) return false
    return true
  })
}

const BAND = (p: number) => (p < 75 ? '0 - 74.99' : p < 85 ? '75 - 84.99' : p < 95 ? '85 - 94.99' : '95 - 100')
function keyOf(x: Row, by: string): string {
  switch (by) {
    case 'project': return x.project
    case 'client': return x.client
    case 'month': return x.month
    case 'week': return weekStart(x.rec.dueDate as string)
    case 'state': return x.rec.state || '-'
    case 'shopper': return x.rec.shopper || '-'
    case 'status': return x.rec.status || '-'
    case 'weekday': return WEEKDAYS[weekday(x.rec.dueDate as string)]
    case 'score_band': return x.score == null ? 'No score' : BAND(x.score)
    default: return 'All'
  }
}

function stats(rows: Row[]) {
  const scores = rows.map(x => x.score).filter((v): v is number => v != null)
  const late = rows.map(x => lateDays(x.rec)).filter((v): v is number => v != null)
  const finalized = rows.filter(x => isFinal(x.rec)).length, excluded = rows.filter(x => isExcluded(x.rec)).length
  const other = rows.length - finalized - excluded
  return {
    assignments: rows.length, finalized, excluded, ...(other ? { other_status: other } : {}),
    completion_pct: rows.length ? r1((finalized / rows.length) * 100) : null,
    forms: rows.filter(x => x.f).length, scored_forms: scores.length,
    avg_score: r1(mean(scores)), min_score: scores.length ? r1(Math.min(...scores)) : null, max_score: scores.length ? r1(Math.max(...scores)) : null,
    late_shops: late.filter(d => d > 0).length, avg_days_late: late.length ? r1(mean(late)) : null,
  }
}
type Stats = ReturnType<typeof stats>

const label = (by: string, k: string) => (by === 'month' ? `${monthLabel(k)} (${k})` : k)

function aggregate(all: Rec[], a: Args) {
  const by = str(a.group_by), rows = filterRows(rowsOf(all), a)
  if (!by) return { filters: used(a), total: stats(rows) }
  const m = new Map<string, Row[]>()
  rows.forEach(x => { const k = keyOf(x, by); (m.get(k) ?? m.set(k, []).get(k)!).push(x) })
  let groups = [...m].map(([k, rs]) => ({ group: label(by, k), key: k, ...stats(rs) }))
  const minForms = num(a.min_forms)
  if (minForms) groups = groups.filter(g => g.scored_forms >= minForms)
  const sort = str(a.sort_by), dir = str(a.order) === 'asc' ? 1 : -1 // desc by default
  if (by === 'month' || by === 'week') groups.sort((x, y) => x.key.localeCompare(y.key))
  else if (sort) {
    const key = sort === 'late' ? 'late_shops' : sort
    groups.sort((x, y) => dir * (((x as never)[key] ?? -1) - ((y as never)[key] ?? -1)))
  } else groups.sort((x, y) => y.assignments - x.assignments)
  const limit = Math.min(100, num(a.limit) ?? 25)
  return { filters: used(a), group_by: by, total_groups: groups.length, total: stats(rows), groups: groups.slice(0, limit).map(({ key, ...g }) => { void key; return g }) }
}
const used = (a: Args) => Object.fromEntries(Object.entries(a).filter(([k, v]) => v !== undefined && v !== '' && !['group_by', 'sort_by', 'order', 'limit', 'min_forms'].includes(k)))

const delta = (x: number | null, y: number | null) => (x == null || y == null ? null : r2(y - x))
const pctChange = (x: number | null, y: number | null) => (x == null || y == null || x === 0 ? null : r1(((y - x) / Math.abs(x)) * 100))
function diff(a: Stats, b: Stats) {
  return {
    assignments: { a: a.assignments, b: b.assignments, change: delta(a.assignments, b.assignments), change_pct: pctChange(a.assignments, b.assignments) },
    finalized: { a: a.finalized, b: b.finalized, change: delta(a.finalized, b.finalized), change_pct: pctChange(a.finalized, b.finalized) },
    excluded: { a: a.excluded, b: b.excluded, change: delta(a.excluded, b.excluded), change_pct: pctChange(a.excluded, b.excluded) },
    forms: { a: a.forms, b: b.forms, change: delta(a.forms, b.forms), change_pct: pctChange(a.forms, b.forms) },
    completion_pct: { a: a.completion_pct, b: b.completion_pct, change_points: delta(a.completion_pct, b.completion_pct) },
    avg_score: { a: a.avg_score, b: b.avg_score, change_points: delta(a.avg_score, b.avg_score), change_pct: pctChange(a.avg_score, b.avg_score) },
    late_shops: { a: a.late_shops, b: b.late_shops, change: delta(a.late_shops, b.late_shops), change_pct: pctChange(a.late_shops, b.late_shops) },
  }
}
function compare(all: Rec[], a: Args) {
  const A = (a.a ?? {}) as Args, B = (a.b ?? {}) as Args, by = str(a.group_by)
  const rows = rowsOf(all), ra = filterRows(rows, A), rb = filterRows(rows, B)
  const out: Record<string, unknown> = {
    a: { label: str(A.label) || 'A', filters: used(A), ...stats(ra) }, b: { label: str(B.label) || 'B', filters: used(B), ...stats(rb) },
    overall: diff(stats(ra), stats(rb)),
  }
  if (by) {
    const ga = new Map<string, Row[]>(), gb = new Map<string, Row[]>()
    ra.forEach(x => { const k = keyOf(x, by); (ga.get(k) ?? ga.set(k, []).get(k)!).push(x) })
    rb.forEach(x => { const k = keyOf(x, by); (gb.get(k) ?? gb.set(k, []).get(k)!).push(x) })
    const keys = [...new Set([...ga.keys(), ...gb.keys()])].sort()
    out.by_group = keys.slice(0, 60).map(k => ({ group: label(by, k), ...diff(stats(ga.get(k) ?? []), stats(gb.get(k) ?? [])) }))
  }
  out.note = 'change = b minus a (positive means b is higher). Percent changes are relative; *_points are percentage-point changes.'
  return out
}

function sectionScores(all: Rec[], a: Args) {
  const rows = filterRows(rowsOf(all), a).filter(x => x.f)
  const acc = (rs: Row[]) => {
    const m = new Map<string, number[]>()
    rs.forEach(x => x.f!.sections.forEach(s => { if (s.p != null) (m.get(s.n) ?? m.set(s.n, []).get(s.n)!).push(s.p) }))
    return m
  }
  const total = acc(rows)
  const overall = [...total].map(([section, v]) => ({ section, avg_score: r1(mean(v)), forms: v.length })).sort((x, y) => (x.avg_score ?? 0) - (y.avg_score ?? 0))
  if (!a.split_by_month) return { filters: used(a), forms: rows.length, sections_weakest_first: overall }
  const months = [...new Set(rows.map(x => x.month))].sort()
  const per = months.map(m => ({ m, s: acc(rows.filter(x => x.month === m)) }))
  return {
    filters: used(a), forms: rows.length,
    sections: overall.map(o => {
      const vals = per.map(p => ({ month: monthLabel(p.m), avg_score: r1(mean(p.s.get(o.section) ?? [])), forms: (p.s.get(o.section) ?? []).length }))
      const f = vals.filter(v => v.avg_score != null)
      return { section: o.section, by_month: vals, change_first_to_last_points: f.length > 1 ? r1((f[f.length - 1].avg_score as number) - (f[0].avg_score as number)) : null }
    }),
  }
}

function surveyFor(project: string): Survey | undefined {
  const p = project.toLowerCase()
  return Object.values(SURVEYS).find(s => s.title.toLowerCase().includes(p) || p.includes(s.project.toLowerCase()) || s.match.toLowerCase().includes(p))
}
function questionStats(all: Rec[], a: Args) {
  const project = str(a.project), want = str(a.question).toLowerCase(), max = Math.min(8, num(a.max_questions) ?? 4)
  const recs = filterRows(rowsOf(all), a).map(x => x.rec)
  if (/speedway|delivery/i.test(project)) {
    const evs = buildEvals(recs)
    const qs = want ? QS.filter(q => q.label.toLowerCase().includes(want)) : []
    if (!want) return { project: 'Speedway: Delivery Verification Audit 7-MD', evaluations: evs.length, questions: QS.map(q => ({ section: q.section, question: q.label })) }
    return {
      project: 'Speedway: Delivery Verification Audit 7-MD', evaluations: evs.length,
      questions: qs.slice(0, max).map(q => {
        const s = summarize(evs, q)
        const isTime = q.kind === 'time'
        return {
          question: q.label, answered: s.answered, options: s.opts.map(o => ({ answer: o.label, count: o.n, pct: r1(o.pct) })),
          mean: s.mean == null ? null : isTime ? `${fmtDur(s.mean)} (min:sec)` : r2(s.mean), median: s.median == null ? null : isTime ? `${fmtDur(s.median)} (min:sec)` : r2(s.median),
          question_score_pct: r1(s.score), potential_impact_points: r2(s.impact),
        }
      }),
    }
  }
  const sv = surveyFor(project)
  if (!sv) return { error: 'No question-level data for that project.', available: Object.values(SURVEYS).map(s => s.title) }
  const evs = buildUEvals(recs, sv)
  if (!want) return { project: sv.title, evaluations: evs.length, questions: sv.qs.map(q => ({ section: q.section, question: q.label })) }
  return {
    project: sv.title, evaluations: evs.length,
    questions: sv.qs.filter(q => q.label.toLowerCase().includes(want)).slice(0, max).map(q => {
      const s = uSummarize(evs, q)
      return { question: q.label, section: q.section, answered: s.answered, options: s.opts.map(o => ({ answer: o.label, count: o.n, pct: r1(o.pct) })), yes_pct: r1(s.yesPct), mean_rating: r2(s.mean), question_score_pct: r1(s.score), avg_points_lost_pct: r2(s.lost) }
    }),
  }
}

function listShops(all: Rec[], a: Args) {
  let rows = filterRows(rowsOf(all), a)
  if (a.only_late) rows = rows.filter(x => (lateDays(x.rec) ?? 0) > 0)
  if (a.only_with_form) rows = rows.filter(x => x.f)
  const sort = str(a.sort_by) || 'score', dir = str(a.order) === 'desc' ? -1 : 1
  rows.sort((x, y) => {
    const v = sort === 'due_date' ? (x.rec.dueDate as string).localeCompare(y.rec.dueDate as string) : sort === 'shop_id' ? x.rec.shopId.localeCompare(y.rec.shopId, undefined, { numeric: true }) : (x.score ?? (dir === 1 ? 1e9 : -1)) - (y.score ?? (dir === 1 ? 1e9 : -1))
    return v * dir
  })
  const limit = Math.min(50, num(a.limit) ?? 15)
  return {
    filters: used(a), matching_shops: rows.length,
    shops: rows.slice(0, limit).map(x => ({ shop_id: x.rec.shopId, project: x.project, state: x.rec.state || '-', shopper: x.rec.shopper, status: x.rec.status, due_date: x.rec.dueDate, shop_date: x.rec.shopDate, score_pct: r1(x.score), days_late: lateDays(x.rec) })),
  }
}

function getForm(all: Rec[], a: Args) {
  const id = str(a.shop_id)
  const rec = all.find(r => !r.demo && r.shopId === id)
  const f = latestForm(id)
  if (!rec && !f) return { error: `No shop with ID ${id} in the dashboard.` }
  let answers: { question: string; answer: string }[] | null = null
  if (f) {
    const sp = spOf(f.id)
    const sv = Object.values(SURVEYS).find(s => f.title.startsWith(s.match) && s.forms[f.id])
    if (sp) answers = answerRows(sp).map(x => ({ question: x.q.label, answer: x.a }))
    else if (sv) answers = uAnswerRows(sv.forms[f.id], sv).map(x => ({ question: x.q.label, answer: x.a }))
  }
  return {
    shop_id: id, project: rec?.formName ?? f?.title, state: rec?.state || null, shopper: rec?.shopper ?? f?.shopper, status: rec?.status ?? null,
    due_date: rec?.dueDate ?? null, shop_date: rec?.shopDate ?? null,
    form: f ? { score_pct: r1(f.pct), points: f.got != null && f.max != null ? `${f.got} / ${f.max}` : null, group_average: r1(f.groupAvg), sections: f.sections.map(s => ({ section: s.n, score_pct: r1(s.p), points: s.g != null && s.m != null ? `${s.g} / ${s.m}` : null })), narrative: f.narrative ? f.narrative.slice(0, 1500) : null, answers: answers?.slice(0, 60) ?? null } : 'No form for this shop.',
  }
}

function listValues(all: Rec[], a: Args) {
  const rows = filterRows(rowsOf(all), a), by = str(a.field), m = new Map<string, number>()
  rows.forEach(x => { const k = by === 'month' ? x.month : by === 'state' ? x.rec.state || '-' : keyOf(x, by); m.set(k, (m.get(k) ?? 0) + 1) })
  const list = [...m].sort((x, y) => y[1] - x[1]).slice(0, Math.min(200, num(a.limit) ?? 60))
  return { field: by, distinct: m.size, values: list.map(([value, assignments]) => ({ value: by === 'month' ? label('month', value) : value, assignments })) }
}

function overview(all: Rec[]) {
  const rows = rowsOf(all), months = [...new Set(rows.map(x => x.month))].sort()
  const clients = [...new Set(rows.map(x => x.client))].sort()
  return {
    reporting_window: '1 Jul 2026 to 30 Sep 2026 (the dashboard has no data outside it)',
    total: stats(rows), months: months.map(m => ({ month: monthLabel(m), key: m, ...stats(rows.filter(x => x.month === m)) })),
    clients: clients.map(c => ({ client: c, ...stats(rows.filter(x => x.client === c)) })),
    projects: [...new Set(rows.map(x => x.project))].sort().map(p => ({ project: p, ...stats(rows.filter(x => x.project === p)) })),
    shoppers: new Set(rows.map(x => x.rec.shopper)).size, states: new Set(rows.map(x => x.rec.state).filter(Boolean)).size,
    surveys_with_question_data: Object.values(SURVEYS).filter(s => s.qs.length).map(s => s.title).concat('Speedway: Delivery Verification Audit 7-MD'),
  }
}

const TOOLS: Record<string, (all: Rec[], a: Args) => unknown> = {
  get_overview: all => overview(all), aggregate, compare, section_scores: sectionScores, question_stats: questionStats, list_shops: listShops, get_form: getForm, list_values: listValues,
}

/** Run one tool call; the result is what the assistant sees (JSON text, capped in size). */
export function runTool(name: string, input: unknown, all: Rec[]): string {
  let out: unknown
  try {
    const fn = TOOLS[name]
    out = fn ? fn(all, (input ?? {}) as Args) : { error: `Unknown tool ${name}` }
  } catch (e) {
    out = { error: `Could not compute that: ${e instanceof Error ? e.message : String(e)}` }
  }
  const s = JSON.stringify(out)
  return s.length > 16000 ? s.slice(0, 16000) + '… [truncated: narrow the filters or lower the limit]' : s
}
