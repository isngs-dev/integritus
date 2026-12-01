import { useState } from 'react'
import { useApp } from '../store'
import { Card, DataTable } from '../components/ui'
import { FIELDS, autoMap, convert, readFile, type Field, type Parsed } from '../lib/ingest'
import { fmtDate } from '../lib/dates'
import ImportForms from '../components/ImportForms'

export default function Data() {
  const { all, datasets, logs, addDataset, removeDataset } = useApp()
  const [parsed, setParsed] = useState<Parsed | null>(null)
  const [fileName, setFileName] = useState('')
  const [map, setMap] = useState<Partial<Record<Field, string>>>({})
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function onFile(f: File | undefined) {
    if (!f) return
    setErr(''); setBusy(true)
    try {
      if (f.name.toLowerCase().endsWith('.pdf')) throw new Error('PDF upload is not supported yet. Export the sheet as .csv or .xlsx and upload that.')
      const p = await readFile(f)
      if (!p.rows.length) throw new Error('The file has no data rows.')
      setParsed(p); setFileName(f.name); setMap(autoMap(p.headers)); setName(f.name.replace(/\.[^.]+$/, ''))
    } catch (e) { setErr((e as Error).message); setParsed(null) } finally { setBusy(false) }
  }
  const missing = FIELDS.filter(f => f.required && !map[f.key])
  const result = parsed && !missing.length ? convert(parsed.rows, map) : null
  const existing = new Set(all.filter(r => !r.demo).map(r => r.shopId))
  const seen = new Set<string>()
  let dupes = 0
  result?.records.forEach(r => { if (existing.has(r.shopId) || seen.has(r.shopId)) dupes++; seen.add(r.shopId) })
  const badDates = result ? result.records.filter(r => !r.dueDate).length : 0

  return (
    <>
      <ImportForms />
      <Card title="Import a dataset" sub="CSV or Excel (.xlsx). Columns are auto-mapped — adjust below if needed.">
        <label className="drop"><input type="file" accept=".csv,.xlsx,.xls,.pdf" onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} /><b>{busy ? 'Reading file…' : 'Click to choose a file'}</b><span>.csv · .xlsx</span></label>
        {err && <div className="alert">{err}</div>}
        {parsed && (
          <>
            <div className="mapgrid">
              {FIELDS.map(f => (
                <label key={f.key}>{f.label}{f.required && ' *'}
                  <select value={map[f.key] ?? ''} onChange={e => setMap(m => ({ ...m, [f.key]: e.target.value || undefined }))}><option value="">— not mapped —</option>{parsed.headers.map(h => <option key={h}>{h}</option>)}</select>
                </label>
              ))}
            </div>
            {missing.length > 0 && <div className="alert">Map required columns: {missing.map(m => m.label).join(', ')}</div>}
            {result && (
              <>
                <div className="vrow"><span>✓ {result.records.length} valid rows</span><span className={dupes ? 'down' : ''}>{dupes} duplicate Shop IDs</span><span>{result.skipped} skipped (no Shop ID)</span><span className={badDates ? 'down' : ''}>{badDates} rows with unreadable Due Date</span></div>
                <DataTable search={false} pageSize={5} rows={result.records.slice(0, 50)} rowKey={r => r.shopId + r.shopper}
                  cols={[{ key: 'a', label: 'Shop ID', get: r => r.shopId }, { key: 'b', label: 'Due', get: r => r.dueDate, render: r => fmtDate(r.dueDate) }, { key: 'c', label: 'Shop date', get: r => r.shopDate, render: r => fmtDate(r.shopDate) }, { key: 'e', label: 'Project', get: r => r.formName }, { key: 'f', label: 'Shopper', get: r => r.shopper }, { key: 'g', label: 'Status', get: r => r.status }]} />
                <div className="modal-f"><input placeholder="Dataset name" value={name} onChange={e => setName(e.target.value)} />
                  <button className="primary" disabled={!name.trim()} onClick={() => { addDataset(name.trim(), fileName, result.records, dupes, result.skipped); setParsed(null) }}>Import {result.records.length} records</button></div>
              </>
            )}
          </>
        )}
      </Card>
      <div className="grid g2">
        <Card title="Datasets"><DataTable search={false} rows={[{ id: 'orig', name: 'Integritus Inventory Jul–Sep 2026', n: all.filter(r => r.source.startsWith('Integritus')).length, kind: 'Original (bundled)' }, { id: 'demo', name: '6 synthetic datasets (A–F)', n: all.filter(r => r.demo).length, kind: 'DEMO' }, ...datasets.map(d => ({ id: d.id, name: d.name, n: d.records.length, kind: 'Uploaded' }))]} rowKey={r => r.id}
          cols={[{ key: 'n', label: 'Dataset', get: r => r.name }, { key: 'k', label: 'Type', get: r => r.kind }, { key: 'c', label: 'Records', get: r => r.n, num: true }]}
          actions={r => r.kind === 'Uploaded' ? <button className="ghost sm danger" onClick={() => confirm('Remove this dataset?') && removeDataset(r.id)}>Remove</button> : null} /></Card>
        <Card title="Import history"><DataTable search={false} rows={logs} rowKey={l => l.id} empty="No imports yet." cols={[{ key: 'at', label: 'When', get: l => l.at, render: l => new Date(l.at).toLocaleString() }, { key: 'f', label: 'File', get: l => l.fileName }, { key: 'r', label: 'Rows', get: l => l.rows, num: true }, { key: 'd', label: 'Dupes', get: l => l.duplicates, num: true }]} /></Card>
      </div>
    </>
  )
}
