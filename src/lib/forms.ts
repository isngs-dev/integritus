import raw from '../data/forms.json'

export interface FormSection { n: string; p: number | null; g: number | null; m: number | null }
export interface FormRec {
  id: string; shopId: string; v: number; title: string; file: string; pages: number
  pct: number | null; got: number | null; max: number | null
  sections: FormSection[]
  shopDate: string | null; dueDate: string | null; subDate: string | null; repDate: string | null
  shopper: string; groupAvg: number | null; narrative: string | null
  np?: number // rendered page images in /formpages/<id>/<n>.webp
}

export const FORMS = raw as FormRec[]

/** shopId -> its form versions (v1, v2 …) in version order */
export const formsByShop: Map<string, FormRec[]> = (() => {
  const m = new Map<string, FormRec[]>()
  FORMS.forEach(f => (m.get(f.shopId) ?? m.set(f.shopId, []).get(f.shopId)!).push(f))
  m.forEach(v => v.sort((a, b) => a.v - b.v))
  return m
})()

/** the form of record for a shop = its latest version */
export const latestForm = (shopId: string): FormRec | undefined => {
  const v = formsByShop.get(String(shopId))
  return v ? v[v.length - 1] : undefined
}
export const clientOfTitle = (t: string) => t.split(':')[0].trim()
export const scoreColor = (p: number | null) => (p == null ? 'var(--muted)' : p >= 90 ? '#1e8e4e' : p >= 70 ? '#8b5e3c' : '#a1422b')
export const fmtPct = (p: number | null | undefined) => (p == null ? '-' : `${+p.toFixed(1)}%`)
