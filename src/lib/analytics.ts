import type { Filters, Rec } from './types'
import { addDays, dayNum, inWindow, monthOf, weekStart } from './dates'

export const client = (formName: string) => formName.split(':')[0].trim()
export const isFinal = (r: Rec) => r.status.toLowerCase() === 'finalized'
export const isExcluded = (r: Rec) => r.status.toLowerCase() === 'excluded'
/** Days shop happened after due date. null when either date is missing (never treated as 0). */
export const lateDays = (r: Rec): number | null => (r.dueDate && r.shopDate ? dayNum(r.shopDate) - dayNum(r.dueDate) : null)

export function applyFilters(recs: Rec[], f: Filters, skipDate = false): Rec[] {
  const q = f.shopQuery.trim().toLowerCase()
  return recs.filter(r => {
    if (f.scope === 'original' && r.demo) return false
    if (f.scope === 'demo' && !r.demo) return false
    if (f.projects.length && !f.projects.includes(r.formName)) return false
    if (f.shoppers.length && !f.shoppers.includes(r.shopper)) return false
    if (f.statuses.length && !f.statuses.includes(r.status)) return false
    if (f.states.length && !f.states.includes(r.state)) return false
    if (q && !(r.shopId.toLowerCase().includes(q) || r.shopName.toLowerCase().includes(q) || r.shopCode.toLowerCase().includes(q))) return false
    const d = r[f.dateField]
    if (!skipDate) {
      if ((f.from || f.to || f.months.length) && !d) return false
      if (d && f.from && d < f.from) return false
      if (d && f.to && d > f.to) return false
      if (d && f.months.length && !f.months.includes(monthOf(d))) return false
    }
    return true
  })
}

export function countBy<T>(recs: Rec[], key: (r: Rec) => T) {
  const m = new Map<T, number>()
  recs.forEach(r => m.set(key(r), (m.get(key(r)) ?? 0) + 1))
  return m
}
export const toRows = (m: Map<string, number>, sort = true) => {
  const a = [...m].map(([name, value]) => ({ name, value }))
  return sort ? a.sort((x, y) => y.value - x.value) : a
}

export interface Group { name: string; total: number; finalized: number; excluded: number; other: number; rate: number; late: number; lateKnown: number; avgLate: number | null; shoppers: number; projects: number }
export function groupBy(recs: Rec[], key: (r: Rec) => string): Group[] {
  const m = new Map<string, Rec[]>()
  recs.forEach(r => { const k = key(r); (m.get(k) ?? m.set(k, []).get(k)!).push(r) })
  return [...m].map(([name, rs]) => {
    const finalized = rs.filter(isFinal).length
    const excluded = rs.filter(isExcluded).length
    const ld = rs.map(lateDays).filter((x): x is number => x != null)
    return {
      name, total: rs.length, finalized, excluded, other: rs.length - finalized - excluded, rate: rs.length ? (finalized / rs.length) * 100 : 0,
      late: ld.filter(x => x > 0).length, lateKnown: ld.length, avgLate: ld.length ? ld.reduce((a, b) => a + b, 0) / ld.length : null,
      shoppers: new Set(rs.map(r => r.shopper)).size, projects: new Set(rs.map(r => r.formName)).size,
    }
  })
}

export function series(recs: Rec[], f: Filters, bucket: (iso: string) => string) {
  const m = new Map<string, number>()
  recs.forEach(r => { const d = r[f.dateField]; if (d && inWindow(d)) m.set(bucket(d), (m.get(bucket(d)) ?? 0) + 1) })
  return [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([name, value]) => ({ name, value }))
}
export const byMonth = (recs: Rec[], f: Filters) => series(recs, f, monthOf)
export const byWeek = (recs: Rec[], f: Filters) => series(recs, f, weekStart)
export const byDay = (recs: Rec[], f: Filters) => series(recs, f, d => d)

export function statusSummary(recs: Rec[]) {
  const fin = recs.filter(isFinal).length
  const exc = recs.filter(isExcluded).length
  const ld = recs.map(lateDays).filter((x): x is number => x != null)
  return {
    total: recs.length, finalized: fin, excluded: exc, pending: recs.length - fin - exc,
    rate: recs.length ? (fin / recs.length) * 100 : 0,
    late: ld.filter(x => x > 0).length, lateKnown: ld.length, missingShopDate: recs.filter(r => !r.shopDate).length,
    onTimeRate: ld.length ? (ld.filter(x => x <= 0).length / ld.length) * 100 : null,
    avgLate: ld.length ? ld.reduce((a, b) => a + b, 0) / ld.length : null,
    projects: new Set(recs.map(r => r.formName)).size, shoppers: new Set(recs.map(r => r.shopper)).size,
    locations: new Set(recs.map(r => `${r.shopCode}|${r.shopName}|${r.state}`)).size, states: new Set(recs.map(r => r.state).filter(Boolean)).size,
  }
}

/** Previous period = same length window directly before the selected range (null when no range). */
export function previousPeriod(all: Rec[], f: Filters): Rec[] | null {
  const ds = all.map(r => r[f.dateField]).filter((d): d is string => !!d).sort()
  if (!ds.length) return null
  const from = f.from || ds[0]
  const to = f.to || ds[ds.length - 1]
  const len = dayNum(to) - dayNum(from) + 1
  const pTo = addDays(from, -1), pFrom = addDays(from, -len)
  const prev = applyFilters(all, { ...f, from: pFrom, to: pTo, months: [] })
  return prev.length ? prev : null
}

export function insights(recs: Rec[], f: Filters) {
  const out: { kind: 'finding' | 'highlight' | 'bottleneck' | 'opportunity' | 'recommendation'; text: string }[] = []
  if (!recs.length) return out
  const s = statusSummary(recs)
  const projects = groupBy(recs, r => r.formName).sort((a, b) => b.total - a.total)
  const shoppers = groupBy(recs, r => r.shopper).sort((a, b) => b.total - a.total)
  const states = groupBy(recs, r => r.state || 'Unknown').sort((a, b) => b.total - a.total)
  const months = byMonth(recs, f)
  const weeks = byWeek(recs, f)
  const pct = (n: number, d: number) => (d ? ((n / d) * 100).toFixed(1) : '0')
  out.push({ kind: 'finding', text: `${s.total.toLocaleString()} assignments across ${s.projects} projects, ${s.shoppers} shoppers and ${s.states} states; ${s.rate.toFixed(1)}% are Finalized.` })
  out.push({ kind: 'highlight', text: `"${projects[0].name}" has the highest volume with ${projects[0].total} assignments (${pct(projects[0].total, s.total)}% of the total).` })
  out.push({ kind: 'highlight', text: `Most productive shopper: ${shoppers[0].name} with ${shoppers[0].finalized} finalized of ${shoppers[0].total} assignments.` })
  out.push({ kind: 'highlight', text: `${states[0].name} is the most active state with ${states[0].total} assignments (${pct(states[0].total, s.total)}%).` })
  if (months.length) { const pk = [...months].sort((a, b) => b.value - a.value)[0]; out.push({ kind: 'finding', text: `Peak month is ${pk.name} with ${pk.value} assignments.` }) }
  if (weeks.length >= 4) {
    const h = Math.floor(weeks.length / 2)
    const a = weeks.slice(0, h).reduce((x, y) => x + y.value, 0) / h
    const b = weeks.slice(h).reduce((x, y) => x + y.value, 0) / (weeks.length - h)
    const ch = a ? ((b - a) / a) * 100 : 0
    out.push({ kind: 'finding', text: `Weekly assignment volume is ${ch >= 0 ? 'increasing' : 'decreasing'}: ${Math.abs(ch).toFixed(1)}% ${ch >= 0 ? 'higher' : 'lower'} in the second half of the period.` })
  }
  const lowP = projects.filter(p => p.total >= 5).sort((a, b) => a.rate - b.rate)[0]
  if (lowP && lowP.rate < 100) out.push({ kind: 'bottleneck', text: `Lowest completion among projects (≥5 shops): "${lowP.name}" at ${lowP.rate.toFixed(1)}% (${lowP.finalized}/${lowP.total}).` })
  const exP = [...projects].sort((a, b) => b.excluded - a.excluded)[0]
  if (exP.excluded > 0) out.push({ kind: 'bottleneck', text: `"${exP.name}" has the most exclusions: ${exP.excluded} (${pct(exP.excluded, exP.total)}% of its shops).` })
  if (s.lateKnown) out.push({ kind: 'bottleneck', text: `${s.late} of ${s.lateKnown} shops with both dates were performed after the due date (${pct(s.late, s.lateKnown)}%). ${s.missingShopDate} records have no Shop Date and are excluded from this calculation, not counted as on-time.` })
  const weak = shoppers.filter(x => x.total >= 5).sort((a, b) => a.rate - b.rate)[0]
  if (weak && weak.rate < 100) out.push({ kind: 'opportunity', text: `Shopper ${weak.name} has the lowest completion rate among shoppers with ≥5 shops: ${weak.rate.toFixed(1)}% (${weak.finalized}/${weak.total}).` })
  const top3 = shoppers.slice(0, 3).reduce((a, b) => a + b.total, 0)
  out.push({ kind: 'opportunity', text: `The top 3 shoppers handle ${pct(top3, s.total)}% of all assignments – ${top3 / s.total > 0.25 ? 'workload is concentrated' : 'workload is well distributed'}.` })
  if (s.excluded) out.push({ kind: 'recommendation', text: `Review the ${s.excluded} excluded assignments (${pct(s.excluded, s.total)}%) for common causes to reduce rework.` })
  if (s.late) out.push({ kind: 'recommendation', text: `Send shopper reminders earlier for projects with the highest late-shop share to cut post-due-date visits.` })
  if (s.missingShopDate) out.push({ kind: 'recommendation', text: `Fill in the Shop Date for ${s.missingShopDate} records so timeliness can be measured on all assignments.` })
  return out
}
