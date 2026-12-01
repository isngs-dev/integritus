import type { FormRec } from './forms'
import { parseHeaderText, parseSassieHtml, scrubHtml, scrubText, type ParsedQ } from './htmlForm'
import { setImportedForms } from './forms'
import { applyImportedSurveys } from './usls'
import { setImportedSp, spFromParsed, type SpRec } from './speedway'
import type { RawRec } from './types'

/** A form document imported at run time: the parsed form plus the saved page (HTML or PDF) that is shown in the reader. */
export interface ImportedDoc {
  id: string
  shopId: string
  kind: 'html' | 'pdf'
  name: string
  at: string
  rec: FormRec
  qs: ParsedQ[]
  sp?: SpRec
  city: string | null
  st: string | null
  html?: string
  pdf?: Blob
}

/* ---------- storage (IndexedDB, so the forms stay after a reload) ---------- */
const DB = 'ig-forms'
const open = () => new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open(DB, 1)
  r.onupgradeneeded = () => r.result.createObjectStore('docs', { keyPath: 'id' })
  r.onsuccess = () => res(r.result)
  r.onerror = () => rej(r.error)
})
const tx = async <T,>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open()
  return new Promise<T>((res, rej) => { const r = fn(db.transaction('docs', mode).objectStore('docs')); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })
}
export const loadDocs = async (): Promise<ImportedDoc[]> => { try { return await tx('readonly', s => s.getAll() as IDBRequest<ImportedDoc[]>) } catch { return [] } }
export const saveDoc = (d: ImportedDoc) => tx('readwrite', s => s.put(d)).catch(() => undefined)
export const deleteDoc = (id: string) => tx('readwrite', s => s.delete(id)).catch(() => undefined)

/** make the whole dashboard follow the imported documents */
export function applyDocs(docs: ImportedDoc[]) {
  setImportedForms(docs.map(d => d.rec))
  applyImportedSurveys(docs.map(d => ({ rec: d.rec, qs: d.qs, city: d.city, st: d.st })))
  setImportedSp(docs.flatMap(d => (d.sp ? [d.sp] : [])))
}

/* ---------- reading files ---------- */
const recOf = (shopId: string, h: ReturnType<typeof parseHeaderText> & { title: string; narrative: string | null }, name: string, pages: number): FormRec => ({
  id: `${shopId}-2`, shopId, v: 2, title: h.title, file: name, pages,
  pct: h.pct, got: h.got, max: h.max, sections: h.sections,
  shopDate: h.shopDate, dueDate: h.dueDate, subDate: h.subDate, repDate: h.repDate,
  shopper: h.shopper, groupAvg: h.groupAvg, narrative: h.narrative, np: 0,
})

async function readHtml(file: File): Promise<ImportedDoc> {
  const text = await file.text()
  const p = parseSassieHtml(text, file.name)
  if (!p) throw new Error('not a Sassie "Admin Shop Review" page')
  const rec = recOf(p.shopId, { ...p, title: p.title }, file.name, 0)
  const doc: ImportedDoc = { id: rec.id, shopId: p.shopId, kind: 'html', name: file.name, at: new Date().toISOString(), rec, qs: p.qs, city: p.city, st: p.st, html: scrubHtml(text) }
  if (p.title.startsWith('Speedway')) doc.sp = spFromParsed(rec.id, p.qs, p.city, p.st)
  return doc
}

async function readPdf(file: File): Promise<ImportedDoc> {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
  const buf = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: buf.slice(0) }).promise
  const lines: string[] = []
  const pageCount = pdf.numPages
  for (let n = 1; n <= Math.min(pageCount, 4); n++) {
    const tc = await (await pdf.getPage(n)).getTextContent()
    const rows = new Map<number, { x: number; s: string }[]>()
    for (const it of tc.items as { str: string; transform: number[] }[]) {
      if (!it.str.trim()) continue
      const y = Math.round(it.transform[5] / 3)
      ;(rows.get(y) ?? rows.set(y, []).get(y)!).push({ x: it.transform[4], s: it.str })
    }
    ;[...rows].sort((a, b) => b[0] - a[0]).forEach(([, r]) => lines.push(r.sort((a, b) => a.x - b.x).map(c => c.s).join(' ')))
  }
  const ht = lines.join('\n')
  const h = parseHeaderText(ht)
  const oi = lines.findIndex(l => /\d+%:\s*Overall Score/.test(l))
  const title = oi > 0 ? lines.slice(Math.max(0, oi - 3), oi).reverse().find(l => /^[A-Za-z0-9][^:]{1,40}: .{3,}$/.test(l.trim()) && !/FONT SIZE/i.test(l))?.trim() ?? '' : ''
  const shopId = h.shopId ?? file.name.match(/^(\d{3,})/)?.[1]
  if (!shopId || !title || h.pct == null) throw new Error('could not read the shop number, project name and score from this PDF')
  const rec = recOf(shopId, { ...h, title, narrative: null }, file.name, pageCount)
  return { id: rec.id, shopId, kind: 'pdf', name: file.name, at: new Date().toISOString(), rec, qs: [], city: h.city, st: h.st, pdf: new Blob([buf], { type: 'application/pdf' }) }
}

export interface ReadResult { docs: ImportedDoc[]; sheets: File[]; errors: { name: string; msg: string }[] }

/** Sort a mixed selection (files or a whole folder) into forms to import and sheets to hand to the dataset importer. */
export async function readFiles(files: File[]): Promise<ReadResult> {
  const out: ReadResult = { docs: [], sheets: [], errors: [] }
  const seen = new Map<string, number>()
  for (const f of files) {
    const ext = f.name.split('.').pop()?.toLowerCase() ?? ''
    try {
      if (ext === 'html' || ext === 'htm') out.docs.push(await readHtml(f))
      else if (ext === 'pdf') out.docs.push(await readPdf(f))
      else if (['csv', 'xlsx', 'xls'].includes(ext)) out.sheets.push(f)
      // anything else (images, folders' helper files) is ignored
    } catch (e) { out.errors.push({ name: f.name, msg: (e as Error).message }) }
  }
  // one form per shop: the last file wins
  out.docs.forEach((d, i) => seen.set(d.shopId, i))
  out.docs = out.docs.filter((d, i) => seen.get(d.shopId) === i)
  return out
}

/** an assignment row for a form whose shop is not in the sheet yet, so the dashboard counts it */
export const assignmentFor = (d: ImportedDoc): RawRec => ({
  shopId: d.shopId, dueDate: d.rec.dueDate, shopDate: d.rec.shopDate, formName: d.rec.title, shopCode: '', shopName: d.city ? `${d.city}` : '',
  state: d.st ?? '', country: 'US', shopper: d.rec.shopper || 'Unknown', status: 'Finalized',
})
export { scrubText }
