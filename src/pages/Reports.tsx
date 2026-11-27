import * as XLSX from 'xlsx'
import Papa from 'papaparse'
import { useApp } from '../store'
import { Card } from '../components/ui'
import { groupBy, statusSummary } from '../lib/analytics'

function download(name: string, blob: Blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }

export default function Reports() {
  const { filtered, filters } = useApp()
  const rows = filtered.map(r => ({ 'Shop ID': r.shopId, 'Due Date': r.dueDate ?? '', 'Shop Date': r.shopDate ?? '', 'Project / Form': r.formName, 'Shop Code': r.shopCode, 'Shop Name': r.shopName, State: r.state, Country: r.country, Shopper: r.shopper, Status: r.status, Source: r.demo ? 'DEMO' : r.source }))
  const stamp = new Date().toISOString().slice(0, 10)
  const summary = (key: (r: (typeof filtered)[number]) => string) => groupBy(filtered, key).sort((a, b) => b.total - a.total).map(g => ({ Name: g.name, Assignments: g.total, Finalized: g.finalized, Excluded: g.excluded, 'Completion %': +g.rate.toFixed(1), 'Shopped after due': g.late, 'Avg days vs due': g.avgLate == null ? '' : +g.avgLate.toFixed(2) }))
  const xlsx = (sheets: Record<string, object[]>, file: string) => { const wb = XLSX.utils.book_new(); Object.entries(sheets).forEach(([n, d]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(d), n.slice(0, 31))); XLSX.writeFile(wb, file) }
  const s = statusSummary(filtered)
  const disabled = !filtered.length
  return (
    <div className="grid g2">
      <Card title="Export filtered data" sub={`${filtered.length.toLocaleString()} records currently match your filters`}>
        <div className="btns">
          <button className="primary" disabled={disabled} onClick={() => xlsx({ Records: rows }, `shops-${stamp}.xlsx`)}>Excel (.xlsx)</button>
          <button className="primary" disabled={disabled} onClick={() => download(`shops-${stamp}.csv`, new Blob([Papa.unparse(rows)], { type: 'text/csv' }))}>CSV</button>
        </div>
      </Card>
      <Card title="Generated reports" sub="Excel workbooks built from the filtered data">
        <div className="btns">
          <button disabled={disabled} onClick={() => xlsx({ Projects: summary(r => r.formName) }, `project-report-${stamp}.xlsx`)}>Project-wise</button>
          <button disabled={disabled} onClick={() => xlsx({ Shoppers: summary(r => r.shopper) }, `shopper-report-${stamp}.xlsx`)}>Shopper-wise</button>
          <button disabled={disabled} onClick={() => xlsx({ Months: summary(r => (r[filters.dateField] ?? 'No date').slice(0, 7)) }, `monthly-report-${stamp}.xlsx`)}>Monthly</button>
        </div>
      </Card>
      <Card title="Print / save as PDF" sub="Opens the browser print dialog – choose “Save as PDF”. Sidebar and controls are hidden in print.">
        <div className="btns"><button className="primary" onClick={() => window.print()}>Print current page</button></div>
      </Card>
      <Card title="Report preview" sub="Summary of the current selection">
        <ul className="ins"><li>{s.total} assignments · {s.finalized} finalized · {s.excluded} excluded · {s.rate.toFixed(1)}% completion</li><li>{s.projects} projects · {s.shoppers} shoppers · {s.states} states</li>{filters.scope !== 'original' && <li className="down">Includes DEMO data</li>}</ul>
        <p className="hint">Each chart also has its own PNG export button.</p>
      </Card>
    </div>
  )
}
