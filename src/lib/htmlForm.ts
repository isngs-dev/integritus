import type { FormSection } from './forms'

/** One question row of a Sassie "Admin Shop Review" page. */
export interface ParsedQ {
  section: string
  label: string
  kind: 'yn' | 'yna' | 'multi' | 'drop' | 'text' | 'area'
  opts: string[]
  sel: number[]
  pts: [number, number] | null
  text?: string // text / textarea value
  secs?: number // time questions keep their total in seconds
}
export interface ParsedForm {
  shopId: string
  title: string
  pct: number | null; got: number | null; max: number | null
  sections: FormSection[]
  shopDate: string | null; dueDate: string | null; subDate: string | null; repDate: string | null
  shopper: string; groupAvg: number | null
  city: string | null; st: string | null
  narrative: string | null
  qs: ParsedQ[]
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g
const PHONE = /\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b|\b\d{10}\b/g
/** emails and phone numbers never leave the page: they are blanked in the stored copy of an imported form */
export const scrubText = (t: string) => t.replace(EMAIL, '[email removed]').replace(PHONE, '[phone removed]')
export function scrubHtml(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/>([^<]+)</g, (_, t: string) => '>' + scrubText(t) + '<')
    .replace(/(value\s*=\s*)(["'])(.*?)\2/gi, (_, a: string, q: string, v: string) => a + q + scrubText(v) + q)
}

const num = (s: string | undefined | null) => { const n = s == null || s === '' ? NaN : Number(s); return Number.isFinite(n) ? n : null }
const iso = (s: string | undefined) => { const m = s?.match(/(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[1]}-${m[2]}` : null }
const clean = (s: string | null | undefined) => (s ?? '').replace(/ /g, ' ').replace(/(?<=\s)�(?=\s)/g, '–').replace(/�/g, "'").replace(/This question requires an answer!|A file upload is required\./g, ' ').replace(/\s+/g, ' ').replace(/\s*Clear Answer\s*$/, '').trim()

/** header text lines -> overall score, section scores, dates, shopper … (shared by the HTML and PDF readers) */
export function parseHeaderText(ht: string) {
  const o = ht.match(/(\d+|--)%:\s*Overall Score \((\d*)\/(\d*)\)/)
  const sections: FormSection[] = []
  for (const m of ht.matchAll(/(\d+|--)%:\s*([A-Za-z &/-]+?)\s*\((\d*)\/(\d*)\)/g)) {
    if (m[2].trim() === 'Overall Score') continue
    sections.push({ n: m[2].trim(), p: num(m[1]), g: num(m[3]), m: num(m[4]) })
  }
  const d = (k: string) => iso(ht.match(new RegExp(k + ':\\s*([0-9/]{10})'))?.[1])
  const city = ht.split('\n').map(l => l.trim()).map(l => l.match(/^([A-Z][A-Z .'-]+) ([A-Z]{2}) (\d{5})/)).find(Boolean)
  return {
    pct: o ? num(o[1]) : null, got: o ? num(o[2]) : null, max: o ? num(o[3]) : null, sections,
    shopDate: d('Shop Date'), dueDate: d('Due Date'), subDate: d('Submission Date'), repDate: d('Reporting Date'),
    shopper: (ht.match(/Shopper #\d+:\s*(.+)/)?.[1] ?? '').trim(),
    groupAvg: num(ht.match(/Avg Y\d{4} \(\d+ shops\):\s*([\d.]+)%/)?.[1]),
    shopId: ht.match(/Shop Ref#:\s*(\d+)/)?.[1] ?? null,
    city: city ? city[1].trim().toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : null, st: city ? city[2] : null,
  }
}

/** Reads a saved Sassie "Admin Shop Review" page. Returns null when the file is not one. */
export function parseSassieHtml(html: string, fileName = ''): ParsedForm | null {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const titleEl = doc.querySelector('.white16bold')
  if (!titleEl || !doc.querySelector('tr.question-row')) return null
  const title = clean(titleEl.textContent)
  const headTable = titleEl.closest('table')
  let ht = ''
  if (headTable) {
    const c = headTable.cloneNode(true) as HTMLElement
    c.querySelectorAll('br,hr').forEach(e => e.replaceWith('\n'))
    c.querySelectorAll('td,tr,p').forEach(e => e.append('\n'))
    ht = (c.textContent ?? '').replace(/ /g, ' ')
  }
  const h = parseHeaderText(ht)
  const shopId = h.shopId ?? fileName.match(/^(\d{3,})/)?.[1] ?? ''
  if (!shopId) return null

  const qs: ParsedQ[] = []
  let section = 'General Information'
  const nar: { v: string | null } = { v: null }
  doc.querySelectorAll('tr.question-row').forEach(tr => {
    const fmt = Number(tr.className.match(/qfmt(\d+)/)?.[1] ?? 0)
    const cells = tr.querySelectorAll(':scope > td')
    if (fmt === 42 || fmt === 46) {
      const t = clean(cells[0]?.textContent)
      section = t.replace(/\s*\d+%\s*\(\d+\/\d+\)\s*$/, '').replace(/:$/, '').trim() || section
      return
    }
    if (fmt === 45 || cells.length < 3) return
    const label = clean(cells[0].textContent)
    const pm = clean(cells[1].textContent).match(/(\d+)\/(\d+)/)
    const pts: [number, number] | null = pm && Number(pm[2]) > 0 ? [Number(pm[1]), Number(pm[2])] : null
    const ctrl = cells[2]
    const select = ctrl.querySelector('select')
    if (select) {
      const opts: string[] = [], sel: number[] = []
      select.querySelectorAll('option').forEach(o => {
        const v = o.getAttribute('value') ?? ''
        if (v.startsWith('!') || clean(o.textContent) === 'Select One' || !clean(o.textContent)) return
        opts.push(clean(o.textContent))
        if (o.hasAttribute('selected')) sel.push(opts.length - 1)
      })
      if (opts.length && label) qs.push({ section, label, kind: 'drop', opts, sel, pts })
      return
    }
    const boxes = [...ctrl.querySelectorAll<HTMLInputElement>('input[type=radio],input[type=checkbox]')]
    if (boxes.length) {
      const opts = boxes.map(i => clean(i.nextSibling?.textContent))
      if (opts.length < 2 || (opts.length === 1 && opts[0] === 'Delete picture')) return
      const sel = boxes.map((i, k) => (i.hasAttribute('checked') ? k : -1)).filter(k => k >= 0)
      const yn = boxes[0].type === 'radio' && (opts.length === 2 || opts.length === 3) && opts.every((o, k) => o === ['Yes', 'No', 'N/A'][k])
      qs.push({ section, label, kind: yn ? (opts.length === 2 ? 'yn' : 'yna') : 'multi', opts, sel, pts })
      return
    }
    const area = ctrl.querySelector('textarea')
    if (area) {
      const text = (area.textContent ?? '').trim()
      if (!nar.v && text && /^Comments/i.test(label)) nar.v = text
      qs.push({ section, label, kind: 'area', opts: [], sel: [], pts: null, text })
      return
    }
    const input = ctrl.querySelector<HTMLInputElement>('input[type=text]')
    const secsEl = ctrl.querySelector<HTMLInputElement>('input[type=hidden]')
    const hiddenSecs = [...ctrl.querySelectorAll<HTMLInputElement>('input[type=hidden]')].find(i => /^Q\d+$/.test(i.name))
    if (input || hiddenSecs) {
      void secsEl
      qs.push({ section, label, kind: 'text', opts: [], sel: [], pts: null, text: input?.getAttribute('value') ?? '', secs: num(hiddenSecs?.getAttribute('value')) ?? undefined })
    }
  })
  return {
    shopId, title, pct: h.pct, got: h.got, max: h.max, sections: h.sections,
    shopDate: h.shopDate, dueDate: h.dueDate, subDate: h.subDate, repDate: h.repDate, shopper: h.shopper, groupAvg: h.groupAvg,
    city: h.city, st: h.st, narrative: nar.v ? scrubText(nar.v.replace(/\s*\n\s*/g, ' ')).slice(0, 1500) : null, qs,
  }
}
