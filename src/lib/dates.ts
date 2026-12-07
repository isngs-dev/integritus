export function parseDate(v: unknown): string | null {
  if (v == null || v === '') return null
  if (v instanceof Date) {
    return isNaN(+v) ? null : `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`
  }
  if (typeof v === 'number') {
    const d = new Date(Math.round((v - 25569) * 86400000))
    return isNaN(+d) ? null : d.toISOString().slice(0, 10)
  }
  const s = String(v).trim()
  if (!s || s === '---' || s === '-') return null
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/)
  if (m) {
    const y = m[3].length === 2 ? '20' + m[3] : m[3]
    return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  }
  return null
}
/** The dashboard covers 1 Jul 2026 to 30 Sep 2026 only: nothing before or after is shown or offered. */
export const WINDOW_FROM = '2026-07-01'
export const WINDOW_TO = '2026-09-30'
export const inWindow = (iso: string | null | undefined) => !!iso && iso >= WINDOW_FROM && iso <= WINDOW_TO
export const dayNum = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000)
export const addDays = (iso: string, n: number) => new Date((dayNum(iso) + n) * 86400000).toISOString().slice(0, 10)
export const monthOf = (iso: string) => iso.slice(0, 7)
export const monthLabel = (ym: string) =>
  new Date(ym + '-01T00:00:00Z').toLocaleString('en', { month: 'short', year: '2-digit', timeZone: 'UTC' })
export const weekStart = (iso: string) => {
  const d = new Date(iso + 'T00:00:00Z')
  return addDays(iso, -((d.getUTCDay() + 6) % 7))
}
export const weekday = (iso: string) => (new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7 // Mon=0
export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) : '-'
