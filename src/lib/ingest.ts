import Papa from 'papaparse'
import * as XLSX from 'xlsx'
import { parseDate } from './dates'
import type { RawRec } from './types'

export type Field = 'shopId' | 'dueDate' | 'shopDate' | 'project' | 'shopper' | 'status' | 'state' | 'location'
export const FIELDS: { key: Field; label: string; required: boolean; aliases: string[] }[] = [
  { key: 'shopId', label: 'Shop ID (col A)', required: true, aliases: ['shop id', 'shopid', 'id', 'shop #'] },
  { key: 'dueDate', label: 'Due Date (col B)', required: false, aliases: ['due date', 'due', 'created', 'create date'] },
  { key: 'shopDate', label: 'Shop Date (col C)', required: false, aliases: ['shop date', 'visit date', 'attend date'] },
  { key: 'project', label: 'Project + Shop (col E)', required: true, aliases: ['project date', 'project name', 'project', 'form', 'shop name', 'shop'] },
  { key: 'shopper', label: 'Shopper (col F)', required: true, aliases: ['shopper name', 'shopper', 'auditor'] },
  { key: 'status', label: 'Status (col G)', required: true, aliases: ['status'] },
  { key: 'state', label: 'State (optional)', required: false, aliases: ['state'] },
  { key: 'location', label: 'Location (optional)', required: false, aliases: ['shop location', 'location'] },
]
export interface Parsed { headers: string[]; rows: Record<string, unknown>[] }

export async function readFile(file: File): Promise<Parsed> {
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (ext === 'csv' || ext === 'txt') {
    return new Promise((res, rej) =>
      Papa.parse<Record<string, unknown>>(file, {
        header: true, skipEmptyLines: true,
        complete: r => res({ headers: r.meta.fields ?? [], rows: r.data }), error: rej,
      }),
    )
  }
  if (ext === 'xlsx' || ext === 'xls') {
    const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true })
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: '' })
    return { headers: rows.length ? Object.keys(rows[0]) : [], rows }
  }
  throw new Error('Unsupported file type. Please upload .csv or .xlsx.')
}

export function autoMap(headers: string[]): Partial<Record<Field, string>> {
  const map: Partial<Record<Field, string>> = {}
  const used = new Set<string>()
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9# ]/g, '').trim()
  for (const f of FIELDS) {
    const hit = headers.find(h => !used.has(h) && f.aliases.includes(norm(h)))
    if (hit) { map[f.key] = hit; used.add(hit) }
  }
  return map
}

/** Column E holds "<Project/Form>\n<code> <Shop name> (ST CC)". */
export function splitProject(v: string) {
  const [form, shop = ''] = v.split(/\r?\n/, 2).map(s => s.trim())
  const m = shop.match(/\(([A-Z]{2}) ([A-Z]{2})\)\s*$/)
  const rest = shop.replace(/\s*\([A-Z]{2} [A-Z]{2}\)\s*$/, '')
  const [code, ...nm] = rest.split(' ')
  return { formName: form, shopCode: code ?? '', shopName: nm.join(' '), state: m?.[1] ?? '', country: m?.[2] ?? '' }
}

export function convert(rows: Record<string, unknown>[], map: Partial<Record<Field, string>>) {
  const out: RawRec[] = []
  let skipped = 0
  for (const r of rows) {
    const g = (f: Field) => (map[f] ? r[map[f]!] : '')
    const shopId = String(g('shopId') ?? '').trim()
    if (!shopId) { skipped++; continue }
    const p = splitProject(String(g('project') ?? ''))
    out.push({
      shopId, dueDate: parseDate(g('dueDate')), shopDate: parseDate(g('shopDate')),
      formName: p.formName || 'Unknown', shopCode: p.shopCode, shopName: p.shopName || String(g('location') ?? ''),
      state: String(g('state') || p.state || '').toUpperCase(), country: p.country || 'US',
      shopper: String(g('shopper') ?? '').trim() || 'Unknown', status: String(g('status') ?? '').trim() || 'Unknown',
    })
  }
  return { records: out, skipped }
}
