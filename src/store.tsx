import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import original from './data/integritus.json'
import { applyFilters } from './lib/analytics'
import type { FormListSpec } from './lib/forms'
import { applyDocs, deleteDoc, loadDocs, saveDoc, type ImportedDoc } from './lib/imported'
import { emptyFilters, type Filters, type ImportLog, type RawRec, type Rec, type StoredDataset } from './lib/types'

export const ORIGINAL_NAME = 'Integritus Inventory Jul–Sep 2026'
function load<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d } catch { return d } }
function save(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage full/blocked */ } }

interface Ctx {
  all: Rec[]; filtered: Rec[]; scoped: Rec[]; projectFiltered: Rec[]
  filters: Filters; setFilters: (f: Partial<Filters>) => void; resetFilters: () => void
  page: string; setPage: (p: string) => void
  dark: boolean; setDark: (b: boolean) => void
  present: boolean; setPresent: (b: boolean) => void
  openForm: string | null; setOpenForm: (shopId: string | null) => void
  formList: FormListSpec | null; setFormList: (s: FormListSpec | null) => void
  datasets: StoredDataset[]; logs: ImportLog[]
  addDataset: (name: string, fileName: string, recs: RawRec[], dupes: number, skipped: number) => void
  removeDataset: (id: string) => void
  updateRecord: (key: string, patch: Partial<Rec>) => void
  deleteRecord: (key: string) => void
  addRecord: (r: RawRec) => void
  loading: boolean
  docs: ImportedDoc[]; formsRev: number
  importDocs: (docs: ImportedDoc[]) => Promise<void>
  removeDoc: (id: string) => Promise<void>
}
const C = createContext<Ctx>(null!)
export const useApp = () => useContext(C)

export function Provider({ children }: { children: ReactNode }) {
  const [filters, setF] = useState<Filters>(() => ({ ...emptyFilters, ...load<Partial<Filters>>('ig.filters', {}), projects: [], months: [], scope: 'original' }))
  const [page, setPageS] = useState('home')
  const [dark, setDark] = useState(() => load('ig.dark', false))
  const [present, setPresent] = useState(false)
  const [openForm, setOpenForm] = useState<string | null>(null)
  const [formList, setFormList] = useState<FormListSpec | null>(null)
  const [datasets, setDatasets] = useState<StoredDataset[]>(() => load('ig.datasets', []))
  const [logs, setLogs] = useState<ImportLog[]>(() => load('ig.logs', []))
  const [edits, setEdits] = useState<Record<string, Partial<Rec>>>(() => load('ig.edits', {}))
  const [deleted, setDeleted] = useState<string[]>(() => load('ig.deleted', []))
  const [manual, setManual] = useState<RawRec[]>(() => load('ig.manual', []))
  const [loading, setLoading] = useState(true)
  const [docs, setDocs] = useState<ImportedDoc[]>([])
  const [formsRev, setFormsRev] = useState(0)

  useEffect(() => { const t = setTimeout(() => setLoading(false), 250); return () => clearTimeout(t) }, [])
  // forms imported earlier come back from the browser's storage and the whole dashboard follows them
  useEffect(() => { loadDocs().then(ds => { if (ds.length) { applyDocs(ds); setDocs(ds); setFormsRev(r => r + 1) } }) }, [])
  useEffect(() => save('ig.filters', filters), [filters])
  useEffect(() => save('ig.page', page), [page])
  useEffect(() => { save('ig.dark', dark); document.documentElement.dataset.theme = dark ? 'dark' : 'light' }, [dark])
  useEffect(() => save('ig.datasets', datasets), [datasets])
  useEffect(() => save('ig.logs', logs), [logs])
  useEffect(() => save('ig.edits', edits), [edits])
  useEffect(() => save('ig.deleted', deleted), [deleted])
  useEffect(() => save('ig.manual', manual), [manual])

  const all = useMemo<Rec[]>(() => {
    const mk = (src: string, rs: RawRec[], prefix: string): Rec[] => rs.map((r, i) => ({ ...r, key: `${prefix}-${i}`, source: src, demo: false }))
    const base = [
      ...mk(ORIGINAL_NAME, original as RawRec[], 'orig'),
      ...datasets.flatMap(d => mk(d.name, d.records, d.id)),
      ...mk('Manual entry', manual, 'man'),
    ]
    return base.filter(r => !deleted.includes(r.key)).map(r => (edits[r.key] ? { ...r, ...edits[r.key] } : r))
  }, [datasets, manual, edits, deleted])

  const scoped = useMemo(() => all.filter(r => (filters.scope === 'all' ? true : filters.scope === 'demo' ? r.demo : !r.demo)), [all, filters.scope])
  const filtered = useMemo(() => applyFilters(all, filters), [all, filters])
  // Dragon View answers to the Project filter only; every other filter is switched off there
  const projectFiltered = useMemo(() => applyFilters(all, { ...emptyFilters, scope: filters.scope, projects: filters.projects, months: filters.months, from: filters.from, to: filters.to, dateField: filters.dateField }), [all, filters.scope, filters.projects, filters.months, filters.from, filters.to, filters.dateField])

  const value: Ctx = {
    all, filtered, scoped, projectFiltered, filters,
    setFilters: p => setF(f => ({ ...f, ...p })),
    resetFilters: () => setF(f => ({ ...emptyFilters, scope: f.scope })),
    page, setPage: setPageS, dark, setDark, present, setPresent, openForm, setOpenForm, formList, setFormList, datasets, logs, loading,
    addDataset: (name, fileName, recs, dupes, skipped) => {
      const id = 'up' + Date.now()
      setDatasets(d => [...d, { id, name, fileName, importedAt: new Date().toISOString(), records: recs }])
      setLogs(l => [{ id, at: new Date().toISOString(), fileName, dataset: name, rows: recs.length, duplicates: dupes, skipped }, ...l])
    },
    removeDataset: id => setDatasets(d => d.filter(x => x.id !== id)),
    updateRecord: (key, patch) => setEdits(e => ({ ...e, [key]: { ...e[key], ...patch } })),
    deleteRecord: key => setDeleted(d => [...d, key]),
    addRecord: r => setManual(m => [...m, r]),
    docs, formsRev,
    importDocs: async ds => {
      await Promise.all(ds.map(saveDoc))
      setDocs(cur => { const shops = new Set(ds.map(d => d.shopId)); const next = [...cur.filter(d => !shops.has(d.shopId)), ...ds]; applyDocs(next); return next })
      setFormsRev(r => r + 1)
    },
    removeDoc: async id => {
      await deleteDoc(id)
      const shop = docs.find(d => d.id === id)?.shopId
      // the assignment that was added together with the form goes too
      if (shop) setDatasets(ds => ds.map(d => (d.name.startsWith('Uploaded forms') ? { ...d, records: d.records.filter(r => r.shopId !== shop) } : d)).filter(d => d.records.length || !d.name.startsWith('Uploaded forms')))
      setDocs(cur => { const next = cur.filter(d => d.id !== id); applyDocs(next); return next })
      setFormsRev(r => r + 1)
    },
  }
  return <C.Provider value={value}>{children}</C.Provider>
}
