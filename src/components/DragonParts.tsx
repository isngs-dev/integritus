import { useMemo } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import topo from 'us-atlas/states-albers-10m.json'
import { BANDS, STATE_NAMES, TIERS, bandColor, bandInk, tierOf } from '../lib/speedway'

export const f2 = (n: number | null | undefined) => (n == null ? '-' : n.toFixed(2))
export const mdy = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/* ---------------- gauge ("Your score") ---------------- */
export function Gauge({ value }: { value: number | null }) {
  const cx = 160, cy = 160, R = 128, r = 96, A0 = -120, A1 = 120
  const pt = (a: number, rad: number) => { const t = (a * Math.PI) / 180; return [cx + rad * Math.sin(t), cy - rad * Math.cos(t)] as const }
  const ang = (v: number) => A0 + ((A1 - A0) * v) / 100
  const seg = (v0: number, v1: number) => {
    const a0 = ang(v0), a1 = ang(v1), large = a1 - a0 > 180 ? 1 : 0
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R), [x2, y2] = pt(a1, r), [x3, y3] = pt(a0, r)
    return `M${x0},${y0} A${R},${R} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r},${r} 0 ${large} 0 ${x3},${y3}Z`
  }
  const ends = [...BANDS.map(b => b.lo), 100]
  const [nx, ny] = pt(ang(Math.max(0, Math.min(100, value ?? 0))), R - 14)
  return (
    <svg viewBox="0 0 320 270" className="dv-gauge" role="img" aria-label={`Score ${f2(value)}`}>
      <circle cx={cx} cy={cy} r={R + 12} fill="var(--bg)" stroke="var(--line)" />
      {BANDS.map((b, i) => <path key={b.lo} d={seg(ends[i], ends[i + 1])} fill={b.color} />)}
      {Array.from({ length: 21 }, (_, i) => i * 5).map(v => { const [a, b] = pt(ang(v), r - 2), [c, d] = pt(ang(v), r - (v % 20 === 0 ? 14 : 8)); return <line key={v} x1={a} y1={b} x2={c} y2={d} stroke="var(--muted)" strokeWidth={v % 20 === 0 ? 1.6 : 1} /> })}
      {[0, 20, 40, 60, 80, 100].map(v => { const [x, y] = pt(ang(v), r - 28); return <text key={v} x={x} y={y + 4} textAnchor="middle" fontSize="12" fill="var(--muted)">{v}</text> })}
      {value != null && <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--text)" strokeWidth="4" strokeLinecap="round" />}
      <circle cx={cx} cy={cy} r="9" fill="var(--text)" />
      <text x={cx} y={cy + 62} textAnchor="middle" fontSize="44" fontWeight="600" fill="var(--text)">{f2(value)}</text>
    </svg>
  )
}

/* ---------------- score ring (company overview) ---------------- */
export function Ring({ value, label, sub, color }: { value: number | null; label: string; sub: string; color: string }) {
  const r = 54, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value ?? 0))
  return (
    <div className="dv-ring">
      <svg viewBox="0 0 140 140" role="img" aria-label={`${label} ${f2(value)}`}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--lg-soft)" strokeWidth="15" />
        <circle cx="70" cy="70" r={r} fill="none" stroke={color} strokeWidth="15" strokeLinecap="round" strokeDasharray={`${(c * v) / 100} ${c}`} transform="rotate(-90 70 70)" />
        <text x="70" y="68" textAnchor="middle" fontSize="27" fontWeight="700" fill="var(--text)">{f2(value)}</text>
        <text x="70" y="88" textAnchor="middle" fontSize="11" fill="var(--muted)">out of 100</text>
      </svg>
      <b>{label}</b><small className="muted">{sub}</small>
    </div>
  )
}

/* ---------------- state bubble map ---------------- */
const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')
const shade = (t: number) => mix('#c4e8d2', '#0f5a31', Math.max(0, Math.min(1, t)))
const TOPO = topo as any // eslint-disable-line @typescript-eslint/no-explicit-any
const STATES: any[] = (feature(TOPO, TOPO.objects.states) as any).features // eslint-disable-line @typescript-eslint/no-explicit-any
const NAME2ABBR = new Map(Object.entries(STATE_NAMES).map(([a, n]) => [n, a]))
const path = geoPath()

export function StateMap({ evs, onState }: { evs: { state: string; score: number | null }[]; onState: (abbr: string) => void }) {
  const rows = useMemo(() => {
    const m = new Map<string, { ab: string; sum: number; n: number; all: number }>()
    evs.forEach(e => {
      if (!e.state) return
      const c = m.get(e.state) ?? m.set(e.state, { ab: e.state, sum: 0, n: 0, all: 0 }).get(e.state)!
      c.all++; if (e.score != null) { c.sum += e.score; c.n++ }
    })
    return [...m.values()].map(c => ({ ...c, name: STATE_NAMES[c.ab] ?? c.ab, avg: c.n ? c.sum / c.n : null })).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || b.all - a.all)
  }, [evs])
  const feat = useMemo(() => new Map(STATES.map(s => [NAME2ABBR.get(s.properties.name) ?? '', s])), [])
  // zoom to the states that have data
  const vb = useMemo(() => {
    const bs = rows.map(r => feat.get(r.ab)).filter(Boolean).map(s => path.bounds(s))
    if (!bs.length) return [0, 0, 975, 610]
    const x0 = Math.min(...bs.map(b => b[0][0])), y0 = Math.min(...bs.map(b => b[0][1])), x1 = Math.max(...bs.map(b => b[1][0])), y1 = Math.max(...bs.map(b => b[1][1]))
    const pad = Math.max(40, 0.22 * Math.max(x1 - x0, y1 - y0))
    return [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]
  }, [rows, feat])
  // bubbles: placed at each state's centre, sized by evaluations, nudged apart so none hide each other
  const bubbles = useMemo(() => {
    const u = vb[2] / 975
    const maxAll = Math.max(1, ...rows.map(r => r.all))
    const b = rows.map(r => { const s = feat.get(r.ab); const [x, y] = s ? path.centroid(s) : [0, 0]; return { ...r, x, y, r: u * (26 + 46 * Math.sqrt(r.all / maxAll)) } })
    for (let k = 0; k < 80; k++) {
      for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
        const dx = b[j].x - b[i].x, dy = b[j].y - b[i].y, d = Math.hypot(dx, dy) || 0.01, min = b[i].r + b[j].r + 2 * u
        if (d < min) { const push = (min - d) / 2, ux = dx / d, uy = dy / d; b[i].x -= ux * push; b[i].y -= uy * push; b[j].x += ux * push; b[j].y += uy * push }
      }
    }
    return { b, u }
  }, [rows, feat, vb])
  const { b: bs, u } = bubbles
  const avgs = rows.map(r => r.avg).filter((v): v is number => v != null)
  const lo = Math.min(...avgs), hi = Math.max(...avgs)
  const tOf = (v: number | null) => (v == null ? 0 : hi > lo ? (v - lo) / (hi - lo) : 1)
  return (
    <div className="dv-geo">
      <div>
        <svg viewBox={vb.join(' ')} className="dv-map" role="img" aria-label="Evaluations and average score by state">
          {STATES.map(s => <path key={s.id} d={path(s) ?? ''} className={feat.get(NAME2ABBR.get(s.properties.name) ?? '') === s && rows.some(r => r.ab === NAME2ABBR.get(s.properties.name)) ? 'has' : ''} />)}
          {bs.map(x => (
            <g key={x.ab} className="dv-bub" onClick={() => onState(x.ab)}>
              <circle cx={x.x} cy={x.y} r={x.r} fill={shade(tOf(x.avg))} />
              <text x={x.x} y={x.y} textAnchor="middle" style={{ fontSize: u * 17, fill: tOf(x.avg) > 0.4 ? '#fff' : '#14301f' }}>
                <tspan x={x.x} dy="-0.15em" style={{ fontWeight: 700 }}>{x.ab}</tspan>
                <tspan x={x.x} dy="1.2em" style={{ fontSize: u * 14 }}>{x.avg == null ? '-' : x.avg.toFixed(1)}</tspan>
              </text>
              <title>{`${x.name} — ${f2(x.avg)} avg score · ${x.all} evaluations`}</title>
            </g>
          ))}
        </svg>
        <div className="dv-grad"><span>{lo.toFixed(1)}</span><i style={{ background: `linear-gradient(90deg, ${shade(0)}, ${shade(1)})` }} /><span>{hi.toFixed(1)}</span><em>average score (lowest → highest state) · bubble size = number of evaluations</em></div>
      </div>
      <ol className="dv-rank">
        {rows.map((r, i) => (
          <li key={r.ab}>
            <button onClick={() => onState(r.ab)} title={`Open the ${r.all} forms`}>
              <span className="rk">{i + 1}</span>
              <span className="nm">{r.name}<small>{r.all} evaluations</small></span>
              <span className="bar"><i style={{ width: `${r.avg ?? 0}%`, background: shade(tOf(r.avg)) }} /></span>
              <b style={{ color: bandInk(r.avg) }}>{f2(r.avg)}</b>
            </button>
          </li>
        ))}
      </ol>
    </div>
  )
}


/* ---------------- recent evaluations (weekly activity + latest feed) ---------------- */
export interface RecentItem { key: string; shopId: string; score: number | null; ts: number | null; state: string; title: string; sub: string }

export function RecentEvals({ items, onOpen }: { items: RecentItem[]; onOpen: (shopId: string) => void }) {
  const weekly = useMemo(() => {
    const m = new Map<number, Record<string, number>>()
    items.forEach(e => {
      if (e.ts == null || e.score == null) return
      const day = (new Date(e.ts).getUTCDay() + 6) % 7
      const wk = e.ts - day * 86400000
      const w = m.get(wk) ?? m.set(wk, { n: 0, sum: 0, t0: 0, t1: 0, t2: 0, t3: 0, t4: 0 }).get(wk)!
      w.n++; w.sum += e.score; w[tierOf(e.score).key]++
    })
    return [...m].sort((a, b) => a[0] - b[0]).map(([ts, w]) => ({ ...w, label: mdy(ts), avg: +(w.sum / w.n).toFixed(2) } as unknown as Record<string, number> & { label: string }))
  }, [items])
  const latest = useMemo(() => [...items].filter(e => e.ts != null).sort((a, b) => (b.ts as number) - (a.ts as number)).slice(0, 12), [items])
  return (
    <div className="dv-recent">
      <div>
        <div style={{ height: 330 }}>
          <ResponsiveContainer><ComposedChart data={weekly} margin={{ top: 14, right: 6, left: -14, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
            <XAxis dataKey="label" stroke="var(--muted)" fontSize={11} tickLine={false} />
            <YAxis yAxisId="n" stroke="var(--muted)" fontSize={11} tickLine={false} allowDecimals={false} />
            <YAxis yAxisId="s" orientation="right" domain={[0, 100]} stroke="var(--muted)" fontSize={11} tickLine={false} unit="%" />
            <Tooltip cursor={{ fill: 'var(--bg)' }} content={({ active, payload }) => {
              const w = active && payload?.[0]?.payload as (typeof weekly)[number] | undefined
              return w ? (
                <div className="tip"><b>Week of {w.label}</b><div>{w.n} evaluations · average <b style={{ color: bandInk(w.avg) }}>{f2(w.avg)}%</b></div>
                  {TIERS.filter(t => w[t.key]).map(t => <div key={t.key}><i className="dv-dot" style={{ background: t.color }} />{t.label}: {w[t.key]}</div>)}</div>
              ) : null
            }} />
            {TIERS.map((t, i) => <Bar key={t.key} yAxisId="n" dataKey={t.key} stackId="w" fill={t.color} radius={i === TIERS.length - 1 ? [5, 5, 0, 0] : 0} />)}
            <Line yAxisId="s" type="monotone" dataKey="avg" stroke="#8b5e3c" strokeWidth={2.5} dot={{ r: 3.5, fill: '#8b5e3c', stroke: 'var(--card)' }} />
          </ComposedChart></ResponsiveContainer>
        </div>
        <div className="dv-legend">{TIERS.map(t => <span key={t.key}><i style={{ background: t.color }} />Scored {t.label}</span>)}<span><i className="dv-line" />Average score (right axis)</span></div>
      </div>
      <div className="dv-feed">
        <h4>Latest evaluations</h4>
        <ul>
          {latest.map(e => (
            <li key={e.key}>
              <button onClick={() => onOpen(e.shopId)} title="Open form">
                <span className="pill" style={{ background: bandColor(e.score), color: (e.score ?? 0) >= 75 ? '#fff' : '#14301f' }}>{e.score == null ? '-' : `${+e.score.toFixed(0)}%`}</span>
                <span className="who"><b>{e.title}</b><small>{e.sub}</small></span>
                <span className="go">↗</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
