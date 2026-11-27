export interface Rec {
  key: string // unique across datasets
  shopId: string // col A
  dueDate: string | null // col B (ISO yyyy-mm-dd)
  shopDate: string | null // col C (ISO)
  formName: string // col E line 1 (project / form)
  shopCode: string // col E line 2
  shopName: string // col E line 2
  state: string
  country: string
  shopper: string // col F
  status: string // col G
  source: string // dataset name
  demo: boolean
}
export type DateField = 'dueDate' | 'shopDate'
export interface Filters {
  dateField: DateField
  from: string
  to: string
  months: string[]
  projects: string[]
  shoppers: string[]
  statuses: string[]
  states: string[]
  shopQuery: string
  scope: 'original' | 'demo' | 'all'
}
export const emptyFilters: Filters = {
  dateField: 'dueDate', from: '', to: '', months: [], projects: [], shoppers: [], statuses: [], states: [], shopQuery: '', scope: 'original',
}
export type RawRec = Omit<Rec, 'key' | 'source' | 'demo'>
export interface StoredDataset { id: string; name: string; importedAt: string; fileName: string; records: RawRec[] }
export interface ImportLog { id: string; at: string; fileName: string; dataset: string; rows: number; duplicates: number; skipped: number }
