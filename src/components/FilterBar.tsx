import { useMemo } from 'react'
import { useApp } from '../store'
import { countBy } from '../lib/analytics'
import { monthLabel, monthOf } from '../lib/dates'
import { MultiSelect } from './ui'
import { emptyFilters } from '../lib/types'

export default function FilterBar() {
  const { scoped, filtered, filters: f, setFilters, resetFilters } = useApp()
  const opts = useMemo(() => {
    const u = (fn: (r: (typeof scoped)[number]) => string) => [...countBy(scoped, fn)].sort((a, b) => b[1] - a[1])
    const months = [...new Set(scoped.map(r => r[f.dateField]).filter((d): d is string => !!d).map(monthOf))].sort()
    return { projects: u(r => r.formName), shoppers: u(r => r.shopper), statuses: u(r => r.status), states: u(r => r.state || 'Unknown'), months }
  }, [scoped, f.dateField])
  const cnt = (a: [string, number][]) => new Map(a)
  const chips: { label: string; clear: () => void }[] = []
  if (f.from || f.to) chips.push({ label: `${f.dateField === 'dueDate' ? 'Due' : 'Shop'} date: ${f.from || '…'} → ${f.to || '…'}`, clear: () => setFilters({ from: '', to: '' }) })
  f.months.forEach(m => chips.push({ label: `Month: ${monthLabel(m)}`, clear: () => setFilters({ months: f.months.filter(x => x !== m) }) }))
  f.projects.forEach(p => chips.push({ label: `Project: ${p}`, clear: () => setFilters({ projects: f.projects.filter(x => x !== p) }) }))
  f.shoppers.forEach(p => chips.push({ label: `Shopper: ${p}`, clear: () => setFilters({ shoppers: f.shoppers.filter(x => x !== p) }) }))
  f.statuses.forEach(p => chips.push({ label: `Status: ${p}`, clear: () => setFilters({ statuses: f.statuses.filter(x => x !== p) }) }))
  f.states.forEach(p => chips.push({ label: `State: ${p}`, clear: () => setFilters({ states: f.states.filter(x => x !== p) }) }))
  if (f.shopQuery) chips.push({ label: `Shop: “${f.shopQuery}”`, clear: () => setFilters({ shopQuery: '' }) })

  return (
    <div className="filters">
      <div className="frow">
        <div className="seg" title="Dataset scope">
          {(['original', 'demo', 'all'] as const).map(s => (
            <button key={s} className={f.scope === s ? 'on' : ''} onClick={() => setFilters({ scope: s })}>{s === 'original' ? 'Original data' : s === 'demo' ? 'Demo data' : 'All datasets'}</button>
          ))}
        </div>
        <select value={f.dateField} onChange={e => setFilters({ dateField: e.target.value as 'dueDate' | 'shopDate' })} title="Which date the range / month filter applies to">
          <option value="dueDate">Due Date (col B)</option>
          <option value="shopDate">Shop Date (col C)</option>
        </select>
        <input type="date" value={f.from} onChange={e => setFilters({ from: e.target.value })} aria-label="From" />
        <span className="muted">→</span>
        <input type="date" value={f.to} onChange={e => setFilters({ to: e.target.value })} aria-label="To" />
        <MultiSelect label="Month" options={opts.months} value={f.months} onChange={months => setFilters({ months })} />
        <MultiSelect label="Project" options={opts.projects.map(x => x[0])} counts={cnt(opts.projects)} value={f.projects} onChange={projects => setFilters({ projects })} />
        <MultiSelect label="Status" options={opts.statuses.map(x => x[0])} counts={cnt(opts.statuses)} value={f.statuses} onChange={statuses => setFilters({ statuses })} />
        <MultiSelect label="State" options={opts.states.map(x => x[0])} counts={cnt(opts.states)} value={f.states} onChange={states => setFilters({ states })} />
        <input className="shopq" placeholder="Shop ID / shop name…" value={f.shopQuery} onChange={e => setFilters({ shopQuery: e.target.value })} />
        <button className="ghost" onClick={resetFilters} disabled={JSON.stringify({ ...f, scope: '' }) === JSON.stringify({ ...emptyFilters, scope: '' })}>Reset all</button>
      </div>
      <div className="frow chips">
        <span className="count"><b>{filtered.length.toLocaleString()}</b> of {scoped.length.toLocaleString()} records</span>
        {chips.map((c, i) => <button key={i} className="chip" onClick={c.clear}>{c.label} ✕</button>)}
        {f.scope !== 'original' && <span className="demo-badge">Includes DEMO data</span>}
      </div>
    </div>
  )
}
