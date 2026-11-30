import { Fragment, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useApp } from '../store'
import { withFormOnly } from '../lib/formonly'
import { fmtDate } from '../lib/dates'
import { fmtPct } from '../lib/forms'
import { STATE_NAMES, bandInk } from '../lib/speedway'
import { avgMileage, buildUEvals, overallRow, sectionRows, uAvg, uRows, uSummarize, uWith, type Survey, type UEv, type UQ, type UStat } from '../lib/usls'
import { Gauge, Ring, StateMap, RecentEvals } from '../components/DragonParts'
import { Card, DataTable, Empty, Kpi, type Col } from '../components/ui'

const OPT = ['#1e8e4e', '#8b5e3c', '#8fd3a8', '#c19a6b', '#3aa66a', '#5c3d24', '#14532d', '#8a968f', '#cdebd8', '#3d2a18', '#6fc08c']
const optColor = (label: string, i: number) => (label === 'Yes' ? '#1e8e4e' : label === 'No' ? '#8b5e3c' : label === 'N/A' ? '#cdebd8' : OPT[i % OPT.length])
const plain = (s: string) => s.replace(/^\d+[A-D]?\.\s*/, '')
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const ym = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })

function OptList({ st, onPick }: { st: UStat; onPick: (idx: number) => void }) {
  return (
    <div className="dv-opts">
      {st.opts.map((o, i) => (
        <button key={o.idx} className="dv-opt" disabled={!o.n} onClick={() => onPick(o.idx)} title={o.n ? `Open the ${o.n} forms` : ''}>
          <i style={{ background: optColor(o.label, i) }} /><span title={o.label}>{o.label}</span><b>{o.n}</b><em>{o.pct.toFixed(1)}%</em>
          <u style={{ width: `${o.pct}%`, background: optColor(o.label, i) }} />
        </button>
      ))}
    </div>
  )
}

function UCard({ st, onPick }: { st: UStat; onPick: (q: UQ, idx: number) => void }) {
  const { q } = st
  const small = q.opts.length <= 4
  const yn = q.kind === 'yn' || q.kind === 'yna'
  return (
    <Card title={q.label} sub={`${q.section} · ${st.answered.toLocaleString()} answers${st.score != null ? ` · question score ${st.score.toFixed(1)}%` : ''}`} className="dv-q">
      {!st.answered ? <p className="muted">No answers recorded.</p> : (
        <>
          {yn && st.yesPct != null && (
            <div className="du-yn" title="Yes vs No, N/A left out">
              <div className="du-yn-bar"><i style={{ width: `${st.yesPct}%` }} /></div>
              <div className="du-yn-t"><b>{st.yesPct.toFixed(1)}% Yes</b><span>{(100 - st.yesPct).toFixed(1)}% No</span></div>
            </div>
          )}
          {q.id === 'q20' && st.mean != null && <div className="dv-nums"><div><span>Average rating</span><b>{st.mean.toFixed(1)} / 10</b></div></div>}
          {q.id === 'q20' ? (
            <div style={{ height: 170 }}>
              <ResponsiveContainer><BarChart data={st.opts.map(o => ({ name: o.label, value: o.n }))} margin={{ top: 14, right: 6, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="name" stroke="var(--muted)" fontSize={11} tickLine={false} />
                <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} allowDecimals={false} />
                <Tooltip cursor={{ fill: 'var(--bg)' }} formatter={(v: number) => [`${v} evaluations`, 'Rating']} />
                <Bar dataKey="value" fill="#1e8e4e" radius={[5, 5, 0, 0]}><LabelList dataKey="value" position="top" fontSize={10} fill="var(--muted)" /></Bar>
              </BarChart></ResponsiveContainer>
            </div>
          ) : small ? (
            <div className="dv-qbody">
              <div className="dv-pie">
                <ResponsiveContainer><PieChart>
                  <Pie data={st.opts.filter(o => o.n)} dataKey="n" nameKey="label" innerRadius="52%" outerRadius="92%" paddingAngle={1} stroke="var(--card)" isAnimationActive={false}>
                    {st.opts.filter(o => o.n).map(o => <Cell key={o.idx} fill={optColor(o.label, o.idx)} />)}
                  </Pie>
                  <Tooltip formatter={(v: number, n: string) => [`${v} (${((v / st.answered) * 100).toFixed(1)}%)`, n]} />
                </PieChart></ResponsiveContainer>
              </div>
              <OptList st={st} onPick={i => onPick(q, i)} />
            </div>
          ) : <OptList st={st} onPick={i => onPick(q, i)} />}
          {q.kind === 'multi' && <p className="hint">Several answers can be ticked, so percentages can add up to more than 100%.</p>}
        </>
      )}
    </Card>
  )
}

/** Dragon View for one survey form (US LawShield Partner Survey, Yale Vehicle Inspection Audit, …). */
export default function DragonSurvey({ sv }: { sv: Survey }) {
  const { filtered, all, filters, setFormList, setOpenForm } = useApp()
  const base = useMemo(() => buildUEvals(withFormOnly(filtered, all, filters), sv), [filtered, all, filters, sv])
  const [sel, setSel] = useState('')
  const shoppers = useMemo(() => {
    const m = new Map<string, number>()
    base.forEach(e => m.set(e.rec.shopper || '-', (m.get(e.rec.shopper || '-') ?? 0) + 1))
    return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [base])
  const who = sel && shoppers.some(([n]) => n === sel) ? sel : ''
  const evs = useMemo(() => (who ? base.filter(e => (e.rec.shopper || '-') === who) : base), [base, who])
  const stats = useMemo(() => sv.qs.map(q => uSummarize(evs, q)), [evs, sv])
  const coStats = useMemo(() => (who ? sv.qs.map(q => uSummarize(base, q)) : stats), [who, base, stats, sv])
  const st = (id: string) => stats.find(s => s.q.id === id)!
  const openList = (title: string, list: UEv[]) => setFormList({ title, sub: 'evaluations', rows: uRows(list) })
  const pick = (q: UQ, idx: number) => openList(`${plain(q.label)} — ${q.opts[idx]}`, uWith(evs, q, idx))

  const mine = uAvg(evs), company = uAvg(base)
  const dated = evs.filter(e => e.ts != null)
  const range = dated.length ? `${fmtDate(new Date(Math.min(...dated.map(e => e.ts as number))).toISOString().slice(0, 10))} – ${fmtDate(new Date(Math.max(...dated.map(e => e.ts as number))).toISOString().slice(0, 10))}` : '-'
  const shopsCnt = new Set(evs.map(e => e.rec.shopId)).size, shoppersCnt = new Set(evs.map(e => e.rec.shopper)).size
  const statesCnt = new Set(evs.map(e => e.state).filter(Boolean)).size

  // sectional scorecard: whole selection, latest month vs previous month, and the company
  const months = useMemo(() => [...new Set(evs.map(e => e.month).filter((m): m is string => !!m))].sort(), [evs])
  const lastM = months[months.length - 1], prevM = months[months.length - 2]
  const secAll = useMemo(() => sectionRows(evs, sv), [evs, sv])
  const secCo = useMemo(() => sectionRows(base, sv), [base, sv])
  const secLast = useMemo(() => sectionRows(evs.filter(e => e.month === lastM), sv), [evs, lastM, sv])
  const secPrev = useMemo(() => sectionRows(evs.filter(e => e.month === prevM), sv), [evs, prevM, sv])
  const ovAll = useMemo(() => overallRow(evs), [evs])
  const ovCo = useMemo(() => overallRow(base), [base])
  const ovLast = useMemo(() => overallRow(evs.filter(e => e.month === lastM)), [evs, lastM])
  const ovPrev = useMemo(() => overallRow(evs.filter(e => e.month === prevM)), [evs, prevM])
  const secRows = [{ name: 'Overall', all: ovAll, co: ovCo, last: ovLast, prev: ovPrev, overall: true }, ...secAll.map((r, i) => ({ name: r.name, all: r, co: secCo[i], last: secLast[i], prev: secPrev[i], overall: false }))]

  // yes / no overview of every Yes-No question
  const ynData = useMemo(() => stats.filter(s => (s.q.kind === 'yn' || s.q.kind === 'yna') && s.answered).map(s => ({
    id: s.q.id, name: clip(plain(s.q.label), 58), full: s.q.label, yes: +s.opts[0].pct.toFixed(1), no: +s.opts[1].pct.toFixed(1), na: +(s.opts[2]?.pct ?? 0).toFixed(1), yesRate: s.yesPct ?? 0, n: s.answered,
  })).sort((a, b) => b.yesRate - a.yesRate), [stats])

  const nameOf = (e: UEv) => e.u.biz ?? (sv.key === 'yale' ? e.rec.shopCode || e.rec.shopName : e.rec.shopName)
  const recentItems = useMemo(() => evs.map(e => ({ key: e.rec.key, shopId: e.rec.shopId, score: e.score, ts: e.ts, state: e.state, title: `${nameOf(e)}${e.u.city ? ` · ${e.u.city}` : ''}, ${e.state}`, sub: `${e.rec.shopper} · ${fmtDate(e.date)}` })), [evs])
  const tiers = useMemo(() => {
    const T = [{ label: 'Below 50%', lo: -1, hi: 50, color: '#cdebd8' }, { label: '50 – 69%', lo: 50, hi: 70, color: '#8fd3a8' }, { label: '70 – 89%', lo: 70, hi: 90, color: '#3aa66a' }, { label: '90 – 100%', lo: 90, hi: 101, color: '#14532d' }]
    return T.map(t => ({ ...t, list: evs.filter(e => e.score != null && e.score >= t.lo && e.score < t.hi) }))
  }, [evs])

  if (!base.length) return <Empty text={`No ${sv.client} evaluations in the current filters. Clear the Project filter (or pick ${sv.client}) to see this view.`} />

  const sections = [...(sv.qs.some(q => q.section === 'General Information') ? ['General Information'] : []), ...sv.sections]
  const top = (id: string) => { const s = st(id); const o = s.opts.slice().sort((a, b) => b.n - a.n); return o[0]?.n ? o.slice(0, 2).map(x => `${x.label} (${x.pct.toFixed(0)}%)`).join(', ') : '-' }
  const kpiOf = (k: (typeof sv.kpis)[number]) => {
    const s = st(k.qid), mean = k.meanQid ? st(k.meanQid).mean : null
    if (k.kind === 'first') return { value: s.answered ? `${s.opts[0].pct.toFixed(1)}%` : '-', note: mean != null ? `avg recommend ${mean.toFixed(1)} / 10 · tap →` : 'tap →', idx: 0 }
    const v = s.yesPct == null ? null : k.kind === 'yes' ? s.yesPct : 100 - s.yesPct
    return { value: v == null ? '-' : `${v.toFixed(1)}%`, note: `${s.opts[0].n} Yes · ${s.opts[1].n} No · tap →`, idx: k.kind === 'yes' ? 0 : 1 }
  }
  const cols: Col<UEv>[] = [
    { key: 'id', label: 'Shop ID', get: e => e.rec.shopId },
    { key: 'biz', label: sv.key === 'usls' ? 'Partner business' : 'Location / team', get: e => nameOf(e) },
    { key: 'loc', label: 'City, State', get: e => [e.u.city, e.state].filter(Boolean).join(', ') || null },
    { key: 'shopper', label: 'Shopper', get: e => e.rec.shopper },
    { key: 'date', label: 'Shop date', get: e => e.date, render: e => fmtDate(e.date) },
    { key: 'score', label: 'Score', num: true, get: e => e.score, render: e => <b style={{ color: bandInk(e.score) }}>{fmtPct(e.score)}</b> },
    ...sv.kpis.filter(k => k.kind !== 'first').slice(0, 4).map(k => ({ key: k.qid, label: k.label, get: (e: UEv) => { const q = sv.qs.find(x => x.id === k.qid)!; return e.u.a[k.qid]?.length ? q.opts[e.u.a[k.qid][0]] : null } } as Col<UEv>)),
  ]
  const delta = (a: number | null, b: number | null) => (a == null || b == null ? null : a - b)
  const arrow = (d: number | null) => (d == null ? <span className="na">-</span> : <b className={d >= 0 ? 'up' : 'down'}>{d >= 0 ? '▲' : '▼'} {Math.abs(d).toFixed(1)} pts</b>)

  return (
    <div className="dv">
      <section className="card dv-head">
        <div>
          <div className="dv-crumb"><b>{sv.title}</b></div>
          <div className="muted">All {sv.client} forms of this survey · latest form of each shop</div>
        </div>
        <label className="dv-who">Shopper
          <select value={who} onChange={e => setSel(e.target.value)}>
            <option value="">Entire company ({base.length})</option>
            {shoppers.map(([n, c]) => <option key={n} value={n}>{n} ({c})</option>)}
          </select>
        </label>
        <div className="dv-meta"><span>{who || 'Entire Company'}</span><span>{range}</span><span><b>{evs.length}</b> Evaluations</span></div>
      </section>

      <div className="kpis small">
        <Kpi label="Evaluations" value={evs.length.toLocaleString()} icon="❏" note={`${shopsCnt} ${shopsCnt === 1 ? 'shop' : 'shops'} · ${shoppersCnt} ${shoppersCnt === 1 ? 'shopper' : 'shoppers'} · tap →`} onClick={() => openList('All evaluations', evs)} />
        <Kpi label="Average score" value={fmtPct(mine == null ? null : +mine.toFixed(2))} icon="◎" color={bandInk(mine)} note={who ? `Company ${fmtPct(company == null ? null : +company.toFixed(2))}` : 'overall form score'} />
        {sv.kpis.map(k => { const r = kpiOf(k); return <Kpi key={k.qid} label={k.label} value={r.value} icon={k.icon} color={k.color} note={r.note} onClick={() => pick(st(k.qid).q, r.idx)} /> })}
      </div>

      <div className="grid g2">
        <Card title={who ? `Overall performance — ${who}` : 'Overall performance'} sub={who ? 'Average overall score of the selected shopper' : 'Average overall score of the entire company'}>
          <Gauge value={mine} />
          <div className="dv-grad"><span>0</span><i style={{ background: `linear-gradient(90deg, #b9e3c8, #0f5a31)` }} /><span>100</span></div>
        </Card>
        <Card title="Information" sub="Who and what these evaluations cover" className="dv-info">
          <div className="dv-rings">
            <Ring value={company} label="Entire company" sub={`${base.length} evaluations`} color="#1e8e4e" />
            {who && <Ring value={mine} label={who} sub={`${evs.length} evaluations`} color="#8b5e3c" />}
          </div>
          <dl>
            <div><dt>Company / Survey</dt><dd>{sv.title}</dd></div>
            <div><dt>Report period</dt><dd>{range}</dd></div>
            <div><dt>Shopper</dt><dd>{who || `All shoppers (${shoppersCnt})`}</dd></div>
            <div><dt>Shops evaluated</dt><dd>{shopsCnt} {shopsCnt === 1 ? 'shop' : 'shops'} in {statesCnt} {statesCnt === 1 ? 'state' : 'states'}</dd></div>
            {sv.info.map(i => <div key={i.qid}><dt>{i.label}</dt><dd>{top(i.qid)}</dd></div>)}
            {sv.mileage && avgMileage(evs) != null && <div><dt>Average vehicle mileage</dt><dd>{Math.round(avgMileage(evs) as number).toLocaleString()} mi</dd></div>}
          </dl>
        </Card>
      </div>

      <Card title="Sectional change" sub={`How each section of the form scores · latest month${lastM ? ` (${ym(lastM)})` : ''} against the previous one${who ? ', and against the company' : ''}`}>
        <div className="dv-scroll">
          <table className="ss sec">
            <thead><tr><th>Section</th><th>Points (Act / Pos)</th><th>Score</th><th>{prevM ? ym(prevM) : 'Previous month'}</th><th>{lastM ? ym(lastM) : 'Latest month'}</th><th>Change</th>{who && <th>Company</th>}</tr></thead>
            <tbody>
              {secRows.map(r => (
                <tr key={r.name} className={r.overall ? 'sec-ov' : ''}>
                  <td className="ss-q">{r.overall ? 'Overall' : sv.short[r.name] ?? r.name}</td>
                  <td>{r.all.max ? `${+r.all.got.toFixed(0)} / ${+r.all.max.toFixed(0)}` : <span className="na">-</span>}</td>
                  <td>{r.all.pct == null ? <span className="na">-</span> : <div className="ss-score"><b style={{ color: bandInk(r.all.pct) }}>{r.all.pct.toFixed(1)}%</b><div className="ss-bar"><i style={{ width: `${r.all.pct}%`, background: bandInk(r.all.pct) }} /></div></div>}</td>
                  <td>{r.prev?.pct == null ? <span className="na">-</span> : `${r.prev.pct.toFixed(1)}%`}</td>
                  <td>{r.last?.pct == null ? <span className="na">-</span> : `${r.last.pct.toFixed(1)}%`}</td>
                  <td>{arrow(delta(r.last?.pct ?? null, r.prev?.pct ?? null))}</td>
                  {who && <td>{r.co?.pct == null ? <span className="na">-</span> : <span>{r.co.pct.toFixed(1)}% {arrow(delta(r.all.pct, r.co.pct))}</span>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid g2">
        <Card title="Score distribution" sub="How the evaluations are spread · tap a band to open its forms">
          <div className="dv-dist">
            <div className="dv-donut">
              <ResponsiveContainer><PieChart>
                <Pie data={tiers.filter(t => t.list.length).map(t => ({ label: t.label, n: t.list.length, color: t.color }))} dataKey="n" nameKey="label" innerRadius="62%" outerRadius="96%" paddingAngle={2} stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
                  {tiers.filter(t => t.list.length).map(t => <Cell key={t.label} fill={t.color} />)}
                </Pie>
                <Tooltip formatter={(v: number, n: string) => [`${v} evaluations`, n]} />
              </PieChart></ResponsiveContainer>
              <div className="dv-donut-c"><b>{evs.length}</b><span>evaluations</span></div>
            </div>
            <div className="dv-opts">
              {tiers.map(t => (
                <button key={t.label} className="dv-opt" disabled={!t.list.length} onClick={() => openList(`Evaluations scored ${t.label}`, t.list)}>
                  <i style={{ background: t.color }} /><span>Scored {t.label}</span><b>{t.list.length}</b><em>{evs.length ? ((t.list.length / evs.length) * 100).toFixed(1) : '0.0'}%</em>
                  <u style={{ width: `${evs.length ? (t.list.length / evs.length) * 100 : 0}%`, background: t.color }} />
                </button>
              ))}
            </div>
          </div>
        </Card>
        <Card title="Profile" sub="General information about what was inspected">
          {sv.profile.map(pr => { const ps = st(pr.qid); return <div key={pr.qid}><h4 className="dv-sub">{pr.title}</h4><OptList st={ps} onPick={i => pick(ps.q, i)} /></div> })}
        </Card>
      </div>

      <Card title="Map" sub="Where the evaluations happened · bubble size = number of evaluations, shade = average score · tap a state to open its forms">
        <StateMap evs={evs} onState={ab => openList(`${STATE_NAMES[ab] ?? ab} — evaluations`, evs.filter(e => e.state === ab))} />
      </Card>

      <Card title="Recent evaluations" sub="Week-by-week activity on the left, the latest forms on the right">
        <RecentEvals items={recentItems} onOpen={setOpenForm} />
      </Card>

      <Card title="Yes vs No — every question" sub="Share of partners answering Yes, No or N/A, ranked from most Yes to least Yes · tap a bar to open those forms">
        <div style={{ height: Math.max(260, ynData.length * 30 + 50) }}>
          <ResponsiveContainer><BarChart data={ynData} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }} stackOffset="expand">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" horizontal={false} />
            <XAxis type="number" stroke="var(--muted)" fontSize={11} tickLine={false} tickFormatter={v => `${Math.round(v * 100)}%`} />
            <YAxis type="category" dataKey="name" width={330} stroke="var(--muted)" fontSize={11} tickLine={false} interval={0} />
            <Tooltip cursor={{ fill: 'var(--bg)' }} content={({ active, payload }) => {
              const d = active && payload?.[0]?.payload as (typeof ynData)[number] | undefined
              return d ? <div className="tip" style={{ maxWidth: 360 }}><b>{plain(d.full)}</b><div>{d.n} answers</div><div><i className="dv-dot" style={{ background: '#1e8e4e' }} />Yes {d.yes}%</div><div><i className="dv-dot" style={{ background: '#8b5e3c' }} />No {d.no}%</div>{d.na > 0 && <div><i className="dv-dot" style={{ background: '#cdebd8' }} />N/A {d.na}%</div>}</div> : null
            }} />
            <Legend verticalAlign="top" height={28} iconType="circle" />
            {([['yes', 'Yes', '#1e8e4e', 0], ['no', 'No', '#8b5e3c', 1], ['na', 'N/A', '#cdebd8', 2]] as const).map(([k, name, color, idx]) => (
              <Bar key={k} dataKey={k} name={name} stackId="a" fill={color} cursor="pointer" onClick={(d: { id?: string }) => { const q = sv.qs.find(x => x.id === d?.id); if (q) pick(q, idx) }}>
                {k !== 'na' && <LabelList dataKey={k} position="insideLeft" fill={k === 'yes' ? '#fff' : '#fff'} fontSize={11} formatter={(v: number) => (v >= 7 ? `${v}%` : '')} />}
              </Bar>
            ))}
          </BarChart></ResponsiveContainer>
        </div>
      </Card>

      <Card title="Survey summary" sub="Question-wise breakdown of what shoppers ticked · tap an answer to open those forms" className="dv-summary">
        <div className="dv-scroll">
          <table className="ss">
            <thead><tr><th>Question</th><th>Breakdown</th><th>Question score</th><th title="Overall-score points lost on this question, averaged over all evaluations">Points lost</th></tr></thead>
            <tbody>
              {sections.map(sec => (
                <Fragment key={sec}>
                  <tr className="ss-sec"><td colSpan={4}>{sec}</td></tr>
                  {stats.filter(s => s.q.section === sec).map(s => {
                    const co = coStats.find(c => c.q.id === s.q.id)!
                    return (
                      <tr key={s.q.id}>
                        <td className="ss-q">{s.q.label}</td>
                        <td>
                          {s.answered ? (
                            <div className="ss-opts">{s.opts.filter(o => o.n || s.q.kind === 'yn' || s.q.kind === 'yna').map(o => (
                              <button key={o.idx} className="ss-opt" disabled={!o.n} onClick={() => pick(s.q, o.idx)}><b>{o.pct.toFixed(2)}%</b><i>-</i><span>{o.label}</span><em>{o.n}</em></button>
                            ))}</div>
                          ) : <span className="na">no answers</span>}
                        </td>
                        <td>{s.score == null ? null : (
                          <div className="ss-score"><b style={{ color: bandInk(s.score) }}>{s.score.toFixed(2)}%</b><div className="ss-bar"><i style={{ width: `${s.score}%`, background: bandInk(s.score) }} /></div>{who && co.score != null && <small className="muted">Company {co.score.toFixed(1)}%</small>}</div>
                        )}</td>
                        <td className="ss-imp">{s.lost == null || !s.lost ? null : `−${s.lost.toFixed(2)}`}</td>
                      </tr>
                    )
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <h2 className="dv-h">Question-wise analytics</h2>
      <div className="dv-qgrid">{stats.map(s => <UCard key={s.q.id} st={s} onPick={pick} />)}</div>

      <Card title="All evaluations" sub="Each row is one form · open it to see the full form, its answers and the original pages">
        <DataTable rows={evs} cols={cols} rowKey={e => e.rec.key} pageSize={15} actions={e => <button className="primary sm" onClick={() => setOpenForm(e.rec.shopId)}>Open form ↗</button>} />
      </Card>
    </div>
  )
}
