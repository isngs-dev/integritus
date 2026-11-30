import { useMemo, useState } from 'react'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'
import { useApp } from '../store'
import { applyFilters, byWeek, client, statusSummary } from '../lib/analytics'
import { Empty } from '../components/ui'
import { formRows, latestForm, type FormListSpec } from '../lib/forms'
import { formOnlyRecs, shopFiltersActive } from '../lib/formonly'

export const projectLabel = (formName: string) => formName.split(':').slice(1).join(':').trim() || formName
const ALL = '__all__'

export default function Home() {
  const { all, scoped, filters, setFilters, setPage, setFormList } = useApp()
  const [pick, setPick] = useState<Record<string, string>>({})
  // cards react to every filter except the project filter itself
  const base = useMemo(() => applyFilters(all, { ...filters, projects: [] }), [all, filters])
  const clients = useMemo(() => {
    const m = new Map<string, Set<string>>()
    scoped.forEach(r => { const c = client(r.formName); (m.get(c) ?? m.set(c, new Set()).get(c)!).add(r.formName) })
    return [...m].map(([name, forms]) => ({ name, forms: [...forms].sort() })).sort((a, b) => base.filter(r => client(r.formName) === b.name).length - base.filter(r => client(r.formName) === a.name).length)
  }, [scoped, base])

  // shops that only exist as a submitted form still count towards a client's forms
  const only = useMemo(() => (shopFiltersActive(filters) ? [] : formOnlyRecs(all)), [all, filters])
  const withOnly = (rs: typeof base, forms: string[] | null) => [...rs, ...only.filter(r => (forms ? forms.includes(r.formName) : true))]
  const nForms = (rs: typeof base) => rs.filter(r => !r.demo && latestForm(r.shopId)).length
  const spec = (name: string, rs: typeof base): FormListSpec => ({ title: `${name} — forms`, sub: 'shops with a form', rows: formRows(rs, 'withForm') })
  const open = (forms: string[]) => { setFilters({ projects: forms }); setPage('overview') }
  if (!clients.length) return <Empty text="No data in this dataset scope." />
  const total = statusSummary(base)

  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>Choose a client to open its full analytics. Clients with more than one project have a dropdown to pick a single project or all of them.</p>
      <div className="proj-grid">
        <div className="pcard all" onClick={() => open([])}>
          <div className="pcard-h"><h3>All clients</h3><span className="muted">{clients.length} clients · {scoped.length ? new Set(scoped.map(r => r.formName)).size : 0} projects</span></div>
          <Stats s={total} forms={nForms(withOnly(base, null))} onForms={() => setFormList(spec('All clients', withOnly(base, null)))} />
          <button className="primary" onClick={e => { e.stopPropagation(); open([]) }}>View analytics →</button>
        </div>
        {clients.map(c => {
          const sel = pick[c.name] ?? ALL
          const forms = sel === ALL ? c.forms : [sel]
          const recs = base.filter(r => forms.includes(r.formName))
          const s = statusSummary(recs)
          const weeks = byWeek(recs, filters).map(w => ({ w: w.name, v: w.value }))
          return (
            <div className="pcard" key={c.name} onClick={() => open(forms)}>
              <div className="pcard-h">
                <h3>{c.name}</h3>
                <span className="muted">{c.forms.length > 1 ? `${c.forms.length} projects` : projectLabel(c.forms[0])}</span>
              </div>
              {c.forms.length > 1 && (
                <select value={sel} onClick={e => e.stopPropagation()} onChange={e => setPick(p => ({ ...p, [c.name]: e.target.value }))} aria-label={`${c.name} project`}>
                  <option value={ALL}>All projects ({base.filter(r => client(r.formName) === c.name).length})</option>
                  {c.forms.map(f => <option key={f} value={f}>{projectLabel(f)} ({base.filter(r => r.formName === f).length})</option>)}
                </select>
              )}
              <Stats s={s} forms={nForms(withOnly(recs, forms))} onForms={() => setFormList(spec(sel === ALL ? c.name : projectLabel(sel), withOnly(recs, forms)))} />
              <div className="pcard-spark">
                {weeks.length > 1 && <ResponsiveContainer><AreaChart data={weeks}><Area type="monotone" dataKey="v" stroke="#1e8e4e" fill="#8fd3a855" strokeWidth={2} dot={false} isAnimationActive={false} /></AreaChart></ResponsiveContainer>}
              </div>
              <button className="primary" onClick={e => { e.stopPropagation(); open(forms) }}>View analytics →</button>
            </div>
          )
        })}
      </div>
    </>
  )
}

function Stats({ s, forms, onForms }: { s: ReturnType<typeof statusSummary>; forms: number; onForms: () => void }) {
  return (
    <div className="pstats">
      <div><b>{s.total.toLocaleString()}</b><span>Assignments</span></div>
      <div><b>{s.finalized.toLocaleString()}</b><span>Finalized</span></div>
      <div><b>{s.excluded.toLocaleString()}</b><span>Excluded</span></div>
      <div className="clk" role="button" onClick={e => { e.stopPropagation(); onForms() }} title="Open these forms"><b>{forms.toLocaleString()}</b><span>Forms ↗</span></div>
      <div className="bar"><i style={{ width: `${s.rate}%` }} /><span>{s.rate.toFixed(1)}% completion</span></div>
    </div>
  )
}
