import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis, ResponsiveContainer } from 'recharts'
import { useApp } from '../store'
import { countBy, groupBy, toRows } from '../lib/analytics'
import { Card, ChartCard, ChartTip, Empty, PALETTE } from '../components/ui'
import { short, useToggle } from './Overview'

// Tile-grid US map: [row, col]
const TILES: Record<string, [number, number]> = {
  AK: [0, 0], ME: [0, 10], VT: [1, 9], NH: [1, 10],
  WA: [2, 0], ID: [2, 1], MT: [2, 2], ND: [2, 3], MN: [2, 4], IL: [2, 5], WI: [2, 6], MI: [2, 7], NY: [2, 8], RI: [2, 9], MA: [2, 10],
  OR: [3, 0], NV: [3, 1], WY: [3, 2], SD: [3, 3], IA: [3, 4], IN: [3, 5], OH: [3, 6], PA: [3, 7], NJ: [3, 8], CT: [3, 9],
  CA: [4, 0], UT: [4, 1], CO: [4, 2], NE: [4, 3], MO: [4, 4], KY: [4, 5], WV: [4, 6], VA: [4, 7], MD: [4, 8], DE: [4, 9],
  AZ: [5, 1], NM: [5, 2], KS: [5, 3], AR: [5, 4], TN: [5, 5], NC: [5, 6], SC: [5, 7], DC: [5, 8],
  OK: [6, 3], LA: [6, 4], MS: [6, 5], AL: [6, 6], GA: [6, 7], HI: [7, 0], TX: [7, 3], FL: [7, 8],
}
const ax = { stroke: 'var(--muted)', fontSize: 11, tickLine: false }

export default function Geo() {
  const { filtered } = useApp()
  const toggle = useToggle()
  const [hover, setHover] = useState<string | null>(null)
  if (!filtered.length) return <Empty />
  const g = groupBy(filtered, r => r.state || 'Unknown')
  const by = new Map(g.map(x => [x.name, x]))
  const max = Math.max(...g.map(x => x.total))
  const h = hover ? by.get(hover) : null
  const locs = toRows(countBy(filtered, r => `${r.shopCode} · ${r.shopName}`)).slice(0, 10)
  const topStates = [...g].sort((a, b) => b.total - a.total).slice(0, 8)
  const projs = [...new Set(filtered.map(r => r.formName))]
  const stacked = topStates.map(s => ({ name: s.name, ...Object.fromEntries(projs.map(p => [p, filtered.filter(r => (r.state || 'Unknown') === s.name && r.formName === p).length])) }))
  const unmapped = g.filter(x => !TILES[x.name]).reduce((a, b) => a + b.total, 0)
  return (
    <>
      <div className="grid g2">
        <Card title="US choropleth (tile map)" sub="Colour = assignments · hover for details · click to filter by state">
          <div className="map" onMouseLeave={() => setHover(null)}>
            {Object.entries(TILES).map(([st, [r, c]]) => { const x = by.get(st); const t = x ? x.total / max : 0
              return <button key={st} style={{ gridRow: r + 1, gridColumn: c + 1, background: x ? `rgba(181,135,26,${0.18 + t * 0.82})` : 'var(--tile-empty)', color: t > 0.5 ? '#fff' : 'var(--text)' }} onMouseEnter={() => setHover(st)} onClick={() => x && toggle('states', st)}>{st}<small>{x?.total ?? ''}</small></button> })}
          </div>
          <div className="map-info">{h ? <><b>{h.name}</b> — {h.total} assignments · {h.finalized} finalized · {h.excluded} excluded · {h.rate.toFixed(1)}% completion · {h.shoppers} shoppers · {h.projects} projects</> : <span className="muted">Hover a state{unmapped ? ` · ${unmapped} records have no recognised state` : ''}</span>}</div>
          <div className="legend-scale"><span>0</span><i /><span>{max}</span></div>
        </Card>
        <ChartCard title="Top states by assignments" height={360}>
          <ResponsiveContainer><BarChart data={[...g].sort((a, b) => b.total - a.total).slice(0, 15)}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Legend /><Bar dataKey="finalized" name="Finalized" stackId="a" fill="#b5871a" /><Bar dataKey="excluded" name="Excluded" stackId="a" fill="#c8553d" /><Bar dataKey="other" name="Other" stackId="a" fill="#8a968f" /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Location comparison" sub="Top 10 shop locations" height={340}>
          <ResponsiveContainer><BarChart data={locs.map(l => ({ ...l, label: short(l.name, 28) }))} layout="vertical"><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" {...ax} /><YAxis type="category" dataKey="label" width={170} {...ax} /><Tooltip content={<ChartTip />} /><Bar dataKey="value" name="Assignments" fill="#2b3a5c" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="State-wise project distribution" sub="Top 8 states" height={340}>
          <ResponsiveContainer><BarChart data={stacked}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Legend formatter={v => short(String(v), 28)} />{projs.map((p, i) => <Bar key={p} dataKey={p} stackId="a" fill={PALETTE[i % PALETTE.length]} />)}</BarChart></ResponsiveContainer>
        </ChartCard>
      </div>
    </>
  )
}
