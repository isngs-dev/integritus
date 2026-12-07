import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, Pie, PieChart, Tooltip, XAxis, YAxis, ResponsiveContainer } from 'recharts'
import { useApp } from '../store'
import { byMonth, byWeek, client, countBy, groupBy, isFinal, statusSummary, toRows, type Group } from '../lib/analytics'
import { monthLabel, weekday, weekStart } from '../lib/dates'
import { Card, ChartCard, ChartTip, DataTable, Empty, PALETTE, statusColor, type Col } from '../components/ui'
import { short, useToggle } from './Overview'

const ax = { stroke: 'var(--muted)', fontSize: 11, tickLine: false }
const rate = (g: Group) => +g.rate.toFixed(1)
const groupCols = (first: string, extra: Col<Group>[] = []): Col<Group>[] => [
  { key: 'name', label: first, get: g => g.name },
  { key: 'total', label: 'Assignments', get: g => g.total, num: true },
  { key: 'fin', label: 'Finalized', get: g => g.finalized, num: true },
  { key: 'exc', label: 'Excluded', get: g => g.excluded, num: true },
  { key: 'rate', label: 'Completion %', get: g => rate(g), num: true, render: g => <span className={g.rate >= 95 ? 'up' : g.rate < 80 ? 'down' : ''}>{g.rate.toFixed(1)}%</span> },
  { key: 'late', label: 'Shopped after due', get: g => g.late, num: true },
  { key: 'avg', label: 'Avg days vs due', get: g => (g.avgLate == null ? null : +g.avgLate.toFixed(1)), num: true },
  ...extra,
]

export function Projects() {
  const { filtered, filters } = useApp()
  const toggle = useToggle()
  if (!filtered.length) return <Empty />
  const g = groupBy(filtered, r => r.formName).sort((a, b) => b.total - a.total)
  const clients = toRows(countBy(filtered, r => client(r.formName)))
  const keys = [...new Set(filtered.map(r => r.status))]
  const months = byMonth(filtered, filters).map(m => m.name)
  const trend = months.map(m => ({ name: monthLabel(m), ...Object.fromEntries(g.slice(0, 6).map(p => [short(p.name, 28), filtered.filter(r => r.formName === p.name && r[filters.dateField]?.startsWith(m)).length])) }))
  const low = [...g].filter(x => x.total >= 3).sort((a, b) => a.rate - b.rate).slice(0, 10)
  return (
    <>
      <div className="grid g2">
        <ChartCard title="Project comparison" sub="Finalized vs excluded vs other" height={Math.max(240, g.length * 44)}>
          <ResponsiveContainer><BarChart data={g.map(x => ({ ...x, label: short(x.name, 24) }))} layout="vertical"><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" {...ax} /><YAxis type="category" dataKey="label" width={140} {...ax} /><Tooltip content={<ChartTip />} /><Legend /><Bar dataKey="finalized" name="Finalized" fill="#d1a63a" /><Bar dataKey="excluded" name="Excluded" fill="#7f8fb0" /><Bar dataKey="other" name="Other" fill="#8a968f" /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Contribution by client" sub="Share of assignments (donut)">
          <ResponsiveContainer><PieChart><Pie data={clients} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2} label={e => `${(e.percent * 100).toFixed(0)}%`}>{clients.map((c, i) => <Cell key={c.name} fill={PALETTE[i]} />)}</Pie><Tooltip content={<ChartTip />} /><Legend /></PieChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Project volume" sub="Assignments per project" height={Math.max(240, g.length * 44)}>
          <ResponsiveContainer><BarChart data={g.map(x => ({ label: short(x.name, 28), value: x.total }))} layout="vertical" margin={{ right: 28 }}><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" {...ax} /><YAxis type="category" dataKey="label" width={170} {...ax} /><Tooltip content={<ChartTip />} /><Bar dataKey="value" name="Assignments" radius={[0, 6, 6, 0]}>{g.map((x, i) => <Cell key={x.name} fill={PALETTE[i % PALETTE.length]} />)}<LabelList dataKey="value" position="right" fontSize={11} /></Bar></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Monthly performance by project" sub="Top 6 projects">
          <ResponsiveContainer><LineChart data={trend}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Legend />{g.slice(0, 6).map((p, i) => <Line key={p.name} type="monotone" dataKey={short(p.name, 28)} stroke={PALETTE[i]} strokeWidth={2.5} />)}</LineChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Status mix per project" sub="Stacked, click a bar segment to filter status" className="span2" height={Math.max(220, g.length * 40)}>
          <ResponsiveContainer><BarChart data={g.map(x => ({ label: short(x.name, 26), ...Object.fromEntries(keys.map(k => [k, filtered.filter(r => r.formName === x.name && r.status === k).length])) }))} layout="vertical"><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" {...ax} /><YAxis type="category" dataKey="label" width={160} {...ax} /><Tooltip content={<ChartTip />} /><Legend />{keys.map((k, i) => <Bar key={k} dataKey={k} stackId="s" fill={statusColor(k, i)} cursor="pointer" onClick={() => toggle('statuses', k)} />)}</BarChart></ResponsiveContainer>
        </ChartCard>
      </div>
      <div className="grid g2">
        <Card title="Top 10 projects by volume"><DataTable rows={g.slice(0, 10)} cols={[{ key: 'n', label: 'Project', get: x => x.name }, { key: 't', label: 'Assignments', get: x => x.total, num: true }]} rowKey={x => x.name} search={false} pageSize={10} /></Card>
        <Card title="Lowest completion rate" sub="Projects with ≥3 shops"><DataTable rows={low} cols={[{ key: 'n', label: 'Project', get: x => x.name }, { key: 'r', label: 'Completion %', get: x => rate(x), num: true, render: x => `${x.rate.toFixed(1)}%` }, { key: 't', label: 'Shops', get: x => x.total, num: true }]} rowKey={x => x.name} search={false} pageSize={10} /></Card>
      </div>
      <Card title="Project performance table"><DataTable rows={g} cols={groupCols('Project', [{ key: 'sh', label: 'Shoppers', get: x => x.shoppers, num: true }])} rowKey={x => x.name} /></Card>
    </>
  )
}
export function Shoppers() {
  const { filtered, filters } = useApp()
  const toggle = useToggle()
  if (!filtered.length) return <Empty />
  const g = groupBy(filtered, r => r.shopper)
  const top = [...g].sort((a, b) => b.finalized - a.finalized).slice(0, 10)
  const bottom = [...g].filter(x => x.total >= 3).sort((a, b) => a.rate - b.rate || b.total - a.total).slice(0, 10)
  const buckets = [['1', 1, 1], ['2–5', 2, 5], ['6–10', 6, 10], ['11–20', 11, 20], ['21–50', 21, 50], ['51+', 51, 1e9]] as const
  const dist = buckets.map(([name, lo, hi]) => ({ name, shoppers: g.filter(x => x.total >= lo && x.total <= hi).length }))
  const projs = [...new Set(filtered.map(r => r.formName))]
  const contrib = top.slice(0, 8).map(s => ({ name: s.name, ...Object.fromEntries(projs.map(p => [p, filtered.filter(r => r.shopper === s.name && r.formName === p).length])) }))
  const months = byMonth(filtered, filters).map(m => m.name)
  const monthly = months.map(m => ({ name: monthLabel(m), ...Object.fromEntries(top.slice(0, 5).map(s => [s.name, filtered.filter(r => r.shopper === s.name && r[filters.dateField]?.startsWith(m)).length])) }))
  return (
    <>
      <div className="grid g2">
        <ChartCard title="Top 10 shoppers" sub="By finalized assignments · click to filter" height={340}>
          <ResponsiveContainer><BarChart data={top} layout="vertical"><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" {...ax} /><YAxis type="category" dataKey="name" width={110} {...ax} /><Tooltip content={<ChartTip />} /><Bar dataKey="finalized" name="Finalized" fill="#2b3a5c" radius={[0, 6, 6, 0]} cursor="pointer" onClick={d => toggle('shoppers', (d as unknown as { name: string }).name)} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Bottom 10 by completion rate" sub="Shoppers with ≥3 shops" height={340}>
          <ResponsiveContainer><BarChart data={bottom.map(x => ({ ...x, r: rate(x) }))} layout="vertical"><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" domain={[0, 100]} unit="%" {...ax} /><YAxis type="category" dataKey="name" width={110} {...ax} /><Tooltip content={<ChartTip unit="%" />} /><Bar dataKey="r" name="Completion" fill="#a1422b" radius={[0, 6, 6, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Workload distribution" sub="How many shoppers handle N shops">
          <ResponsiveContainer><BarChart data={dist}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} allowDecimals={false} /><Tooltip content={<ChartTip />} /><Bar dataKey="shoppers" name="Shoppers" fill="#d1a63a" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Monthly performance – top 5 shoppers">
          <ResponsiveContainer><BarChart data={monthly}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Legend />{top.slice(0, 5).map((s, i) => <Bar key={s.name} dataKey={s.name} fill={PALETTE[i]} radius={[4, 4, 0, 0]} />)}</BarChart></ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Project-wise shopper contribution" sub="Top 8 shoppers" className="span2" height={320}>
          <ResponsiveContainer><BarChart data={contrib}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Legend formatter={v => short(String(v), 30)} />{projs.map((p, i) => <Bar key={p} dataKey={p} stackId="a" fill={PALETTE[i % PALETTE.length]} />)}</BarChart></ResponsiveContainer>
        </ChartCard>
      </div>
      <Card title="Shopper performance table"><DataTable rows={g.sort((a, b) => b.total - a.total)} cols={groupCols('Shopper', [{ key: 'pr', label: 'Projects', get: x => x.projects, num: true }])} rowKey={x => x.name} /></Card>
    </>
  )
}

export function Time() {
  const { filtered, filters } = useApp()
  if (!filtered.length) return <Empty />
  const wkOf = (r: (typeof filtered)[number]) => { const d = r[filters.dateField]; return d ? weekStart(d) : null }
  const wk = byWeek(filtered, filters).map(x => ({ name: x.name.slice(5), Assignments: x.value, Finalized: filtered.filter(r => isFinal(r) && wkOf(r) === x.name).length }))
  const monthly = byMonth(filtered, filters)
  const weeks = byWeek(filtered, filters).map(x => x.name)
  const heat = weeks.map(w => ({ w, cells: [0, 1, 2, 3, 4, 5, 6].map(i => filtered.filter(r => { const d = r[filters.dateField]; return !!d && weekday(d) === i && wkOf(r) === w }).length) }))
  const max = Math.max(1, ...heat.flatMap(h => h.cells))
  return (
    <>
      <div className="grid g2">
        <ChartCard title="Weekly workload" sub="Assignments vs finalized per week (week starting)"><ResponsiveContainer><LineChart data={wk}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Legend /><Line dataKey="Assignments" stroke="#b5871a" strokeWidth={3} /><Line dataKey="Finalized" stroke="#d1a63a" strokeWidth={3} /></LineChart></ResponsiveContainer></ChartCard>
        <ChartCard title="Monthly workload"><ResponsiveContainer><BarChart data={monthly.map(m => ({ name: monthLabel(m.name), Assignments: m.value }))}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} /><Tooltip content={<ChartTip />} /><Bar dataKey="Assignments" fill="#3d4a6b" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></ChartCard>
      </div>
      <Card title="Workload heatmap" sub="Weeks × weekday, by selected date field">
        <div className="heat"><div className="hrow head"><span />{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <b key={d}>{d}</b>)}</div>
          {heat.map(h => <div className="hrow" key={h.w}><span>{h.w.slice(5)}</span>{h.cells.map((c, i) => <b key={i} title={`${h.w} +${i}d: ${c}`} style={{ background: `rgba(181,135,26,${c ? 0.12 + (c / max) * 0.88 : 0.04})`, color: c / max > 0.55 ? '#fff' : 'inherit' }}>{c || ''}</b>)}</div>)}</div>
      </Card>
    </>
  )
}
