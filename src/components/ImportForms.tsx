import { useRef, useState } from 'react'
import { useApp } from '../store'
import { Card, DataTable } from './ui'
import { assignmentFor, readFiles, type ReadResult } from '../lib/imported'
import { FIELDS, autoMap, convert, readFile } from '../lib/ingest'
import { fmtPct } from '../lib/forms'
import { fmtDate } from '../lib/dates'

type Entry = { isFile: boolean; isDirectory: boolean; file?: (cb: (f: File) => void) => void; createReader?: () => { readEntries: (cb: (e: Entry[]) => void) => void } }
async function walk(e: Entry, out: File[]) {
  if (e.isFile && e.file) out.push(await new Promise<File>(res => e.file!(res)))
  else if (e.isDirectory && e.createReader) {
    const r = e.createReader()
    for (;;) {
      const batch = await new Promise<Entry[]>(res => r.readEntries(res))
      if (!batch.length) break
      for (const c of batch) await walk(c, out)
    }
  }
}

/** Import documents of any kind: forms (saved review pages .html, PDFs), sheets (.csv, .xlsx) — single files or whole folders. */
export default function ImportForms() {
  const { all, docs, importDocs, removeDoc, addDataset, setPage } = useApp()
  const [res, setRes] = useState<ReadResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [over, setOver] = useState(false)
  const folder = useRef<HTMLInputElement>(null)

  async function take(files: File[]) {
    setDone(''); setBusy(true)
    try { setRes(await readFiles(files)) } finally { setBusy(false) }
  }
  async function onDrop(e: React.DragEvent) {
    e.preventDefault(); setOver(false)
    const items = [...e.dataTransfer.items].map(i => (i as unknown as { webkitGetAsEntry?: () => Entry | null }).webkitGetAsEntry?.()).filter(Boolean) as Entry[]
    const files: File[] = []
    if (items.length) for (const it of items) await walk(it, files)
    else files.push(...e.dataTransfer.files)
    take(files)
  }
  const known = new Set(all.filter(r => !r.demo).map(r => r.shopId))
  const withNew = res?.docs.filter(d => !known.has(d.shopId)) ?? []

  async function doImport() {
    if (!res) return
    setBusy(true)
    const notes: string[] = []
    try {
      if (res.docs.length) {
        await importDocs(res.docs)
        if (withNew.length) addDataset(`Uploaded forms ${new Date().toLocaleDateString()}`, `${withNew.length} forms`, withNew.map(assignmentFor), 0, 0)
        notes.push(`${res.docs.length} forms imported${withNew.length ? ` (${withNew.length} new shops were added as assignments)` : ''}`)
      }
      for (const f of res.sheets) {
        try {
          const p = await readFile(f)
          const map = autoMap(p.headers)
          if (FIELDS.some(x => x.required && !map[x.key])) { notes.push(`${f.name}: columns not recognised — use the sheet importer above`); continue }
          const c = convert(p.rows, map)
          addDataset(f.name.replace(/\.[^.]+$/, ''), f.name, c.records, 0, c.skipped)
          notes.push(`${f.name}: ${c.records.length} assignments imported`)
        } catch (e) { notes.push(`${f.name}: ${(e as Error).message}`) }
      }
      setDone(notes.join(' · ') || 'Nothing to import'); setRes(null)
    } finally { setBusy(false) }
  }

  return (
    <Card title="Import forms or a whole folder">
      <div className={`drop ${over ? 'over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <b>{busy ? 'Reading…' : 'Drop files or a folder here'}</b>
        <span>Saved review pages (.html), form PDFs, sheets (.csv, .xlsx) · the whole dashboard updates after the import</span>
        <div className="imp-drop">
          <label className="ghost-btn"><input type="file" multiple accept=".html,.htm,.pdf,.csv,.xlsx,.xls" hidden onChange={e => { take([...(e.target.files ?? [])]); e.target.value = '' }} /><span className="btn-like">Choose files</span></label>
          <label className="ghost-btn"><input ref={folder} type="file" hidden {...({ webkitdirectory: '', directory: '' } as object)} onChange={e => { take([...(e.target.files ?? [])]); e.target.value = '' }} /><span className="btn-like">Choose folder</span></label>
        </div>
      </div>
      {done && <div className="vrow"><span>✓ {done}</span><button className="primary sm" onClick={() => setPage('home')}>Open dashboard →</button></div>}
      {res && (
        <>
          <div className="vrow">
            <span>✓ {res.docs.length} forms</span>
            <span>{withNew.length} for shops not in the sheet (added as assignments)</span>
            <span>{res.sheets.length} sheets</span>
            <span className={res.errors.length ? 'down' : ''}>{res.errors.length} not readable</span>
          </div>
          {res.docs.length > 0 && (
            <DataTable search={false} pageSize={6} rows={res.docs} rowKey={d => d.id}
              cols={[
                { key: 'id', label: 'Form no.', get: d => d.id },
                { key: 'p', label: 'Project', get: d => d.rec.title },
                { key: 's', label: 'Shopper', get: d => d.rec.shopper },
                { key: 'd', label: 'Shop date', get: d => d.rec.shopDate, render: d => fmtDate(d.rec.shopDate) },
                { key: 'sc', label: 'Score', num: true, get: d => d.rec.pct, render: d => fmtPct(d.rec.pct) },
                { key: 'k', label: 'File', get: d => d.kind.toUpperCase() },
                { key: 'n', label: 'Shop', get: d => (known.has(d.shopId) ? 'in the sheet' : 'new shop') },
              ]} />
          )}
          {res.errors.length > 0 && <ul className="imp-err">{res.errors.slice(0, 8).map(e => <li key={e.name}>{e.name}: {e.msg}</li>)}</ul>}
          <div className="modal-f"><button className="ghost" onClick={() => setRes(null)}>Cancel</button><button className="primary" disabled={busy || (!res.docs.length && !res.sheets.length)} onClick={doImport}>Import {res.docs.length + res.sheets.length} files</button></div>
        </>
      )}
      {docs.length > 0 && (
        <>
          <h4 className="dv-sub">Imported forms ({docs.length})</h4>
          <DataTable search={false} pageSize={5} rows={docs} rowKey={d => d.id} cols={[{ key: 'i', label: 'Form no.', get: d => d.id }, { key: 'p', label: 'Project', get: d => d.rec.title }, { key: 'f', label: 'File', get: d => d.name }]}
            actions={d => <button className="ghost sm danger" onClick={() => confirm('Remove this imported form?') && removeDoc(d.id)}>Remove</button>} />
        </>
      )}
    </Card>
  )
}
