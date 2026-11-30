import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Tooltip, XAxis, YAxis, ResponsiveContainer } from 'recharts'
import { useApp } from '../store'
import { client } from '../lib/analytics'
import { withFormOnly } from '../lib/formonly'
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
  const { filtered, all, filters, setOpenForm, setFormList } = useApp()
  // the sheet's assignments plus the shops that only exist as submitted forms (status "Not in sheet")
  const recs = useMemo(() => withFormOnly(filtered, all, filters), [filtered, all, filters])
  const list = (mode: ListMode, title: string, sub: string) => () => setFormList({ title, sub, rows: formRows(recs, mode) })
  const [show, setShow] = useState<'all' | 'with' | 'without'>('all')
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
  const lowest = [...scored].sort((a, b) => (a.f!.pct as number) - (b.f!.pct as number)).slice(0, 10)

  const known = useMemo(() => new Set(all.filter(r => !r.demo).map(r => r.shopId)), [all])
  const orphans = useMemo(() => [...formsByShop.entries()].filter(([id]) => !known.has(id)).map(([id, v]) => v[v.length - 1]), [known])

  if (!filtered.length) return <Empty />
  const shown = rows.filter(x => (show === 'with' ? x.f : show === 'without' ? !x.f : true))
  const cols: Col<Row>[] = [
    { key: 'id', label: 'Shop ID', get: x => x.r.shopId },
    { key: 'proj', label: 'Project / Form', get: x => x.r.formName },
    { key: 'shop', label: 'Shop', get: x => `${x.r.shopCode} ${x.r.shopName}`.trim() },
    { key: 'st', label: 'State', get: x => x.r.state },
    { key: 'shopper', label: 'Shopper', get: x => x.r.shopper },
    { key: 'status', label: 'Status', get: x => x.r.status, render: x => <span className="badge" style={{ background: statusColor(x.r.status) + '22', color: statusColor(x.r.status) }}>{x.r.status}</span> },
    { key: 'score', label: 'Form score', get: x => x.f?.pct ?? null, num: true, render: x => (x.f ? <b style={{ color: scoreColor(x.f.pct) }}>{fmtPct(x.f.pct)}</b> : <span className="na">-</span>) },
    { key: 'forms', label: 'Form', get: x => x.n || null, num: true, render: x => <FormCell shopId={x.r.shopId} /> },
  ]
  return (
    <>
      <div className="kpis">
        <Kpi label="Total assignments" value={sheetRows.length.toLocaleString()} icon="▤" note="Tap: all assignments & forms →" onClick={() => setFormList({ title: 'Total assignments', sub: 'assignments', rows: formRows(filtered, 'assignments') })} />
        <Kpi label="Total forms" value={withForm.length.toLocaleString()} icon="❏" color="#1e8e4e" note={`${withForm.length - sheetRows.filter(x => x.f).length ? `incl. ${withForm.length - sheetRows.filter(x => x.f).length} not in the sheet · ` : ''}tap to open →`} onClick={list("withForm", "All forms", "shops with a form")} />
        <Kpi label="Assignments with a form" value={sheetRows.filter(x => x.f).length.toLocaleString()} icon="✔" color="#3aa66a" note={`${sheetRows.length ? ((sheetRows.filter(x => x.f).length / sheetRows.length) * 100).toFixed(1) : 0}% of the sheet's assignments`} onClick={() => setFormList({ title: 'Assignments with a form', sub: 'assignments with a form', rows: formRows(filtered, 'withForm') })} />
        <Kpi label="Form files" value={files.toLocaleString()} icon="⎘" color="#8b5e3c" note="all versions · tap →" onClick={list("files", "All form files", "form files")} />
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

      {lowest.length > 0 && (
        <Card title="Lowest-scoring forms" sub="Latest form per assignment — click a form to open it">
          <DataTable rows={lowest} cols={cols} rowKey={x => x.r.key} search={false} pageSize={10} />
        </Card>
      )}

      <Card title="All assignments & their forms" sub="Every assignment in the current filters plus the forms that are not in the sheet, with the form score and the form pages"
        right={<div className="seg">{([['all', `All (${rows.length})`], ['with', `With form (${withForm.length})`], ['without', `Without form (${rows.length - withForm.length})`]] as const).map(([k, l]) => <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{l}</button>)}</div>}>
        <DataTable rows={shown} cols={cols} rowKey={x => x.r.key} pageSize={20} />
      </Card>

      {orphans.length > 0 && (
        <Card title="Forms not found in the assignment sheet" sub={`${orphans.length} shop IDs have forms but no row in the Jul–Sep inventory report · they are counted in the totals and analytics`}>
          <DataTable rows={orphans} rowKey={f => f.id} search={false} pageSize={10}
            cols={[
              { key: 'id', label: 'Shop ID', get: f => f.shopId },
              { key: 't', label: 'Form', get: f => f.title },
              { key: 'sh', label: 'Shopper', get: f => f.shopper },
              { key: 'sc', label: 'Score', get: f => f.pct, num: true, render: f => <b style={{ color: scoreColor(f.pct) }}>{fmtPct(f.pct)}</b> },
              { key: 'o', label: 'Form', get: f => f.id, render: f => <button className="ghost sm" onClick={() => setOpenForm(f.shopId)}>Open ↗</button> },
            ]} />
        </Card>
      )}
      <p className="hint">{FORMS.length} form files loaded · {formsByShop.size} shops · client in project name: {[...new Set(filtered.map(r => client(r.formName)))].join(', ')}</p>
    </>
  )
}
