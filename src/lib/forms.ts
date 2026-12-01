import raw from '../data/forms.json'
import type { Rec } from './types'

export interface FormSection { n: string; p: number | null; g: number | null; m: number | null }
export interface FormRec {
  id: string; shopId: string; v: number; title: string; file: string; pages: number
  pct: number | null; got: number | null; max: number | null
  sections: FormSection[]
  shopDate: string | null; dueDate: string | null; subDate: string | null; repDate: string | null
  shopper: string; groupAvg: number | null; narrative: string | null
  np?: number // rendered page images in /formpages/<id>/<n>.webp
}

const STATIC_FORMS = raw as FormRec[]
/** every form that is loaded: the bundled ones plus the ones imported at run time (live arrays, rebuilt by setImportedForms) */
export const FORMS: FormRec[] = [...STATIC_FORMS]

/** shopId -> its forms (one per shop: Form 2) */
export const formsByShop: Map<string, FormRec[]> = new Map()
function index() {
  formsByShop.clear()
  FORMS.forEach(f => (formsByShop.get(f.shopId) ?? formsByShop.set(f.shopId, []).get(f.shopId)!).push(f))
  formsByShop.forEach(v => v.sort((a, b) => a.v - b.v))
}
index()

/** an imported form replaces the bundled form of the same shop */
export function setImportedForms(recs: FormRec[]) {
  const shops = new Set(recs.map(r => r.shopId))
  FORMS.length = 0
  FORMS.push(...STATIC_FORMS.filter(f => !shops.has(f.shopId)), ...recs)
  index()
}

/** the form of record for a shop = its latest version */
export const latestForm = (shopId: string): FormRec | undefined => {
  const v = formsByShop.get(String(shopId))
  return v ? v[v.length - 1] : undefined
}
export const clientOfTitle = (t: string) => t.split(':')[0].trim()
export const scoreColor = (p: number | null) => (p == null ? 'var(--muted)' : p >= 90 ? '#1e8e4e' : p >= 70 ? '#8b5e3c' : '#a1422b')
export const fmtPct = (p: number | null | undefined) => (p == null ? '-' : `${+p.toFixed(1)}%`)

export type ListMode = 'assignments' | 'withForm' | 'files' | 'scored' | 'high' | 'low'
export interface ListRow { key: string; rec: Rec | null; f?: FormRec; open: string | null }
export interface FormListSpec { title: string; sub?: string; rows: ListRow[] }

/** Rows for the "open all these forms" list that the KPI cards show. */
export function formRows(recs: Rec[], mode: ListMode): ListRow[] {
  const real = recs.filter(r => !r.demo)
  const base = (r: Rec) => ({ rec: r, f: latestForm(r.shopId) })
  if (mode === 'assignments') return recs.map(r => { const f = r.demo ? undefined : latestForm(r.shopId); return { key: r.key, rec: r, f, open: f ? r.shopId : null } })
  if (mode === 'files') return real.flatMap(r => (formsByShop.get(r.shopId) ?? []).map(f => ({ key: `${r.key}|${f.id}`, rec: r, f, open: `${r.shopId}|${f.v}` })))
  let rows = real.map(base).filter(x => x.f).map(x => ({ key: x.rec.key, rec: x.rec, f: x.f, open: x.rec.shopId as string | null }))
  if (mode === 'scored') rows = rows.filter(x => x.f!.pct != null).sort((a, b) => (b.f!.pct as number) - (a.f!.pct as number))
  if (mode === 'high') rows = rows.filter(x => (x.f!.pct ?? -1) >= 90).sort((a, b) => (b.f!.pct as number) - (a.f!.pct as number))
  if (mode === 'low') rows = rows.filter(x => x.f!.pct != null && (x.f!.pct as number) < 70).sort((a, b) => (a.f!.pct as number) - (b.f!.pct as number))
  return rows
}
