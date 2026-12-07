import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'

/** categorical colours: each one is easy to tell from the others (gold, navy, blue, teal, terracotta, ...) */
export const PALETTE = ['#b5871a', '#1a2338', '#5b8bd0', '#2a9d8f', '#c8553d', '#e5c76b', '#7a6f9b', '#8a9a3b', '#c27ba0', '#6b7284']
export const STATUS_COLOR: Record<string, string> = { Finalized: '#b5871a', Excluded: '#c8553d', Pending: '#1a2338', 'In Progress': '#5b8bd0', Delayed: '#7a6f9b', 'Not in sheet': '#2a9d8f' }
export const statusColor = (s: string, i = 0) => STATUS_COLOR[s] ?? PALETTE[(i + 5) % PALETTE.length]

export function Card({ title, sub, right, children, className = '' }: { title?: string; sub?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="card-h">
          <div><h3>{title}</h3></div>
          {right}
        </header>
      )}
      {children}
    </section>
  )
}

function svgToPng(host: HTMLElement, name: string) {
  const svg = host.querySelector('svg.recharts-surface') as SVGSVGElement | null
  if (!svg) return
  const { width, height } = svg.getBoundingClientRect()
  const clone = svg.cloneNode(true) as SVGSVGElement
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  clone.setAttribute('width', String(width)); clone.setAttribute('height', String(height))
  const img = new Image()
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = width * 2; c.height = height * 2
    const x = c.getContext('2d')!; x.fillStyle = getComputedStyle(document.body).getPropertyValue('--card').trim() || '#fff'
    x.fillRect(0, 0, c.width, c.height); x.scale(2, 2); x.drawImage(img, 0, 0)
    const a = document.createElement('a'); a.download = name + '.png'; a.href = c.toDataURL('image/png'); a.click()
  }
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(clone))
}
export function ChartCard({ title, sub, height = 280, children, className = '', hint }: { title: string; sub?: string; height?: number; children: ReactNode; className?: string; hint?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <Card title={title} sub={sub} className={className} right={<button className="ghost sm" title="Export chart as PNG" onClick={() => ref.current && svgToPng(ref.current, title.replace(/\W+/g, '_'))}>PNG</button>}>
      <div ref={ref} style={{ height }}>{children}</div>
    </Card>
  )
}
export const Empty = ({ text = 'No records match the current filters.' }: { text?: string }) => <div className="empty">{text}</div>

export interface KpiProps { label: string; value: string; icon: string; delta?: number | null; spark?: number[]; color?: string; note?: string; invert?: boolean; onClick?: () => void }
export function Kpi({ label, value, icon, delta, spark, color = '#b5871a', note, invert, onClick }: KpiProps) {
  const good = delta == null ? null : invert ? delta <= 0 : delta >= 0
  return (
    <div className={`kpi ${onClick ? 'click' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onKeyDown={onClick ? e => e.key === 'Enter' && onClick() : undefined}>
      <div className="kpi-top"><span className="kpi-ico" style={{ background: color + '22', color }}>{icon}</span><span className="kpi-l">{label}</span></div>
      <div className="kpi-v">{value}</div>
      <div className="kpi-b">
        {delta == null ? null : <span className={good ? 'up' : 'down'}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}% <span className="muted">vs prev.</span></span>}
        {spark && spark.length > 1 && (
          <div className="spark"><ResponsiveContainer width="100%" height="100%"><AreaChart data={spark.map((v, i) => ({ i, v }))}><Area type="monotone" dataKey="v" stroke={color} fill={color + '33'} strokeWidth={1.5} dot={false} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
        )}
      </div>
    </div>
  )
}

export function MultiSelect({ label, options, value, onChange, counts }: { label: string; options: string[]; value: string[]; onChange: (v: string[]) => void; counts?: Map<string, number> }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h)
  }, [])
  const shown = options.filter(o => o.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="ms" ref={ref}>
      <button className={`ms-btn ${value.length ? 'on' : ''}`} onClick={() => setOpen(o => !o)}>
        <span>{label}</span>{value.length > 0 && <b>{value.length}</b>}<i>▾</i>
      </button>
      {open && (
        <div className="ms-pop">
          <input autoFocus placeholder={`Search ${label.toLowerCase()}…`} value={q} onChange={e => setQ(e.target.value)} />
          <div className="ms-actions"><button onClick={() => onChange([...new Set([...value, ...shown])])}>Select shown</button><button onClick={() => onChange([])}>Clear</button></div>
          <div className="ms-list">
            {shown.slice(0, 300).map(o => (
              <label key={o}><input type="checkbox" checked={value.includes(o)} onChange={() => onChange(value.includes(o) ? value.filter(v => v !== o) : [...value, o])} /><span>{o}</span>{counts && <em>{counts.get(o) ?? 0}</em>}</label>
            ))}
            {!shown.length && <div className="empty sm">No matches</div>}
          </div>
        </div>
      )}
    </div>
  )
}

export interface Col<T> { key: string; label: string; get: (r: T) => string | number | null; render?: (r: T) => ReactNode; num?: boolean; head?: ReactNode }
export function DataTable<T>({ rows, cols, rowKey, pageSize = 15, search = true, actions, empty, onRowClick, initialSort }: { rows: T[]; cols: Col<T>[]; rowKey: (r: T) => string; pageSize?: number; search?: boolean; actions?: (r: T) => ReactNode; empty?: string; onRowClick?: (r: T) => void; initialSort?: { k: string; dir: 1 | -1 } }) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<{ k: string; dir: 1 | -1 } | null>(initialSort ?? null)
  const [page, setPage] = useState(0)
  const data = useMemo(() => {
    let d = rows
    if (q.trim()) { const s = q.toLowerCase(); d = d.filter(r => cols.some(c => String(c.get(r) ?? '').toLowerCase().includes(s))) }
    if (sort) {
      const c = cols.find(c => c.key === sort.k)!
      d = [...d].sort((a, b) => {
        const x = c.get(a), y = c.get(b)
        if (x == null && y == null) return 0
        if (x == null) return 1
        if (y == null) return -1 // missing values always last
        return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true })) * sort.dir
      })
    }
    return d
  }, [rows, q, sort, cols])
  useEffect(() => setPage(0), [q, rows.length])
  const pages = Math.max(1, Math.ceil(data.length / pageSize))
  const cur = Math.min(page, pages - 1)
  return (
    <div className="tbl">
      {search && <div className="tbl-bar"><input placeholder="Search table…" value={q} onChange={e => setQ(e.target.value)} /><span className="muted">{data.length.toLocaleString()} rows</span></div>}
      <div className="tbl-wrap">
        <table>
          <thead><tr>{cols.map(c => <th key={c.key} className={c.num ? 'num' : ''} onClick={() => setSort(s => (s?.k === c.key ? (s.dir === 1 ? { k: c.key, dir: -1 } : null) : { k: c.key, dir: 1 }))}>{c.label}{sort?.k === c.key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}{c.head && <div className="th-f" onClick={e => e.stopPropagation()}>{c.head}</div>}</th>)}{actions && <th />}</tr></thead>
          <tbody>
            {data.slice(cur * pageSize, cur * pageSize + pageSize).map(r => (
              <tr key={rowKey(r)} className={onRowClick ? 'rowclk' : ''} onClick={onRowClick ? () => onRowClick(r) : undefined}>{cols.map(c => <td key={c.key} className={c.num ? 'num' : ''}>{c.render ? c.render(r) : (c.get(r) === null || c.get(r) === undefined || c.get(r) === '' ? <span className="na">-</span> : c.get(r))}</td>)}{actions && <td className="act">{actions(r)}</td>}</tr>
            ))}
            {!data.length && <tr><td colSpan={cols.length + 1}><Empty text={empty} /></td></tr>}
          </tbody>
        </table>
      </div>
      <div className="pager"><button disabled={cur === 0} onClick={() => setPage(cur - 1)}>‹ Prev</button><span>Page {cur + 1} / {pages}</span><button disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}>Next ›</button></div>
    </div>
  )
}

export const ChartTip = ({ active, payload, label, unit }: { active?: boolean; payload?: { name?: string; value?: number | string; color?: string; payload?: { fill?: string } }[]; label?: string; unit?: string }) =>
  active && payload?.length ? (
    <div className="tip">
      {label != null && <b>{label}</b>}
      {payload.map((p, i) => <div key={i}><i style={{ background: p.color ?? p.payload?.fill }} />{p.name}: <b>{typeof p.value === 'number' ? p.value.toLocaleString(undefined, { maximumFractionDigits: 1 }) : p.value}{unit}</b></div>)}
    </div>
  ) : null
