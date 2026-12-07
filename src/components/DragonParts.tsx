import { useMemo } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import GeoMap, { type GeoRow } from './GeoMap'
import { BANDS, TIERS, bandColor, bandInk, tierOf } from '../lib/speedway'

export const f2 = (n: number | null | undefined) => (n == null ? '-' : n.toFixed(2))
export const mdy = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

/* ---------------- score meter ("Your score") ---------------- */
export function ScoreMeter({ value, scores }: { value: number | null; scores: number[] }) {
  const v = value == null ? null : Math.max(0, Math.min(100, value))
  const sorted = [...scores].sort((a, b) => a - b)
  const n = sorted.length
  const median = n ? (n % 2 ? sorted[n >> 1] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2) : null
  const band = v == null ? null : [...BANDS].reverse().find(b => v >= b.lo)!
  const widths = BANDS.map((b, i) => (i < BANDS.length - 1 ? BANDS[i + 1].lo : 100) - b.lo)
  return (
    <div className="du-score">
      <div className="du-score-top">
        <b style={{ color: bandInk(v) }}>{f2(value)}</b><span>/ 100</span>
        {band && <em style={{ background: band.color, color: band.lo >= 75 ? '#fff' : '#1a2338' }}>{band.label}</em>}
      </div>
      <div className="du-meter" role="img" aria-label={`Score ${f2(value)} out of 100`}>
        <div className="du-meter-bar">{BANDS.map((b, i) => <i key={b.lo} style={{ width: `${widths[i]}%`, background: b.color }} />)}</div>
        {v != null && <div className="du-pin" style={{ left: `${v}%` }}><span>{f2(value)}</span><i /></div>}
        <div className="du-ticks">{[0, 25, 50, 75, 100].map(t => <span key={t} style={{ left: `${t}%` }}>{t}</span>)}</div>
      </div>
      <div className="dv-legend">{BANDS.map(b => <span key={b.lo}><i style={{ background: b.color }} />{b.label}</span>)}</div>
      <div className="dv-nums du-score-stats">
        <div><span>Highest</span><b>{n ? sorted[n - 1].toFixed(0) : '-'}%</b></div>
        <div><span>Median</span><b>{median == null ? '-' : median.toFixed(0)}%</b></div>
        <div><span>Lowest</span><b>{n ? sorted[0].toFixed(0) : '-'}%</b></div>
        <div><span>At 100%</span><b>{sorted.filter(x => x >= 100).length}</b></div>
      </div>
    </div>
  )
}

/* ---------------- state map (average score by state) ---------------- */
interface MapItem { state: string; score: number | null; ts: number | null; rec: { shopId: string; shopper: string } }

export function StateMap({ evs, onState }: { evs: MapItem[]; onState: (abbr: string) => void }) {
  const rows = useMemo<GeoRow[]>(() => {
    const by = new Map<string, MapItem[]>()
    evs.forEach(e => { if (e.state) (by.get(e.state) ?? by.set(e.state, []).get(e.state)!).push(e) })
    return [...by].map(([ab, list]) => {
      const sc = list.map(e => e.score).filter((v): v is number => v != null).sort((a, b) => a - b)
      const avg = sc.length ? sc.reduce((x, y) => x + y, 0) / sc.length : null
      const med = sc.length ? (sc.length % 2 ? sc[sc.length >> 1] : (sc[sc.length / 2 - 1] + sc[sc.length / 2]) / 2) : null
      const shoppers = new Map<string, number[]>()
      list.forEach(e => { if (e.score != null) (shoppers.get(e.rec.shopper) ?? shoppers.set(e.rec.shopper, []).get(e.rec.shopper)!).push(e.score) })
      const best = [...shoppers].map(([n, v]) => [n, v.reduce((x, y) => x + y, 0) / v.length, v.length] as const).sort((a, b) => b[1] - a[1])[0]
      const last = Math.max(0, ...list.map(e => e.ts ?? 0))
      const band = avg == null ? undefined : [...BANDS].reverse().find(x => avg >= x.lo)!.label
      return {
        ab, value: avg, size: list.length, badge: band ? `Band ${band}` : undefined,
        lines: [
          ['Evaluations', String(list.length)],
          ['Shops', String(new Set(list.map(e => e.rec.shopId)).size)],
          ['Shoppers', String(new Set(list.map(e => e.rec.shopper)).size)],
          ['Highest score', sc.length ? `${sc[sc.length - 1].toFixed(0)}%` : '-'],
          ['Median score', med == null ? '-' : `${med.toFixed(0)}%`],
          ['Lowest score', sc.length ? `${sc[0].toFixed(0)}%` : '-'],
          ['Top shopper', best ? `${best[0]} · ${best[1].toFixed(1)}% (${best[2]})` : '-'],
          ['Latest evaluation', last ? new Date(last).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '-'],
        ],
        barsTitle: 'How the evaluations scored',
        bars: TIERS.map(t => ({ label: t.label, color: t.color, n: sc.filter(v => t.test(v)).length })),
      }
    })
  }, [evs])
  return <GeoMap rows={rows} onState={onState} valueName="Average score" sizeName="evaluations" fmt={v => v.toFixed(1)} />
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
            <Line yAxisId="s" type="monotone" dataKey="avg" stroke="#2b3a5c" strokeWidth={2.5} dot={{ r: 3.5, fill: '#2b3a5c', stroke: 'var(--card)' }} />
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
                <span className="pill" style={{ background: bandColor(e.score), color: (e.score ?? 0) >= 75 ? '#fff' : '#1a2338' }}>{e.score == null ? '-' : `${+e.score.toFixed(0)}%`}</span>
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
