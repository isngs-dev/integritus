import { useEffect, useMemo, useRef, useState } from 'react'
import { geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import topo from 'us-atlas/states-albers-10m.json'
import { STATE_NAMES } from '../lib/speedway'

/** A state on the map: colour follows `value`, the bubble follows `size`, the hover card shows `lines` and `bars`. */
export interface GeoRow {
  ab: string
  value: number | null
  size: number
  badge?: string
  lines: [string, string][]
  barsTitle?: string
  bars?: { label: string; n: number; color: string }[]
}

const TOPO = topo as any // eslint-disable-line @typescript-eslint/no-explicit-any
const STATES: any[] = (feature(TOPO, TOPO.objects.states) as any).features // eslint-disable-line @typescript-eslint/no-explicit-any
const NAME2ABBR = new Map(Object.entries(STATE_NAMES).map(([a, n]) => [n, a]))
const path = geoPath()
const FEAT = new Map<string, any>(STATES.map(s => [NAME2ABBR.get(s.properties.name) ?? '', s])) // eslint-disable-line @typescript-eslint/no-explicit-any
const ALL_BOX = [0, 0, 975, 610]

const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')
export const shade = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x < 0.5 ? mix('#f3e8c8', '#b5871a', x * 2) : mix('#b5871a', '#5b3a8c', (x - 0.5) * 2) }

export default function GeoMap({ rows, onState, valueName, sizeName, fmt = v => v.toFixed(2), height = 500, note }: {
  rows: GeoRow[]; onState: (ab: string) => void; valueName: string; sizeName: string; fmt?: (v: number) => string; height?: number; note?: string
}) {
  const stage = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(900)
  const [whole, setWhole] = useState(false)
  const [hover, setHover] = useState<{ ab: string; x: number; y: number } | null>(null)
  const [hot, setHot] = useState<string | null>(null) // highlighted from the ranking list
  useEffect(() => {
    const el = stage.current; if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth || 900))
    ro.observe(el); setW(el.clientWidth || 900)
    return () => ro.disconnect()
  }, [])
  const H = w < 560 ? Math.round(height * 0.78) : height

  const byAb = useMemo(() => new Map(rows.map(r => [r.ab, r])), [rows])
  const vals = rows.map(r => r.value).filter((v): v is number => v != null)
  const lo = vals.length ? Math.min(...vals) : 0, hi = vals.length ? Math.max(...vals) : 1
  const t = (v: number | null) => (v == null ? 0 : hi > lo ? (v - lo) / (hi - lo) : 1)

  // view box: the states that have data, grown to the stage's own shape so the map fills the whole space
  const vb = useMemo(() => {
    if (whole || !rows.length) { const a = w / H, bw = ALL_BOX[2], bh = ALL_BOX[3]; return bw / bh > a ? [0, (bh - bw / a) / 2, bw, bw / a] : [(bw - bh * a) / 2, 0, bh * a, bh] }
    const bs = rows.map(r => FEAT.get(r.ab)).filter(Boolean).map(s => path.bounds(s))
    const x0 = Math.min(...bs.map(b => b[0][0])), y0 = Math.min(...bs.map(b => b[0][1])), x1 = Math.max(...bs.map(b => b[1][0])), y1 = Math.max(...bs.map(b => b[1][1]))
    const pad = Math.max(30, 0.1 * Math.max(x1 - x0, y1 - y0))
    let bw = x1 - x0 + 2 * pad, bh = y1 - y0 + 2 * pad
    const a = w / H
    if (bw / bh < a) bw = bh * a; else bh = bw / a
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
    return [cx - bw / 2, cy - bh / 2, bw, bh]
  }, [rows, w, H, whole])
  const k = vb[2] / w // user units per pixel

  // small labels (state code + value) at each state's centre
  const labels = useMemo(() => rows.map(r => { const f = FEAT.get(r.ab); const [x, y] = f ? path.centroid(f) : [0, 0]; return { ...r, x, y } }), [rows])

  const ranked = useMemo(() => [...rows].sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || b.size - a.size), [rows])
  const move = (ab: string) => (e: React.MouseEvent) => {
    const r = stage.current?.getBoundingClientRect(); if (!r) return
    setHover({ ab, x: e.clientX - r.left, y: e.clientY - r.top })
  }
  const hr = hover ? byAb.get(hover.ab) : null
  const cur = hover?.ab ?? hot
  const order = [...STATES].sort((a, b) => Number((NAME2ABBR.get(a.properties.name) ?? '') === cur) - Number((NAME2ABBR.get(b.properties.name) ?? '') === cur))

  return (
    <div className="gm">
      <div className="gm-wrap">
      <div className="gm-stage" ref={stage} style={{ height: H }} onMouseLeave={() => setHover(null)}>
        <svg viewBox={vb.join(' ')} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${valueName} by state`}>
          {order.map(s => {
            const ab = NAME2ABBR.get(s.properties.name) ?? ''
            const r = byAb.get(ab)
            return (
              <path key={s.id} d={path(s) ?? ''} className={`gm-st ${r ? 'has' : ''} ${cur === ab ? 'hov' : ''}`} style={r ? { fill: r.value == null ? '#f3e8c8' : shade(t(r.value)) } : undefined}
                onMouseMove={r ? move(ab) : undefined} onClick={r ? () => onState(ab) : undefined} />
            )
          })}
          {labels.map(x => (
            <text key={x.ab} x={x.x} y={x.y} textAnchor="middle" className={`gm-lbl ${t(x.value) > 0.42 ? 'lt' : 'dk'} ${cur === x.ab ? 'hov' : ''}`} style={{ fontSize: k * 10 }}>
              <tspan x={x.x} dy="-0.1em" className="ab">{x.ab}</tspan>
              <tspan x={x.x} dy="1.15em" className="vl" style={{ fontSize: k * 8.5 }}>{x.value == null ? '-' : fmt(x.value)}</tspan>
            </text>
          ))}
        </svg>

        <div className="gm-ctl">
          <button className={!whole ? 'on' : ''} onClick={() => setWhole(false)}>Zoom to data</button>
          <button className={whole ? 'on' : ''} onClick={() => setWhole(true)}>Whole US</button>
        </div>
        <div className="gm-leg">
          <b>{valueName}</b>
          <span className="gm-grad"><i style={{ background: `linear-gradient(90deg, ${shade(0)}, ${shade(1)})` }} /></span>
          <span className="gm-lh"><em>{fmt(lo)}</em><em>{fmt(hi)}</em></span>
        </div>

      </div>
      {hr && hover && (
          <div className="gm-tip" style={{ left: hover.x > w * 0.55 ? hover.x - 298 : hover.x + 16, top: Math.max(0, Math.min(hover.y - 110, H - 350)) }}>
            <div className="gm-tip-h"><b>{STATE_NAMES[hr.ab] ?? hr.ab}</b>{hr.badge && <em>{hr.badge}</em>}</div>
            <div className="gm-tip-v"><span style={{ color: hr.value == null ? undefined : shade(Math.max(0.55, t(hr.value))) }}>{hr.value == null ? '-' : fmt(hr.value)}</span><small>{valueName}</small></div>
            <dl>{hr.lines.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
            {hr.bars && hr.bars.some(b => b.n) && (
              <div className="gm-tip-b">
                <small>{hr.barsTitle}</small>
                <div className="gm-sb">{hr.bars.filter(b => b.n).map(b => <i key={b.label} style={{ flex: b.n, background: b.color }} title={`${b.label}: ${b.n}`} />)}</div>
                <div className="gm-sl">{hr.bars.filter(b => b.n).map(b => <span key={b.label}><i style={{ background: b.color }} />{b.label} <b>{b.n}</b></span>)}</div>
              </div>
            )}
            <div className="gm-tip-f">Click to open these records</div>
          </div>
        )}
      </div>

      <ol className="gm-rank">
        {ranked.map((r, i) => (
          <li key={r.ab}>
            <button className={cur === r.ab ? 'on' : ''} onClick={() => onState(r.ab)} onMouseEnter={() => setHot(r.ab)} onMouseLeave={() => setHot(null)}>
              <span className="rk">{i + 1}</span>
              <span className="nm">{STATE_NAMES[r.ab] ?? r.ab}<small>{r.size.toLocaleString()} {sizeName}</small></span>
              <span className="bar"><i style={{ width: `${r.value == null ? 0 : 8 + 92 * t(r.value)}%`, background: shade(t(r.value)) }} /></span>
              <b>{r.value == null ? '-' : fmt(r.value)}</b>
            </button>
          </li>
        ))}
        {note && <li className="gm-note">{note}</li>}
      </ol>
    </div>
  )
}
