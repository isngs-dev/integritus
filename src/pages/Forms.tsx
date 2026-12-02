import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Tooltip, XAxis, YAxis, ResponsiveContainer } from 'recharts'
import { useApp } from '../store'
import { client } from '../lib/analytics'
import { FORMS, clientOfTitle, fmtPct, formRows, formsByShop, latestForm, scoreColor, type FormRec, type ListMode } from '../lib/forms'
import { monthLabel } from '../lib/dates'
import { Card, ChartCard, ChartTip, DataTable, Empty, Kpi, PALETTE, statusColor, type Col } from '../components/ui'
import { FormCell } from '../components/FormViewer'
import { short } from './Overview'
import type { Rec } from '../lib/types'

const ax = { stroke: 'var(--muted)', fontSize: 11, tickLine: false }
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
interface Row { r: Rec; f?: FormRec; n: number }

export default function Forms() {
  const { filtered, all, setOpenForm, setFormList } = useApp()
  const [proj, setProj] = useState('')
  const projects = useMemo(() => { const m = new Map<string, number>(); filtered.forEach(r => m.set(r.formName, (m.get(r.formName) ?? 0) + 1)); return [...m].sort((a, b) => a[0].localeCompare(b[0])) }, [filtered])
  const pr = projects.some(([n]) => n === proj) ? proj : ''
  const recs = useMemo(() => (pr ? filtered.filter(r => r.formName === pr) : filtered), [filtered, pr])
  const list = (mode: ListMode, title: string, sub: string) => () => setFormList({ title, sub, rows: formRows(recs, mode) })
  const [show, setShow] = useState<'all' | 'with' | 'without' | 'notin'>('all')
  const [band, setBand] = useState<'' | 'low' | 'mid' | 'high'>('')
  const [status, setStatus] = useState('')
  const rows = useMemo<Row[]>(() => recs.map(r => {
    const f = r.demo ? undefined : latestForm(r.shopId)
    return { r, f, n: f ? formsByShop.get(r.shopId)!.length : 0 }
  }), [recs])
  const sheetRows = rows.filter(x => x.r.source !== 'forms')
  const withForm = rows.filter(x => x.f)
  const scored = withForm.filter(x => x.f!.pct != null)
  const pcts = scored.map(x => x.f!.pct as number)
  const mean = avg(pcts)
  const files = withForm.reduce((a, x) => a + x.n, 0)

  const byProject = useMemo(() => {
    const m = new Map<string, number[]>()
    scored.forEach(x => (m.get(x.r.formName) ?? m.set(x.r.formName, []).get(x.r.formName)!).push(x.f!.pct as number))
    return [...m].map(([name, v]) => ({ name, label: short(name, 26), value: +(avg(v) ?? 0).toFixed(1), forms: v.length })).sort((a, b) => b.value - a.value)
  }, [scored])
  const dist = useMemo(() => {
    const bins = [['< 50%', 0, 50], ['50–59%', 50, 60], ['60–69%', 60, 70], ['70–79%', 70, 80], ['80–89%', 80, 90], ['90–99%', 90, 100], ['100%', 100, 101]] as const
    return bins.map(([name, lo, hi]) => ({ name, value: pcts.filter(p => p >= lo && p < hi).length, color: scoreColor(lo + 1) }))
  }, [pcts])
  const sections = useMemo(() => {
    const m = new Map<string, number[]>()
    withForm.forEach(x => x.f!.sections.forEach(s => { if (s.p != null) { const k = `${clientOfTitle(x.f!.title)} · ${s.n}`; (m.get(k) ?? m.set(k, []).get(k)!).push(s.p) } }))
    return [...m].map(([name, v]) => ({ name, label: short(name, 38), value: +(avg(v) ?? 0).toFixed(1), forms: v.length })).sort((a, b) => b.value - a.value)
  }, [withForm])
  const monthly = useMemo(() => {
    const m = new Map<string, number[]>()
    scored.forEach(x => { const d = x.f!.shopDate ?? x.r.shopDate; if (d) (m.get(d.slice(0, 7)) ?? m.set(d.slice(0, 7), []).get(d.slice(0, 7))!).push(x.f!.pct as number) })
    return [...m].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({ name: monthLabel(k), value: +(avg(v) ?? 0).toFixed(1), forms: v.length }))
  }, [scored])
  const shoppers = useMemo(() => {
    const m = new Map<string, number[]>()
    scored.forEach(x => (m.get(x.r.shopper) ?? m.set(x.r.shopper, []).get(x.r.shopper)!).push(x.f!.pct as number))
    return [...m].filter(([, v]) => v.length >= 3).map(([name, v]) => ({ name, label: short(name, 22), value: +(avg(v) ?? 0).toFixed(1), forms: v.length })).sort((a, b) => b.value - a.value)
  }, [scored])

  const known = useMemo(() => new Set(all.filter(r => !r.demo).map(r => r.shopId)), [all])
  // forms of shops that have no row in the assignment sheet are listed in the same table, marked "Not in sheet"
  const orphanRows = useMemo<Row[]>(() => [...formsByShop.entries()].filter(([id]) => !known.has(id)).map(([id, v]) => v[v.length - 1]).filter(f => !pr || f.title === pr).map(f => ({
    r: { key: `form-${f.id}`, shopId: f.shopId, dueDate: f.dueDate, shopDate: f.shopDate, formName: f.title, shopCode: '', shopName: '', state: '', country: 'US', shopper: f.shopper, status: 'Not in sheet', source: 'forms', demo: false },
    f, n: 1,
  })), [known, pr])

  if (!filtered.length) return <Empty />
  const tableRows = [...rows, ...orphanRows]
  const inBand = (p: number | null | undefined, b: string) => p != null && (b === 'low' ? p < 70 : b === 'mid' ? p >= 70 && p < 90 : p >= 90)
  const statuses = [...tableRows.reduce((m, x) => m.set(x.r.status, (m.get(x.r.status) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1])
  const bandCount = (b: string) => tableRows.filter(x => inBand(x.f?.pct, b)).length
  const shown = tableRows.filter(x => (show === 'with' ? x.f : show === 'without' ? !x.f : show === 'notin' ? x.r.source === 'forms' : true)).filter(x => !band || inBand(x.f?.pct, band)).filter(x => !status || x.r.status === status)
  const cols: Col<Row>[] = [
    { key: 'id', label: 'Shop ID', get: x => x.r.shopId },
    { key: 'proj', label: 'Project / Form', get: x => x.r.formName, head: (
      <select value={pr} onChange={e => setProj(e.target.value)} title="Choose a project: the whole page changes with it">
        <option value="">All projects ({filtered.length})</option>
        {projects.map(([n, c]) => <option key={n} value={n}>{n} ({c})</option>)}
      </select>
    ) },
    { key: 'shop', label: 'Shop', get: x => `${x.r.shopCode} ${x.r.shopName}`.trim() },
    { key: 'st', label: 'State', get: x => x.r.state },
    { key: 'shopper', label: 'Shopper', get: x => x.r.shopper },
    { key: 'status', label: 'Status', get: x => x.r.status, render: x => <span className="badge" style={{ background: statusColor(x.r.status) + '22', color: statusColor(x.r.status) }}>{x.r.status}</span>,
      head: (
        <select value={status} onChange={e => setStatus(e.target.value)} title="Filter by status">
          <option value="">All statuses</option>
          {statuses.map(([n, c]) => <option key={n} value={n}>{n} · {c}</option>)}
        </select>
      ) },
    { key: 'score', label: 'Form score', get: x => x.f?.pct ?? null, num: true, render: x => (x.f ? <b style={{ color: scoreColor(x.f.pct) }}>{fmtPct(x.f.pct)}</b> : <span className="na">-</span>),
      head: (
        <select value={band} onChange={e => setBand(e.target.value as typeof band)} title="Filter the forms by score">
          <option value="">All scores</option>
          <option value="low">Lowest (below 70%) · {bandCount('low')}</option>
          <option value="mid">Medium (70–89%) · {bandCount('mid')}</option>
          <option value="high">Highest (90%+) · {bandCount('high')}</option>
        </select>
      ) },
  ]
  return (
    <>
      <div className="kpis">
        <Kpi label="Total assignments" value={rows.length.toLocaleString()} icon="▤" onClick={list("assignments", "Total assignments", "assignments")} />
        <Kpi label="Forms (Form 2)" value={withForm.length.toLocaleString()} icon="❏" color="#3aa66a" onClick={list("withForm", "Forms", "forms")} />
        <Kpi label="Average form score" value={mean == null ? '-' : mean.toFixed(1) + '%'} icon="%" color="#1e8e4e" note={`${scored.length} scored forms · tap →`} onClick={list("scored", "Scored forms (highest first)", "scored forms")} />
        <Kpi label="Scored 90% or more" value={pcts.filter(p => p >= 90).length.toLocaleString()} icon="✓" color="#3aa66a" note="strong forms · tap →" onClick={list("high", "Forms scored 90% or more", "forms")} />
        <Kpi label="Scored below 70%" value={pcts.filter(p => p < 70).length.toLocaleString()} icon="⚠" color="#a1422b" note="needs attention · tap →" onClick={list("low", "Forms scored below 70% (lowest first)", "forms")} />
      </div>

      {withForm.length === 0 ? <Card><Empty text="No form PDFs are linked to the assignments in the current filters." /></Card> : (
        <div className="grid g2">
          <ChartCard title="Average form score by project" sub="Latest form of each assignment" height={Math.max(220, byProject.length * 52)}>
            <ResponsiveContainer><BarChart data={byProject} layout="vertical" margin={{ right: 40 }}><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" domain={[0, 100]} {...ax} /><YAxis type="category" dataKey="label" width={170} {...ax} /><Tooltip content={<ChartTip unit="%" />} /><Bar dataKey="value" name="Avg score" radius={[0, 6, 6, 0]} label={{ position: 'right', fontSize: 11, formatter: (v: number) => v + '%' }}>{byProject.map((p, i) => <Cell key={p.name} fill={PALETTE[i % PALETTE.length]} />)}</Bar></BarChart></ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Score distribution" sub="Number of forms per score band">
            <ResponsiveContainer><BarChart data={dist}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis {...ax} allowDecimals={false} /><Tooltip content={<ChartTip />} /><Bar dataKey="value" name="Forms" radius={[6, 6, 0, 0]}>{dist.map(d => <Cell key={d.name} fill={d.color} />)}</Bar></BarChart></ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Average score by form section" sub="Only sections that carry points" height={Math.max(240, sections.length * 38)} className="span2">
            <ResponsiveContainer><BarChart data={sections} layout="vertical" margin={{ right: 40 }}><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" domain={[0, 100]} {...ax} /><YAxis type="category" dataKey="label" width={250} {...ax} /><Tooltip content={<ChartTip unit="%" />} /><Bar dataKey="value" name="Avg section score" radius={[0, 6, 6, 0]} label={{ position: 'right', fontSize: 11, formatter: (v: number) => v + '%' }}>{sections.map(s => <Cell key={s.name} fill={scoreColor(s.value)} />)}</Bar></BarChart></ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Average score by month" sub="By shop date">
            <ResponsiveContainer><LineChart data={monthly}><CartesianGrid stroke="var(--line)" vertical={false} /><XAxis dataKey="name" {...ax} /><YAxis domain={[0, 100]} {...ax} /><Tooltip content={<ChartTip unit="%" />} /><Line type="monotone" dataKey="value" name="Avg score" stroke="#1e8e4e" strokeWidth={3} dot={{ r: 4 }} /></LineChart></ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Average score by shopper" sub="Shoppers with 3+ scored forms" height={Math.max(240, Math.min(shoppers.length, 12) * 30)}>
            {shoppers.length ? <ResponsiveContainer><BarChart data={shoppers.slice(0, 12)} layout="vertical" margin={{ right: 40 }}><CartesianGrid stroke="var(--line)" horizontal={false} /><XAxis type="number" domain={[0, 100]} {...ax} /><YAxis type="category" dataKey="label" width={130} {...ax} /><Tooltip content={<ChartTip unit="%" />} /><Bar dataKey="value" name="Avg score" fill="#8b5e3c" radius={[0, 6, 6, 0]} label={{ position: 'right', fontSize: 11, formatter: (v: number) => v + '%' }} /></BarChart></ResponsiveContainer> : <Empty text="No shopper has 3+ scored forms here." />}
          </ChartCard>
        </div>
      )}

      <Card title="Forms"
        right={<div className="seg">{([['all', `All (${tableRows.length})`], ['with', `With form (${withForm.length + orphanRows.length})`], ['without', `Without form (${rows.length - withForm.length})`], ['notin', `Not in sheet (${orphanRows.length})`]] as const).map(([k, l]) => <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{l}</button>)}</div>}>
        <DataTable key={band + status} rows={shown} cols={cols} rowKey={x => x.r.key} pageSize={20} initialSort={{ k: 'score', dir: band === 'high' ? -1 : 1 }} onRowClick={x => x.f && setOpenForm(x.r.shopId)} />
      </Card>
    </>
  )
}
