import { useMemo } from 'react'
import { useApp } from '../store'
import { countBy } from '../lib/analytics'
import { inWindow, monthLabel, monthOf } from '../lib/dates'
import { MultiSelect } from './ui'
import { emptyFilters } from '../lib/types'

export default function FilterBar() {
  const { scoped, filtered, projectFiltered, filters: f, setFilters, resetFilters, page } = useApp()
  const only = page === 'dragon' // on Dragon View the Project (one), Month (one) and date range filters work; the rest are greyed out. A date range replaces the month.
  const opts = useMemo(() => {
    const u = (fn: (r: (typeof scoped)[number]) => string) => [...countBy(scoped, fn)].sort((a, b) => b[1] - a[1])
    // on Dragon View the months offered are the ones the chosen project has data for
    const months = [...new Set(scoped.filter(r => !only || !f.projects.length || f.projects.includes(r.formName)).map(r => r[f.dateField]).filter((d): d is string => inWindow(d)).map(monthOf))].sort()
    return { projects: u(r => r.formName), shoppers: u(r => r.shopper), statuses: u(r => r.status), states: u(r => r.state || 'Unknown'), months }
  }, [scoped, f.dateField, only, f.projects])
  const cnt = (a: [string, number][]) => new Map(a)
  const chips: { label: string; clear: () => void }[] = []
  if (f.from || f.to) chips.push({ label: `${f.dateField === 'dueDate' ? 'Due' : 'Shop'} date: ${f.from || '…'} → ${f.to || '…'}`, clear: () => setFilters({ from: '', to: '' }) })
  f.months.forEach(m => chips.push({ label: `Month: ${monthLabel(m)}`, clear: () => setFilters({ months: f.months.filter(x => x !== m) }) }))
  f.shoppers.forEach(p => chips.push({ label: `Shopper: ${p}`, clear: () => setFilters({ shoppers: f.shoppers.filter(x => x !== p) }) }))
  f.statuses.forEach(p => chips.push({ label: `Status: ${p}`, clear: () => setFilters({ statuses: f.statuses.filter(x => x !== p) }) }))
  f.states.forEach(p => chips.push({ label: `State: ${p}`, clear: () => setFilters({ states: f.states.filter(x => x !== p) }) }))
  if (f.shopQuery) chips.push({ label: `Shop: “${f.shopQuery}”`, clear: () => setFilters({ shopQuery: '' }) })

  return (
    <div className="filters">
      <div className="frow">
        <input type="date" min="2026-07-01" max="2026-09-30" value={f.from} onChange={e => setFilters(only ? { from: e.target.value, months: [] } : { from: e.target.value })} aria-label="From" />
        <span className="muted">→</span>
        <input type="date" min="2026-07-01" max="2026-09-30" value={f.to} onChange={e => setFilters(only ? { to: e.target.value, months: [] } : { to: e.target.value })} aria-label="To" />
        <MultiSelect label="Month" options={opts.months} value={f.months} onChange={months => setFilters(only ? { months: months.length > f.months.length ? months.filter(m => !f.months.includes(m)) : months, from: '', to: '' } : { months })} />
        <MultiSelect label="Project" options={opts.projects.map(x => x[0])} counts={cnt(opts.projects)} value={f.projects}
          onChange={projects => setFilters({ projects: only ? (projects.length > f.projects.length ? projects.filter(p => !f.projects.includes(p)) : projects) : projects })} />
        <span className={only ? 'off' : ''} aria-disabled={only}><MultiSelect label="Status" options={opts.statuses.map(x => x[0])} counts={cnt(opts.statuses)} value={f.statuses} onChange={statuses => setFilters({ statuses })} /></span>
        <span className={only ? 'off' : ''} aria-disabled={only}><MultiSelect label="State" options={opts.states.map(x => x[0])} counts={cnt(opts.states)} value={f.states} onChange={states => setFilters({ states })} /></span>
        <input className="shopq" placeholder="Shop ID / shop name…" value={f.shopQuery} disabled={only} onChange={e => setFilters({ shopQuery: e.target.value })} />
        <button className="ghost" onClick={resetFilters} disabled={only || JSON.stringify({ ...f, scope: '' }) === JSON.stringify({ ...emptyFilters, scope: '' })}>Reset all</button>
      </div>
      <div className="frow chips">
        <span className="count"><b>{(only ? projectFiltered : filtered).length.toLocaleString()}</b> of {scoped.length.toLocaleString()} records</span>
        {!only && chips.map((c, i) => <button key={i} className="chip" onClick={c.clear}>{c.label} ✕</button>)}
      </div>
    </div>
  )
}
