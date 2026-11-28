import { useState } from 'react'
import { useApp } from '../store'
import { Card, DataTable, statusColor, type Col } from '../components/ui'
import { fmtDate } from '../lib/dates'
import { lateDays } from '../lib/analytics'
import { FormCell } from '../components/FormViewer'
import { latestForm } from '../lib/forms'
import type { RawRec, Rec } from '../lib/types'

export const recCols: Col<Rec>[] = [
  { key: 'shopId', label: 'Shop ID (A)', get: r => r.shopId },
  { key: 'dueDate', label: 'Due Date (B)', get: r => r.dueDate, render: r => fmtDate(r.dueDate) },
  { key: 'shopDate', label: 'Shop Date (C)', get: r => r.shopDate, render: r => (r.shopDate ? fmtDate(r.shopDate) : <span className="na" title="Shop date missing in source">-</span>) },
  { key: 'form', label: 'Project / Form (E)', get: r => r.formName },
  { key: 'shop', label: 'Shop (E)', get: r => `${r.shopCode} ${r.shopName}`.trim() },
  { key: 'state', label: 'State', get: r => r.state },
  { key: 'shopper', label: 'Shopper (F)', get: r => r.shopper },
  { key: 'status', label: 'Status (G)', get: r => r.status, render: r => <span className="badge" style={{ background: statusColor(r.status) + '22', color: statusColor(r.status) }}>{r.status}</span> },
  { key: 'late', label: 'Days vs due', get: r => lateDays(r), num: true, render: r => { const d = lateDays(r); return d == null ? <span className="na">-</span> : <span className={d > 0 ? 'down' : ''}>{d > 0 ? '+' : ''}{d}</span> } },
  { key: 'form', label: 'Form (score)', get: r => (r.demo ? null : latestForm(r.shopId)?.pct ?? null), num: true, render: r => (r.demo ? <span className="na">-</span> : <FormCell shopId={r.shopId} />) },
  { key: 'src', label: 'Source', get: r => r.source, render: r => <span className={r.demo ? 'demo-badge' : 'src'}>{r.demo ? 'DEMO' : r.source.startsWith('Integritus') ? 'Original' : r.source}</span> },
]

export default function Records() {
  const { filtered, updateRecord, deleteRecord, addRecord } = useApp()
  const [edit, setEdit] = useState<Rec | null>(null)
  const [adding, setAdding] = useState(false)
  return (
    <>
      <Card title="Shop records" sub="Columns A, B, C, E, F, G from the inventory report — filtered by the panel above" right={<button className="primary" onClick={() => setAdding(true)}>+ Add record</button>}>
        <DataTable rows={filtered} cols={recCols} rowKey={r => r.key} pageSize={20}
          actions={r => r.demo ? null : <><button className="ghost sm" onClick={() => setEdit(r)}>Edit</button><button className="ghost sm danger" onClick={() => confirm(`Delete shop ${r.shopId}?`) && deleteRecord(r.key)}>Delete</button></>} />
      </Card>
      {(edit || adding) && <RecordForm initial={edit} onClose={() => { setEdit(null); setAdding(false) }} onSave={v => { if (edit) updateRecord(edit.key, v); else addRecord(v as RawRec); setEdit(null); setAdding(false) }} />}
    </>
  )
}

function RecordForm({ initial, onSave, onClose }: { initial: Rec | null; onSave: (r: RawRec) => void; onClose: () => void }) {
  const [v, setV] = useState<RawRec>(initial ?? { shopId: '', dueDate: null, shopDate: null, formName: '', shopCode: '', shopName: '', state: '', country: 'US', shopper: '', status: 'Finalized' })
  const set = (k: keyof RawRec, val: string) => setV(p => ({ ...p, [k]: val || (k === 'dueDate' || k === 'shopDate' ? null : '') }))
  const ok = v.shopId.trim() && v.formName.trim() && v.shopper.trim()
  const F = ({ k, label, type = 'text' }: { k: keyof RawRec; label: string; type?: string }) => <label>{label}<input type={type} value={(v[k] as string) ?? ''} onChange={e => set(k, e.target.value)} /></label>
  return (
    <div className="modal" onClick={onClose}><div className="modal-b" onClick={e => e.stopPropagation()}>
      <h3>{initial ? 'Edit record' : 'Add record'}</h3>
      <div className="form">
        <F k="shopId" label="Shop ID (A)" /><F k="dueDate" label="Due Date (B)" type="date" /><F k="shopDate" label="Shop Date (C) — leave empty if unknown" type="date" />
        <F k="formName" label="Project / Form name (E)" /><F k="shopCode" label="Shop code (E)" /><F k="shopName" label="Shop name (E)" />
        <F k="state" label="State" /><F k="shopper" label="Shopper (F)" /><F k="status" label="Status (G)" />
      </div>
      <div className="modal-f"><button className="ghost" onClick={onClose}>Cancel</button><button className="primary" disabled={!ok} onClick={() => onSave(v)}>Save</button></div>
    </div></div>
  )
}
