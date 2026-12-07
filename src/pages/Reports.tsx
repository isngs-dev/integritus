import { useMemo, useState } from 'react'
import * as XLSX from 'xlsx'
import Papa from 'papaparse'
import { useApp } from '../store'
import { Card } from '../components/ui'
import { groupBy, statusSummary } from '../lib/analytics'
import { fmtDate, monthLabel, monthOf } from '../lib/dates'
import { latestForm } from '../lib/forms'

function download(name: string, blob: Blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }

export default function Reports() {
  const { all } = useApp()
  const live = useMemo(() => all.filter(r => !r.demo), [all])
  // what to export: a project, and a month or a from – to date range
  const [project, setProject] = useState('')
  const [month, setMonth] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [field, setField] = useState<'dueDate' | 'shopDate'>('dueDate')
  const projects = useMemo(() => [...new Set(live.map(r => r.formName))].sort(), [live])
  const months = useMemo(() => [...new Set(live.filter(r => !project || r.formName === project).map(r => r[field]).filter((d): d is string => !!d).map(monthOf))].sort(), [live, project, field])
  const m = months.includes(month) ? month : ''
  const filtered = useMemo(() => live.filter(r => {
    if (project && r.formName !== project) return false
    const d = r[field]
    if (from || to) return !!d && (!from || d >= from) && (!to || d <= to)
    return !m || (d ?? '').startsWith(m)
  }), [live, project, m, from, to, field])
  const periodName = from || to ? `${from || 'start'}_to_${to || 'latest'}` : m || 'all-dates'
  const rows = filtered.map(r => { const f = latestForm(r.shopId); return { 'Shop ID': r.shopId, 'Due Date': r.dueDate ?? '', 'Shop Date': r.shopDate ?? '', 'Project / Form': r.formName, 'Shop Code': r.shopCode, 'Shop Name': r.shopName, State: r.state, Country: r.country, Shopper: r.shopper, Status: r.status, 'Form no.': f?.id ?? '', 'Form score %': f?.pct ?? '', Source: r.source } })
  const stamp = `${(project ? project.replace(/[^\w]+/g, '_') : 'all-projects')}-${periodName}`
  const summary = (key: (r: (typeof filtered)[number]) => string) => groupBy(filtered, key).sort((a, b) => b.total - a.total).map(g => ({ Name: g.name, Assignments: g.total, Finalized: g.finalized, Excluded: g.excluded, 'Completion %': +g.rate.toFixed(1), 'Shopped after due': g.late, 'Avg days vs due': g.avgLate == null ? '' : +g.avgLate.toFixed(2) }))
  const xlsx = (sheets: Record<string, object[]>, file: string) => { const wb = XLSX.utils.book_new(); Object.entries(sheets).forEach(([n, d]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d), n.slice(0, 31))); XLSX.writeFile(wb, file) }
  const s = statusSummary(filtered)
  const disabled = !filtered.length
  const periodText = from || to ? `${from ? fmtDate(from) : 'start'} – ${to ? fmtDate(to) : 'latest'}` : m ? monthLabel(m) : 'all dates'
  return (
    <div className="grid g2">
      <Card title="Choose what to export" className="span2">
        <div className="rx-form">
          <label>Project
            <select value={project} onChange={e => setProject(e.target.value)}>
              <option value="">All projects</option>
              {projects.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label>Date based on
            <select value={field} onChange={e => setField(e.target.value as 'dueDate' | 'shopDate')}>
              <option value="dueDate">Due date</option>
              <option value="shopDate">Shop date</option>
            </select>
          </label>
          <label>Month
            <select value={from || to ? '' : m} onChange={e => { setMonth(e.target.value); setFrom(''); setTo('') }}>
              <option value="">{from || to ? 'Using the date range' : 'All months'}</option>
              {months.map(x => <option key={x} value={x}>{monthLabel(x)}</option>)}
            </select>
          </label>
          <label>From date<input type="date" value={from} onChange={e => { setFrom(e.target.value); setMonth('') }} /></label>
          <label>To date<input type="date" value={to} onChange={e => { setTo(e.target.value); setMonth('') }} /></label>
          {(from || to) && <button className="ghost sm" onClick={() => { setFrom(''); setTo('') }}>Clear dates</button>}
        </div>
        <p className="rx-count"><b>{filtered.length.toLocaleString()}</b> records · {project || 'all projects'} · {periodText}</p>
      </Card>
      <Card title="Export data">
        <div className="btns">
          <button className="primary" disabled={disabled} onClick={() => xlsx({ Records: rows }, `shops-${stamp}.xlsx`)}>Excel (.xlsx)</button>
          <button className="primary" disabled={disabled} onClick={() => download(`shops-${stamp}.csv`, new Blob([Papa.unparse(rows)], { type: 'text/csv' }))}>CSV</button>
        </div>
      </Card>
      <Card title="Generated reports">
        <div className="btns">
          <button disabled={disabled} onClick={() => xlsx({ Projects: summary(r => r.formName) }, `project-report-${stamp}.xlsx`)}>Project-wise</button>
          <button disabled={disabled} onClick={() => xlsx({ Shoppers: summary(r => r.shopper) }, `shopper-report-${stamp}.xlsx`)}>Shopper-wise</button>
          <button disabled={disabled} onClick={() => xlsx({ Months: summary(r => (r[field] ?? 'No date').slice(0, 7)) }, `monthly-report-${stamp}.xlsx`)}>Monthly</button>
          <button disabled={disabled} onClick={() => xlsx({ States: summary(r => r.state || 'Unknown') }, `state-report-${stamp}.xlsx`)}>State-wise</button>
        </div>
      </Card>
      <Card title="Print / save as PDF">
        <div className="btns"><button className="primary" onClick={() => window.print()}>Print current page</button></div>
      </Card>
      <Card title="Report preview">
        <ul className="ins"><li>{s.total} assignments · {s.finalized} finalized · {s.excluded} excluded · {s.rate.toFixed(1)}% completion</li><li>{s.projects} projects · {s.shoppers} shoppers · {s.states} states</li></ul>
      </Card>
    </div>
  )
}
