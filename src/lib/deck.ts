import { groupBy, statusSummary, countBy, toRows, lateDays } from './analytics'
import { dayNum, fmtDate, inWindow, monthLabel, monthOf, weekStart, weekday } from './dates'
import { clientOfTitle, latestForm } from './forms'
import { buildEvals, fmtDur, QS, summarize } from './speedway'
import { buildUEvals, overallRow, sectionRows, uSummarize, SURVEYS } from './usls'
import type { Rec } from './types'

/* ---------- slide model: everything is positioned in inches on a 13.333 x 7.5 slide ---------- */
export const W = 13.333
export const H = 7.5
export const C = { dark: '#1a2338', brand: '#b5871a', mid: '#d1a63a', light: '#f3e8c8', bg: '#f6f5f1', brown: '#2b3a5c', text: '#1d2433', muted: '#6b7284', card: '#ffffff', line: '#e7e2d3' }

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

export interface DeckOptions { project: string; month: string; from?: string; to?: string; dateField: 'dueDate' | 'shopDate' }

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const barsEl = (x: number, y: number, w: number, h: number, title: string, rows: BarRow[], color = C.brand): El => ({ id: uid(), x, y, w, h, t: 'bars', title, rows, color })
const colsEl = (x: number, y: number, w: number, h: number, title: string, rows: BarRow[], color = C.brand): El => ({ id: uid(), x, y, w, h, t: 'cols', title, rows, color })
const tableEl = (x: number, y: number, w: number, h: number, head: string[], rows: string[][]): El => ({ id: uid(), x, y, w, h, t: 'table', head, rows })
/** a row of KPI cards across the slide */
function kpiRow(items: [string, string, string?][], y: number, h = 1.3): El[] {
  const gap = 0.12, w = (12.3 - gap * (items.length - 1)) / items.length
  return items.map(([label, value, color], i) => ({ id: uid(), x: 0.5 + i * (w + gap), y, w, h, t: 'kpi', label, value, color: color ?? C.brand }) as El)
}
const wday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** Build the report for one project (or all) and a month or a date range (or all dates) from the records, their forms and their questions. */
export function buildDeck(allRecs: Rec[], o: DeckOptions): Deck {
  const inRange = (d: string | null) => {
    if (!o.from && !o.to) return !o.month || (d ?? '').startsWith(o.month)
    return !!d && (!o.from || d >= o.from) && (!o.to || d <= o.to)
  }
  const recs = allRecs.filter(r => !r.demo && (!o.project || r.formName === o.project) && inRange(r[o.dateField]))
  const scope = o.project || 'All projects'
  const dates = recs.map(r => r[o.dateField]).filter((d): d is string => inWindow(d)).sort()
  const period = o.from || o.to ? `${o.from ? fmtDate(o.from) : 'start'} – ${o.to ? fmtDate(o.to) : 'latest'}` : o.month ? monthLabel(o.month) : dates.length ? `${fmtDate(dates[0])} – ${fmtDate(dates[dates.length - 1])}` : 'All dates'
  const s = statusSummary(recs)
  const withForm = recs.map(r => ({ r, f: latestForm(r.shopId)! })).filter(x => x.f)
  const scored = withForm.filter(x => x.f.pct != null)
  const pcts = scored.map(x => x.f.pct as number)
  const meanScore = avg(pcts)
  const slides: Slide[] = []
  const spanDays = dates.length ? dayNum(dates[dates.length - 1]) - dayNum(dates[0]) : 0
  const weekly = spanDays <= 45 // short period: week by week, otherwise month by month

  /* ---------- shared figures ---------- */
  const shoppers = groupBy(recs, r => r.shopper).sort((a, b) => b.total - a.total)
  const states = groupBy(recs, r => r.state || 'Unknown').sort((a, b) => b.total - a.total)
  const projGroups = groupBy(recs, r => r.formName).sort((a, b) => b.total - a.total)
  const scoreBy = (key: (r: Rec) => string) => {
    const m = new Map<string, number[]>()
    scored.forEach(x => (m.get(key(x.r)) ?? m.set(key(x.r), []).get(key(x.r))!).push(x.f.pct as number))
    return m
  }
  const byShopperScore = scoreBy(r => r.shopper), byStateScore = scoreBy(r => r.state || 'Unknown'), byProjScore = scoreBy(r => r.formName)
  const best = (m: Map<string, number[]>, min = 3) => [...m].filter(([, v]) => v.length >= min).map(([k, v]) => [k, avg(v) as number, v.length] as const).sort((a, b) => b[1] - a[1])
  const sectionAvg = (() => {
    const m = new Map<string, number[]>()
    withForm.forEach(x => x.f.sections.forEach(sec => { if (sec.p != null) { const k = o.project ? sec.n : `${clientOfTitle(x.f.title)} · ${sec.n}`; (m.get(k) ?? m.set(k, []).get(k)!).push(sec.p) } }))
    return [...m].map(([n, v]) => ({ n, v: avg(v) as number, c: v.length })).sort((a, b) => b.v - a.v)
  })()
  const bucket = (iso: string) => (weekly ? weekStart(iso) : monthOf(iso))
  const bucketLabel = (b: string) => (weekly ? fmtDate(b).replace(/, \d{4}$/, '') : monthLabel(b))
  const ld = recs.map(lateDays).filter((x): x is number => x != null)

  /* 1 · title */
  slides.push({
    id: uid(), dark: true,
    els: [
      text(0.9, 1.9, 11.5, 1.6, scope, 44, { bold: true, color: '#ffffff' }),
      text(0.9, 3.55, 11.5, 0.6, 'Analytics report', 24, { color: '#e8cf8b' }),
      text(0.9, 4.4, 11.5, 0.5, period, 20, { color: '#ffffff' }),
      text(0.9, 5.0, 11.5, 0.5, `${nm(s.total)} assignments  ·  ${nm(withForm.length)} forms  ·  ${s.shoppers} shoppers  ·  ${s.states} states`, 16, { color: '#f3e8c8' }),
      text(0.9, 6.7, 11.5, 0.4, `Integritus Analytics  ·  generated ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`, 12, { color: '#e8cf8b' }),
    ],
  })

  /* 2 · executive summary */
  const bullets: string[] = [
    `${nm(s.total)} assignments in ${period}: ${nm(s.finalized)} finalized (${pct(s.rate)}), ${nm(s.excluded)} excluded.`,
    s.onTimeRate != null ? `${pct(s.onTimeRate)} of shops were done on or before the due date; ${nm(s.late)} were shopped late.` : 'Shop dates are not available for an on-time check.',
    meanScore != null ? `${nm(withForm.length)} forms are linked; the average form score is ${pct(meanScore)} (${pcts.filter(p => p >= 90).length} at 90% or more, ${pcts.filter(p => p < 70).length} below 70%).` : 'No forms are linked to these assignments.',
    shoppers[0] ? `${shoppers[0].name} did the most shops (${nm(shoppers[0].total)}); work is spread across ${s.shoppers} shoppers and ${s.states} states.` : '',
  ].filter(Boolean)
  slides.push(base('Executive summary', scope, [
    ...kpiRow([['Assignments', nm(s.total)], ['Finalized', nm(s.finalized), C.mid], ['Excluded', nm(s.excluded), C.brown], ['Completion rate', pct(s.rate), C.dark], ['On-time', s.onTimeRate == null ? '-' : pct(s.onTimeRate), C.mid], ['Forms', nm(withForm.length)]], 1.45, 1.5),
    text(0.6, 3.3, 12.1, 0.4, 'Highlights', 18, { bold: true, color: C.brand }), text(0.6, 3.8, 12.1, 3.0, bullets.join('\n'), 17, { color: C.text, bullets: true }),
  ]))

  /* 3 · project breakdown */
  slides.push(base('Project breakdown', scope, [
    tableEl(0.6, 1.4, 12.1, 5.4, ['Project', 'Assigned', 'Finalized', 'Excluded', 'Completion', 'On-time', 'Forms', 'Avg score'],
      projGroups.slice(0, 11).map(g => {
        const rs = recs.filter(r => r.formName === g.name), st = statusSummary(rs)
        return [clip(g.name, 44), nm(g.total), nm(g.finalized), nm(g.excluded), pct(g.rate), st.onTimeRate == null ? '-' : pct(st.onTimeRate), nm(rs.filter(r => latestForm(r.shopId)).length), byProjScore.get(g.name) ? pct(avg(byProjScore.get(g.name)!)) : '-']
      })),
  ]))

  /* 4 · workload & status */
  const series = recs.reduce((m, r) => { const d = r[o.dateField]; if (d && inWindow(d)) m.set(bucket(d), (m.get(bucket(d)) ?? 0) + 1); return m }, new Map<string, number>())
  const cols = [...series].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => ({ label: bucketLabel(k), value: v, text: String(v) }))
  const statusRows = toRows(countBy(recs, r => r.status)).map(x => ({ label: x.name, value: x.value, text: String(x.value) }))
  slides.push(base('Workload and status', scope, [
    colsEl(0.6, 1.4, 6.6, 5.4, weekly ? 'Assignments per week' : 'Assignments per month', cols),
    barsEl(7.6, 1.4, 5.1, 2.5, 'Status', statusRows, C.mid),
    barsEl(7.6, 4.2, 5.1, 2.6, projGroups.length > 1 ? 'Completion rate by project' : 'Assignments by shopper (top 5)',
      projGroups.length > 1 ? projGroups.map(g => ({ label: clip(g.name, 30), value: g.rate, text: pct(g.rate) })) : shoppers.slice(0, 5).map(g => ({ label: g.name, value: g.total, text: String(g.total) })), C.brown),
  ]))

  /* 5 · timeliness */
  const wdCount = wday.map((_, i) => recs.filter(r => inWindow(r.shopDate) && weekday(r.shopDate!) === i).length)
  const lateBy = shoppers.map(g => ({ g, late: g.late })).filter(x => x.late).sort((a, b) => b.late - a.late).slice(0, 5)
  slides.push(base('Timeliness', scope, [
    ...kpiRow([['On-time shops', s.onTimeRate == null ? '-' : pct(s.onTimeRate), C.mid], ['Shopped late', nm(s.late), C.brown], ['Average days late', s.avgLate == null ? '-' : s.avgLate.toFixed(1), C.dark], ['Missing shop date', nm(s.missingShopDate), C.muted]], 1.4),
    colsEl(0.6, 2.95, 6.4, 3.85, 'Shops done per weekday', wday.map((d, i) => ({ label: d, value: wdCount[i], text: String(wdCount[i]) })), C.brand),
    barsEl(7.4, 2.95, 5.3, 3.85, 'Late shops by shopper (top 5)', lateBy.length ? lateBy.map(x => ({ label: x.g.name, value: x.late, text: String(x.late) })) : [{ label: 'No late shops', value: 0, text: '0' }], C.brown),
  ]))
  void ld

  /* 6 · forms & scores */
  const bands = [['Below 50%', 0, 50], ['50 – 69%', 50, 70], ['70 – 89%', 70, 90], ['90% and above', 90, 101]] as const
  slides.push(base('Forms and scores', scope, withForm.length ? [
    ...kpiRow([['Forms', nm(withForm.length)], ['Average score', pct(meanScore), C.dark], ['Scored 90% or more', nm(pcts.filter(p => p >= 90).length), C.mid], ['Scored below 70%', nm(pcts.filter(p => p < 70).length), C.brown]], 1.4),
    barsEl(0.6, 3.0, 5.9, 3.8, 'Score distribution (number of forms)', bands.map(([n, lo, hi]) => ({ label: n, value: pcts.filter(p => p >= lo && p < hi).length, text: String(pcts.filter(p => p >= lo && p < hi).length) })), C.brand),
    barsEl(6.9, 3.0, 5.8, 3.8, 'Average score by section', sectionAvg.slice(0, 7).map(x => ({ label: clip(x.n, 34), value: x.v, text: pct(x.v) })), C.mid),
  ] : [text(0.8, 2, 11, 1, 'No forms are linked to the assignments in this selection.', 20, { color: C.muted })]))

  /* 7 · score trend & by project */
  const trend = new Map<string, number[]>()
  scored.forEach(x => { const d = x.r[o.dateField]; if (d && inWindow(d)) (trend.get(bucket(d)) ?? trend.set(bucket(d), []).get(bucket(d))!).push(x.f.pct as number) })
  slides.push(base('Score trend', scope, withForm.length ? [
    colsEl(0.6, 1.4, 6.6, 5.4, weekly ? 'Average form score per week (%)' : 'Average form score per month (%)', [...trend].sort((a, b) => a[0].localeCompare(b[0])).map(([k, v]) => ({ label: bucketLabel(k), value: avg(v) as number, text: (avg(v) as number).toFixed(1) })), C.mid),
    barsEl(7.6, 1.4, 5.1, 5.4, 'Average form score by project', [...byProjScore].map(([k, v]) => ({ label: clip(k, 30), value: avg(v) as number, text: pct(avg(v)) })).sort((a, b) => b.value - a.value), C.brand),
  ] : [text(0.8, 2, 11, 1, 'No forms are linked to the assignments in this selection.', 20, { color: C.muted })]))

  /* 8 · shopper performance */
  slides.push(base('Shopper performance', scope, [
    tableEl(0.6, 1.4, 12.1, 5.4, ['Shopper', 'Assignments', 'Finalized', 'Completion', 'On-time', 'Late shops', 'Avg form score'],
      shoppers.slice(0, 11).map(g => [g.name, nm(g.total), nm(g.finalized), pct(g.rate), g.lateKnown ? pct(((g.lateKnown - g.late) / g.lateKnown) * 100) : '-', String(g.late), byShopperScore.get(g.name) ? pct(avg(byShopperScore.get(g.name)!)) : '-'])),
  ]))

  /* 9 · shopper ranking by score */
  const bs = best(byShopperScore)
  slides.push(base('Shopper form scores', scope, bs.length ? [
    barsEl(0.6, 1.4, 6.0, 5.4, 'Highest average form score (3+ forms)', bs.slice(0, 8).map(x => ({ label: x[0], value: x[1], text: pct(x[1]) })), C.brand),
    barsEl(7.0, 1.4, 5.7, 5.4, 'Lowest average form score (3+ forms)', bs.slice(-8).reverse().map(x => ({ label: x[0], value: x[1], text: pct(x[1]) })), C.brown),
  ] : [text(0.8, 2, 11, 1, 'No shopper has 3 or more scored forms in this selection.', 20, { color: C.muted })]))

  /* 10 · geography */
  slides.push(base('Geographic view', scope, [
    barsEl(0.6, 1.4, 6.2, 5.4, 'Assignments by state', states.slice(0, 10).map(g => ({ label: g.name, value: g.total, text: String(g.total) }))),
    tableEl(7.2, 1.4, 5.5, 5.4, ['State', 'Assignments', 'Completion', 'Avg score'], states.slice(0, 10).map(g => [g.name, nm(g.total), pct(g.rate), byStateScore.get(g.name) ? pct(avg(byStateScore.get(g.name)!)) : '-'])),
  ]))

  /* 11 · state scorecard */
  const bst = best(byStateScore, 3)
  slides.push(base('State scorecard', scope, bst.length ? [
    barsEl(0.6, 1.4, 6.0, 5.4, 'Highest average form score by state', bst.slice(0, 8).map(x => ({ label: `${x[0]} (${x[2]} forms)`, value: x[1], text: pct(x[1]) })), C.brand),
    barsEl(7.0, 1.4, 5.7, 5.4, 'Lowest average form score by state', bst.slice(-8).reverse().map(x => ({ label: `${x[0]} (${x[2]} forms)`, value: x[1], text: pct(x[1]) })), C.brown),
  ] : [text(0.8, 2, 11, 1, 'No state has 3 or more scored forms in this selection.', 20, { color: C.muted })]))

  /* 12 + 13 · Dragon View: sections and questions of the chosen project */
  slides.push(...dragonSlides(recs, o.project, scope, sectionAvg, withForm.length))

  /* 14 · lowest and highest forms */
  const formRow = (x: { r: Rec; f: NonNullable<ReturnType<typeof latestForm>> }) => [x.f.id, clip(x.r.shopper, 18), x.r.state || '-', pct(x.f.pct, 0)]
  const lowest = [...scored].sort((a, b) => (a.f.pct as number) - (b.f.pct as number)).slice(0, 8), highest = [...scored].sort((a, b) => (b.f.pct as number) - (a.f.pct as number)).slice(0, 8)
  slides.push(base('Lowest and highest scoring forms', scope, scored.length ? [
    text(0.6, 1.35, 5.9, 0.4, 'Lowest scores (review first)', 16, { bold: true, color: C.brown }),
    tableEl(0.6, 1.8, 5.9, 5.0, ['Form', 'Shopper', 'State', 'Score'], lowest.map(formRow)),
    text(6.9, 1.35, 5.8, 0.4, 'Highest scores', 16, { bold: true, color: C.brand }),
    tableEl(6.9, 1.8, 5.8, 5.0, ['Form', 'Shopper', 'State', 'Score'], highest.map(formRow)),
  ] : [text(0.8, 2, 11, 1, 'No scored forms in this selection.', 20, { color: C.muted })]))

  /* 15 · findings & recommendations */
  const find: string[] = []
  if (sectionAvg.length > 1) find.push(`Strongest section: ${sectionAvg[0].n} (${pct(sectionAvg[0].v)}). Weakest: ${sectionAvg[sectionAvg.length - 1].n} (${pct(sectionAvg[sectionAvg.length - 1].v)}).`)
  if (bs.length > 1) find.push(`Best average form score by shopper: ${bs[0][0]} (${pct(bs[0][1])}); lowest: ${bs[bs.length - 1][0]} (${pct(bs[bs.length - 1][1])}).`)
  if (bst.length > 1) find.push(`Best state by form score: ${bst[0][0]} (${pct(bst[0][1])}); lowest: ${bst[bst.length - 1][0]} (${pct(bst[bst.length - 1][1])}).`)
  if (states[0]) find.push(`${states[0].name} has the most assignments (${nm(states[0].total)}, ${pct((states[0].total / (s.total || 1)) * 100, 0)} of the total).`)
  if (s.excluded) find.push(`${nm(s.excluded)} assignments were excluded.`)
  if (pcts.filter(p => p < 70).length) find.push(`${nm(pcts.filter(p => p < 70).length)} forms scored below 70%.`)
  const rec: string[] = []
  if (sectionAvg.length > 1) rec.push(`Coach shoppers on "${sectionAvg[sectionAvg.length - 1].n}", the weakest section.`)
  if (bs.length > 1) rec.push(`Share what ${bs[0][0]} does well with the lower-scoring shoppers.`)
  if (s.onTimeRate != null && s.onTimeRate < 98) rec.push(`Bring the ${nm(s.late)} late shops forward: plan visits earlier in the period.`)
  if (bst.length > 1) rec.push(`Review how shops are run in ${bst[bst.length - 1][0]}, the lowest-scoring state.`)
  if (s.excluded) rec.push('Check why assignments were excluded and whether they can be avoided.')
  slides.push(base('Key findings and recommendations', scope, [
    text(0.6, 1.35, 6.0, 0.4, 'Key findings', 18, { bold: true, color: C.brand }), text(0.6, 1.85, 6.0, 4.9, find.join('\n') || 'No findings for this selection.', 15, { color: C.text, bullets: true }),
    text(7.0, 1.35, 5.7, 0.4, 'Recommendations', 18, { bold: true, color: C.brown }), text(7.0, 1.85, 5.7, 4.9, rec.join('\n') || 'Keep up the current approach.', 15, { color: C.text, bullets: true }),
  ]))

  /* 16 · notes */
  slides.push(base('Notes and definitions', scope, [
    text(0.6, 1.4, 12.1, 5.4, [
      `Selection: ${scope}, ${period}. Dates are the assignment due dates.`,
      'Finalized and Excluded come from the assignment status; completion rate = finalized / assignments.',
      'On-time = shop date on or before the due date. Late shops = shop date after the due date.',
      'Form score = the overall score printed on the shop review form (Form 2, the final form of each shop).',
      'Section scores are points earned / points possible for that section of the form.',
      'Score bands: below 50%, 50 to 69%, 70 to 89%, 90% and above.',
      'Add your own notes, change any number or text, and save or download this report.',
    ].join('\n'), 15, { color: C.text, bullets: true }),
  ]))

  const name = `${scope}${o.from || o.to ? ' - ' + period : o.month ? ' - ' + monthLabel(o.month) : ''}`
  return { id: uid(), name, slides }
}

/** the section and question slides of the Dragon View for one project (or a project comparison when several are selected) */
function dragonSlides(recs: Rec[], project: string, scope: string, sectionAvg: { n: string; v: number; c: number }[], nForms: number): Slide[] {
  const out: Slide[] = []
  if (!project) {
    out.push(base('Section scorecard', scope, nForms ? [tableEl(0.6, 1.4, 12.1, 5.4, ['Project · section', 'Forms', 'Average score'], sectionAvg.slice(0, 11).map(x => [clip(x.n, 70), nm(x.c), pct(x.v)]))] : [text(0.8, 2, 11, 1, 'No forms in this selection.', 20, { color: C.muted })]))
    out.push(base('Question-wise analytics', scope, [text(0.8, 1.6, 11.5, 1.2, 'Choose a single project when you build the report to get the question-by-question slides (the same analysis as Dragon View).', 20, { color: C.muted })]))
    return out
  }
  if (project.startsWith('Speedway')) {
    const evs = buildEvals(recs)
    if (!evs.length) return [base('Delivery verification detail', scope, [text(0.8, 2, 11, 1, 'No forms in this selection.', 20, { color: C.muted })])]
    const st = (k: string) => summarize(evs, QS.find(q => q.key === k)!)
    const succ = st('succ'), present = st('present'), issues = st('issues'), zip = st('zip'), fill = st('fill'), items = st('items'), cond = st('conduct'), wait = st('wait')
    out.push(base('Section scorecard', scope, [tableEl(0.6, 1.4, 12.1, 1.6, ['Section', 'Forms', 'Average score'], sectionAvg.map(x => [x.n, nm(x.c), pct(x.v)])),
      ...kpiRow([['Successful audits', succ.opts[0].pct ? pct(succ.opts[0].pct) : '0%', C.brand], ['Driver check-in present', present.opts[0].pct ? pct(present.opts[0].pct) : '0%', C.mid], ['Reported an issue', issues.opts[0].pct ? pct(issues.opts[0].pct) : '0%', C.brown], ['Zip ties attached', zip.score == null ? '-' : pct(zip.score), C.dark]], 3.3, 1.5)]))
    const opt = (stt: ReturnType<typeof summarize>) => stt.opts.filter(o2 => o2.n).map(o2 => ({ label: clip(o2.label, 34), value: o2.n, text: `${o2.n} (${pct(o2.pct, 0)})` }))
    out.push(base('Question-wise analytics', scope, [
      colsEl(0.6, 1.4, 6.2, 2.9, 'Day of the week', st('day').opts.map(o2 => ({ label: o2.label.slice(0, 3), value: o2.n, text: String(o2.n) })), C.brand),
      barsEl(7.2, 1.4, 5.5, 2.9, 'Inventory verification type', opt(st('inv')), C.mid),
      barsEl(0.6, 4.5, 6.2, 2.4, 'Zip ties on the totes', opt(zip), C.brown),
      tableEl(7.2, 4.5, 5.5, 2.4, ['Measure', 'Average', 'Median'], [
        ['Time waiting (min:sec)', fmtDur(wait.mean), fmtDur(wait.median)], ['Time conducting (min:sec)', fmtDur(cond.mean), fmtDur(cond.median)],
        ['Items or totes scanned', items.mean == null ? '-' : items.mean.toFixed(0), items.median == null ? '-' : items.median.toFixed(0)], ['Fill rate (%)', fill.mean == null ? '-' : fill.mean.toFixed(1), fill.median == null ? '-' : fill.median.toFixed(1)]]),
    ]))
    return out
  }
  const sv = Object.values(SURVEYS).find(x => project.startsWith(x.match) && Object.keys(x.forms).length)
  const evs = sv ? buildUEvals(recs, sv) : []
  if (!sv || !evs.length) return [base('Question-wise analytics', scope, [text(0.8, 2, 11, 1, 'There is no question-level data for this project.', 20, { color: C.muted })])]
  const secs = sectionRows(evs, sv), ov = overallRow(evs)
  out.push(base('Section scorecard', scope, [tableEl(0.6, 1.4, 12.1, 5.4, ['Section', 'Points earned / possible', 'Average score', 'Forms'],
    [['Overall', `${Math.round(ov.got)} / ${Math.round(ov.max)}`, pct(ov.pct), String(evs.length)], ...secs.map(r => [sv.short[r.name] ?? r.name, r.max ? `${Math.round(r.got)} / ${Math.round(r.max)}` : '-', pct(r.pct), String(r.n)])])]))
  const yn = sv.qs.filter(q => q.kind === 'yn' || q.kind === 'yna').map(q => uSummarize(evs, q)).filter(x => x.answered && x.yesPct != null).sort((a, b) => (a.yesPct as number) - (b.yesPct as number))
  const qrow = (x: ReturnType<typeof uSummarize>) => [clip(x.q.label.replace(/^\d+[A-D]?\.\s*/, ''), 62), pct(x.yesPct), pct(x.opts[1].pct), x.opts[2] ? pct(x.opts[2].pct) : '-', x.score == null ? '-' : pct(x.score)]
  const head = ['Question', 'Yes', 'No', 'N/A', 'Q. score']
  if (!yn.length) out.push(base('Question-wise analytics', scope, [text(0.8, 2, 11, 1, 'This project has no Yes / No questions.', 20, { color: C.muted })]))
  for (let i = 0; i < Math.min(yn.length, 22); i += 11) out.push(base(i ? 'Question-wise analytics (continued)' : 'Question-wise analytics (lowest Yes-rate first)', scope, [tableEl(0.6, 1.4, 12.1, 5.4, head, yn.slice(i, i + 11).map(qrow))]))
  return out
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
        s.addTable([head, ...body], { x: e.x, y: e.y, w: e.w, fontFace: 'Calibri', border: { type: 'solid', pt: 0.5, color: hex(C.line) }, rowH: 0.42, colW: e.head.map((_, j) => (j === 0 ? e.w * (e.head.length > 6 ? 0.3 : 0.38) : (e.w * (e.head.length > 6 ? 0.7 : 0.62)) / Math.max(1, e.head.length - 1))) })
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
        const cw = e.head.map((_, j) => (j === 0 ? e.w * (e.head.length > 6 ? 0.3 : 0.38) : (e.w * (e.head.length > 6 ? 0.7 : 0.62)) / Math.max(1, e.head.length - 1))), rh = 0.42
        let y = e.y
        const row = (cells: string[], head: boolean, odd: boolean) => {
          fill(head ? C.brand : odd ? '#faf8f2' : '#ffffff'); stroke(C.line); doc.rect(e.x, y, e.w, rh, 'FD')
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
