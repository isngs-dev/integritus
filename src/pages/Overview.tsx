import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts'
import { ResponsiveContainer } from 'recharts'
import { useApp } from '../store'
import { byDay, byMonth, byWeek, countBy, groupBy, previousPeriod, statusSummary, toRows } from '../lib/analytics'
import { monthLabel, weekStart } from '../lib/dates'
import { formRows } from '../lib/forms'
import { ChartCard, ChartTip, Empty, Kpi, PALETTE, statusColor, type KpiProps } from '../components/ui'
import type { Filters } from '../lib/types'

type Toggle = (k: 'projects' | 'shoppers' | 'statuses' | 'states', v: string) => void
export function useToggle(): Toggle {
  const { filters, setFilters } = useApp()
  return (k, v) => setFilters({ [k]: (filters as Filters)[k].includes(v) ? (filters as Filters)[k].filter(x => x !== v) : [...(filters as Filters)[k], v] } as Partial<Filters>)
}
export const short = (s: string, n = 26) => (s.length > n ? s.slice(0, n - 1) + '…' : s)

export default function Overview() {
  const { filtered, scoped, filters, setFormList } = useApp()
  const toggle = useToggle()
  if (!filtered.length) return <Empty />
  const s = statusSummary(filtered)
  const prevRecs = previousPeriod(scoped, filters)
  const p = prevRecs ? statusSummary(prevRecs) : null
  const d = (cur: number, prev?: number | null) => (p && prev ? ((cur - prev) / prev) * 100 : null)
  const weeks = byWeek(filtered, filters).map(x => x.name)
  const spark = (fn: (rs: typeof filtered) => number) => weeks.map(w => fn(filtered.filter(r => { const x = r[filters.dateField]; return !!x && weekStart(x) === w })))
  const kpis: KpiProps[] = [
    { label: 'Total assignments', value: s.total.toLocaleString(), icon: '▤', delta: d(s.total, p?.total), spark: spark(r => r.length), note: 'Tap: all forms →', onClick: () => setFormList({ title: 'Total assignments', sub: 'assignments', rows: formRows(filtered, 'assignments') }) },
    { label: 'Finalized', value: s.finalized.toLocaleString(), icon: '✓', color: '#3aa66a', delta: d(s.finalized, p?.finalized), spark: spark(r => statusSummary(r).finalized) },
    { label: 'Excluded', value: s.excluded.toLocaleString(), icon: '⊘', color: '#c19a6b', delta: d(s.excluded, p?.excluded), spark: spark(r => statusSummary(r).excluded), invert: true },
    { label: 'Other / pending', value: s.pending.toLocaleString(), icon: '◔', color: '#8a968f', delta: d(s.pending, p?.pending), invert: true },
    { label: 'Completion rate', value: s.rate.toFixed(1) + '%', icon: '%', color: '#8b5e3c', delta: d(s.rate, p?.rate), note: 'Finalized ÷ total' },
    { label: 'On-time (shop ≤ due)', value: s.onTimeRate == null ? 'n/a' : s.onTimeRate.toFixed(1) + '%', icon: '⏱', color: '#3aa66a', delta: s.onTimeRate != null && p?.onTimeRate ? d(s.onTimeRate, p.onTimeRate) : null, note: `${s.lateKnown} with both dates` },
    { label: 'Shopped after due date', value: s.late.toLocaleString(), icon: '⚠', color: '#a1422b', delta: d(s.late, p?.late), invert: true, note: `${s.missingShopDate} missing shop date` },
    { label: 'Locations / states', value: `${s.locations} / ${s.states}`, icon: '⌖', color: '#6fc08c', delta: d(s.locations, p?.locations) },
  ]
  const projects = groupBy(filtered, r => r.formName).sort((a, b) => b.total - a.total)
  const status = toRows(countBy(filtered, r => r.status))
  const shoppers = groupBy(filtered, r => r.shopper).sort((a, b) => b.finalized - a.finalized).slice(0, 10)
  const states = toRows(countBy(filtered, r => r.state || 'Unknown')).slice(0, 15)
  const monthly = byMonth(filtered, filters).map(m => { const rs = filtered.filter(r => r[filters.dateField]?.startsWith(m.name)); return { name: monthLabel(m.name), Assignments: m.value, 'Completion %': +statusSummary(rs).rate.toFixed(1) } })
  const proj = toRows(countBy(filtered, r => r.formName))
  const statusKeys = [...new Set(filtered.map(r => r.status))]
  const stacked = projects.map(g => ({ name: short(g.name, 22), full: g.name, ...Object.fromEntries(statusKeys.map(k => [k, filtered.filter(r => r.formName === g.name && r.status === k).length])) }))
  const ax = { stroke: 'var(--muted)', fontSize: 11, tickLine: false }
  return (
    <>
      <div className="kpis">{kpis.map(k => <Kpi key={k.label} {...k} />)}</div>
      <div className="grid g2">
        <ChartCard title="Monthly assignment trend" sub={`by ${filters.dateField === 'dueDate' ? 'Due Date' : 'Shop Date'}`}>
          <ResponsiveContainer><LineChart data={monthly}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Line type="monotone" dataKey="Assignments" stroke="#1e8e4e" strokeWidth={3} dot={{ r: 4 }} /></LineChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Monthly completion rate" sub="Finalized ÷ total per month">
          <ResponsiveContainer><LineChart data={monthly}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} domain={[0, 100]} unit="%" /><Tooltip content={<ChartTip unit="%" />} /><Line type="monotone" dataKey="Completion %" stroke="#3aa66a" strokeWidth={3} dot={{ r: 4 }} /></LineChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Project distribution" sub="Click a slice to filter" hint="Cross-filter: click to add/remove project filter">
          <ResponsiveContainer><PieChart><Pie data={proj} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} onClick={d => toggle('projects', d.name)} cursor="pointer">{proj.map((e, i) => <Cell key={e.name} fill={PALETTE[i % PALETTE.length]} stroke={filters.projects.includes(e.name) ? '#000' : 'none'} />)}</Pie><Tooltip content={<ChartTip />} /><Legend formatter={v => short(String(v), 30)} /></PieChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Assignment status" sub="Click a slice to filter">
          <ResponsiveContainer><PieChart><Pie data={status} dataKey="value" nameKey="name" outerRadius="85%" label={e => `${e.name} ${(e.percent * 100).toFixed(1)}%`} onClick={d => toggle('statuses', d.name)} cursor="pointer">{status.map((e, i) => <Cell key={e.name} fill={statusColor(e.name, i)} />)}</Pie><Tooltip content={<ChartTip />} /><Legend /></PieChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Project-wise performance" sub="Status mix per project" className="span2" height={Math.max(220, stacked.length * 46)}>
          <ResponsiveContainer><BarChart data={stacked} layout="vertical" margin={{ left: 10 }}><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" {...ax} /><YAxis type="category" dataKey="name" width={150} {...ax} /><Tooltip content={<ChartTip />} /><Legend />{statusKeys.map((k, i) => <Bar key={k} dataKey={k} stackId="a" fill={statusColor(k, i)} />)}</BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Shopper productivity" sub="Top 10 by finalized shops · click to filter" height={340}>
          <ResponsiveContainer><BarChart data={shoppers} layout="vertical"><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" {...ax} /><YAxis type="category" dataKey="name" width={110} {...ax} /><Tooltip content={<ChartTip />} /><Bar dataKey="finalized" name="Finalized" fill="#8b5e3c" radius={[0, 6, 6, 0]} onClick={d => toggle('shoppers', (d as unknown as { name: string }).name)} cursor="pointer" /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="State-wise distribution" sub="Top 15 states · click to filter" height={340}>
          <ResponsiveContainer><BarChart data={states}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Bar dataKey="value" name="Assignments" fill="#c19a6b" radius={[6, 6, 0, 0]} onClick={d => toggle('states', (d as unknown as { name: string }).name)} cursor="pointer" /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Daily assignment trend" sub={`by ${filters.dateField === 'dueDate' ? 'Due Date' : 'Shop Date'}`} className="span2" height={260}>
          <ResponsiveContainer><AreaChart data={byDay(filtered, filters)}><defs><linearGradient id="ga" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1e8e4e" stopOpacity={0.5} /><stop offset="1" stopColor="#1e8e4e" stopOpacity={0} /></linearGradient></defs><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} minTickGap={30} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Area type="monotone" dataKey="value" name="Assignments" stroke="#1e8e4e" fill="url(#ga)" strokeWidth={2} /></AreaChart></ResponsiveContainer>
        </ChartCard>
      </div>
    </>
  )
}
