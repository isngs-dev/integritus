import { Fragment, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import topo from 'us-atlas/states-albers-10m.json'
import { useApp } from '../store'
import { withFormOnly } from '../lib/formonly'
import { fmtDate } from '../lib/dates'
import { fmtPct } from '../lib/forms'
import {
  BANDS, QS, STATE_NAMES, TIERS, avgScore, bandColor, bandInk, tierOf, evRows, evsWith, fmtDur, histogram, summarize, buildEvals,
  type Ev, type Q, type QStat,
} from '../lib/speedway'
import { Gauge, Ring, StateMap, RecentEvals, f2 } from '../components/DragonParts'
import { Card, DataTable, Empty, Kpi, type Col } from '../components/ui'

const ax = { stroke: 'var(--muted)', fontSize: 11, tickLine: false }
const TITLE = 'Speedway: Delivery Verification Audit 7-MD'
const OPT = ['#1e8e4e', '#8b5e3c', '#8fd3a8', '#c19a6b', '#3aa66a', '#5c3d24', '#14532d', '#8a968f']
const optColor = (label: string, i: number) => (label === 'Yes' ? '#1e8e4e' : label === 'No' ? '#8b5e3c' : OPT[i % OPT.length])

/* ---------------- question analytics ---------------- */
function Opts({ st, onPick }: { st: QStat; onPick: (idx: number) => void }) {
  return (
    <div className="dv-opts">
      {st.opts.map((o, i) => (
        <button key={o.idx} className="dv-opt" disabled={!o.n} onClick={() => onPick(o.idx)} title={o.n ? `Open the ${o.n} forms` : ''}>
          <i style={{ background: optColor(o.label, i) }} />
          <span>{o.label}</span>
          <b>{o.n}</b>
          <em>{o.pct.toFixed(1)}%</em>
          <u style={{ width: `${o.pct}%`, background: optColor(o.label, i) }} />
        </button>
      ))}
    </div>
  )
}

function QCard({ st, onPick }: { st: QStat; onPick: (q: Q, idx: number) => void }) {
  const { q } = st
  const isNum = q.kind === 'num' || q.kind === 'time'
  const scale = q.kind === 'time' ? 60 : 1
  const hist = useMemo(() => (isNum ? histogram(st.values, 8, scale) : []), [st, isNum, scale])
  const fmt = (v: number | null) => (v == null ? '-' : q.kind === 'time' ? `${fmtDur(v)} min:sec` : `${+v.toFixed(2)}${q.unit ?? ''}`)
  return (
    <Card title={q.label} sub={`${q.section} · ${st.answered.toLocaleString()} ${q.kind === 'multi' ? 'selections' : 'answers'}`} className="dv-q">
      {!st.answered ? <p className="muted">No answers recorded.</p> : isNum ? (
        <>
          <div className="dv-nums"><div><span>Average</span><b>{fmt(st.mean)}</b></div><div><span>Median</span><b>{fmt(st.median)}</b></div><div><span>Lowest</span><b>{fmt(Math.min(...st.values))}</b></div><div><span>Highest</span><b>{fmt(Math.max(...st.values))}</b></div></div>
          <div style={{ height: 190 }}>
            <ResponsiveContainer><BarChart data={hist} margin={{ top: 14, right: 6, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
              <XAxis dataKey="name" {...ax} interval={0} fontSize={10} />
              <YAxis {...ax} allowDecimals={false} />
              <Tooltip cursor={{ fill: 'var(--bg)' }} formatter={(v: number) => [`${v} evaluations`, q.kind === 'time' ? 'minutes' : 'range']} />
              <Bar dataKey="value" fill="#1e8e4e" radius={[5, 5, 0, 0]}><LabelList dataKey="value" position="top" fontSize={10} fill="var(--muted)" /></Bar>
            </BarChart></ResponsiveContainer>
          </div>
          <p className="hint">{q.kind === 'time' ? 'Minutes' : 'Value'} ranges · outliers are grouped in the last bar</p>
        </>
      ) : (
        <div className="dv-qbody">
          <div className="dv-pie">
            <ResponsiveContainer><PieChart>
              <Pie data={st.opts.filter(o => o.n)} dataKey="n" nameKey="label" innerRadius="52%" outerRadius="92%" paddingAngle={1} stroke="var(--card)" isAnimationActive={false}>
                {st.opts.filter(o => o.n).map(o => <Cell key={o.idx} fill={optColor(o.label, o.idx)} />)}
              </Pie>
              <Tooltip formatter={(v: number, n: string) => [`${v} (${((v / st.answered) * 100).toFixed(1)}%)`, n]} />
            </PieChart></ResponsiveContainer>
          </div>
          <Opts st={st} onPick={i => onPick(q, i)} />
        </div>
      )}
    </Card>
  )
}

/* ---------------- page ---------------- */
export default function Dragon() {
  const { filtered, all, filters, setFormList, setOpenForm } = useApp()
  const base = useMemo(() => buildEvals(withFormOnly(filtered, all, filters)), [filtered, all, filters])
  const [sel, setSel] = useState('')
  const shoppers = useMemo(() => {
    const m = new Map<string, number>()
    base.forEach(e => m.set(e.rec.shopper || '-', (m.get(e.rec.shopper || '-') ?? 0) + 1))
    return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [base])
  const who = sel && shoppers.some(([n]) => n === sel) ? sel : ''
  const evs = useMemo(() => (who ? base.filter(e => (e.rec.shopper || '-') === who) : base), [base, who])
  const stats = useMemo(() => QS.map(q => summarize(evs, q)), [evs])
  const coStats = useMemo(() => (who ? QS.map(q => summarize(base, q)) : stats), [who, base, stats])
  const st = (k: string) => stats.find(s => s.q.key === k)!
  const openList = (title: string, list: Ev[]) => setFormList({ title, sub: 'evaluations', rows: evRows(list) })
  const pick = (q: Q, idx: number) => openList(`${q.label} — ${q.options![idx]}`, evsWith(evs, q, idx))

  const dated = evs.filter(e => e.ts != null)
  const range = dated.length ? `${fmtDate(new Date(Math.min(...dated.map(e => e.ts as number))).toISOString().slice(0, 10))} – ${fmtDate(new Date(Math.max(...dated.map(e => e.ts as number))).toISOString().slice(0, 10))}` : '-'
  const mine = avgScore(evs)
  const company = avgScore(base)
  const tiers = useMemo(() => TIERS.map(t => ({ ...t, n: evs.filter(e => e.score != null && t.test(e.score)).length })), [evs])
  const recentItems = useMemo(() => evs.map(e => ({ key: e.rec.key, shopId: e.rec.shopId, score: e.score, ts: e.ts, state: e.state, title: `${e.sp.store ?? e.rec.shopCode}${e.sp.city ? ` · ${e.sp.city}` : ''}, ${e.state}`, sub: `${e.rec.shopper} · ${fmtDate(e.date)}` })), [evs])
  const stateEvs = (ab: string) => evs.filter(e => e.state === ab)
  const shoppersCnt = new Set(evs.map(e => e.rec.shopper)).size
  const shopsCnt = new Set(evs.map(e => e.rec.shopId)).size

  if (!base.length) return <Empty text="No Speedway evaluations in the current filters. Clear the Project filter (or pick Speedway) to see this view." />

  const succ = st('succ'), zip = st('zip'), conduct = st('conduct'), fill = st('fill'), items = st('items')
  const sections = ['General Information', 'Delivery Verification'] as const
  const cols: Col<Ev>[] = [
    { key: 'id', label: 'Shop ID', get: e => e.rec.shopId },
    { key: 'store', label: 'Store', get: e => e.sp.store ?? e.rec.shopCode },
    { key: 'loc', label: 'City, State', get: e => [e.sp.city, e.state].filter(Boolean).join(', ') || null },
    { key: 'shopper', label: 'Shopper', get: e => e.rec.shopper },
    { key: 'date', label: 'Shop date', get: e => e.date, render: e => fmtDate(e.date) },
    { key: 'score', label: 'Score', num: true, get: e => e.score, render: e => <b style={{ color: bandInk(e.score) }}>{fmtPct(e.score)}</b> },
    { key: 'succ', label: 'Successful', get: e => (e.sp.yn[0] == null ? null : e.sp.yn[0] ? 'Yes' : 'No') },
    { key: 'zip', label: 'Zip ties', get: e => (e.sp.zip == null ? null : ['All', 'Some', 'None', 'N/A'][e.sp.zip]) },
    { key: 'fill', label: 'Fill rate', num: true, get: e => e.sp.fill, render: e => (e.sp.fill == null ? <span className="na">-</span> : `${e.sp.fill}%`) },
    { key: 'items', label: 'Items', num: true, get: e => e.sp.items },
    { key: 'dur', label: 'Time (min:sec)', num: true, get: e => e.sp.conduct, render: e => fmtDur(e.sp.conduct) },
    { key: 'iss', label: 'Issues', get: e => (e.sp.yn[2] == null ? null : e.sp.yn[2] ? 'Yes' : 'No') },
  ]

  return (
    <div className="dv">
      <section className="card dv-head">
        <div>
          <div className="dv-crumb"><b>{TITLE}</b></div>
          <div className="muted">Same form for every Speedway project · latest form of each shop</div>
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
        <Kpi label="Evaluations" value={evs.length.toLocaleString()} icon="❏" note={`${shopsCnt} shops · ${shoppersCnt} shoppers · tap →`} onClick={() => openList('All evaluations', evs)} />
        <Kpi label="Average score" value={fmtPct(mine == null ? null : +mine.toFixed(2))} icon="◎" color={bandInk(mine)} note={who ? `Company ${fmtPct(company == null ? null : +company.toFixed(2))}` : 'overall form score'} />
        <Kpi label="Successful audits" value={succ.opts[0].n ? `${succ.opts[0].pct.toFixed(1)}%` : '0%'} icon="✔" note={`${succ.opts[0].n} Yes · ${succ.opts[1].n} No · tap →`} onClick={() => pick(succ.q, 0)} />
        <Kpi label="Zip ties attached" value={zip.score == null ? '-' : `${zip.score.toFixed(1)}%`} icon="⛓" color="#8b5e3c" note="question score · tap →" onClick={() => pick(zip.q, 0)} />
        <Kpi label="Avg fill rate" value={fill.mean == null ? '-' : `${fill.mean.toFixed(2)}%`} icon="▥" note={`median ${f2(fill.median)}%`} />
        <Kpi label="Avg items scanned" value={items.mean == null ? '-' : items.mean.toFixed(1)} icon="▤" note={`median ${items.median == null ? '-' : items.median.toFixed(0)}`} />
        <Kpi label="Avg audit time" value={fmtDur(conduct.mean)} icon="◷" color="#8b5e3c" note={`median ${fmtDur(conduct.median)} min:sec`} />
      </div>

      <div className="grid g2">
        <Card title={who ? `Your score — ${who}` : 'Your score'} sub={who ? 'Average overall score of the selected shopper' : 'Average overall score of the entire company'}>
          <Gauge value={mine} />
          <div className="dv-legend">{BANDS.map(b => <span key={b.lo}><i style={{ background: b.color }} />{b.label}</span>)}</div>
        </Card>
        <Card title="Company overview" sub="Score of the entire company, and how its evaluations are spread" className="dv-co">
          <div className="dv-rings">
            <Ring value={company} label="Entire company" sub={`${base.length} evaluations`} color="#1e8e4e" />
            {who && <Ring value={mine} label={who} sub={`${evs.length} evaluations`} color="#8b5e3c" />}
          </div>
          <h4 className="dv-sub">Score distribution</h4>
          <div className="dv-dist">
            <div className="dv-donut">
              <ResponsiveContainer><PieChart>
                <Pie data={tiers.filter(t => t.n)} dataKey="n" nameKey="label" innerRadius="62%" outerRadius="96%" paddingAngle={2} stroke="var(--card)" strokeWidth={2} isAnimationActive={false}>
                  {tiers.filter(t => t.n).map(t => <Cell key={t.key} fill={t.color} />)}
                </Pie>
                <Tooltip formatter={(v: number, n: string) => [`${v} evaluations`, n]} />
              </PieChart></ResponsiveContainer>
              <div className="dv-donut-c"><b>{evs.length}</b><span>evaluations</span></div>
            </div>
            <div className="dv-opts">
              {tiers.map(t => (
                <button key={t.key} className="dv-opt" disabled={!t.n} onClick={() => openList(`Evaluations scored ${t.label}`, evs.filter(e => e.score != null && t.test(e.score)))}>
                  <i style={{ background: t.color }} /><span>Scored {t.label}</span><b>{t.n}</b><em>{evs.length ? ((t.n / evs.length) * 100).toFixed(1) : '0.0'}%</em>
                  <u style={{ width: `${evs.length ? (t.n / evs.length) * 100 : 0}%`, background: t.color }} />
                </button>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card title="Map" sub="Where the evaluations happened · bubble size = number of evaluations, shade = average score · tap a state to open its forms">
        <StateMap evs={evs} onState={ab => openList(`${STATE_NAMES[ab] ?? ab} — evaluations`, stateEvs(ab))} />
      </Card>

      <Card title="Recent evaluations" sub="Week-by-week activity on the left, the latest forms on the right">
        <RecentEvals items={recentItems} onOpen={setOpenForm} />
      </Card>

      <Card title="Survey summary" sub="Question-wise breakdown of what shoppers answered · tap an answer to open those forms" className="dv-summary">
        <div className="dv-scroll">
          <table className="ss">
            <thead><tr><th>Question</th><th>Breakdown</th><th>Question score</th><th title="Overall-score points gained if every shop had full marks on this question">Potential impact</th></tr></thead>
            <tbody>
              {sections.map(sec => (
                <Fragment key={sec}>
                  <tr className="ss-sec"><td colSpan={4}>{sec}</td></tr>
                  {stats.filter(s => s.q.section === sec).map(s => {
                    const co = coStats.find(c => c.q.key === s.q.key)!
                    return (
                      <tr key={s.q.key}>
                        <td className="ss-q">{s.q.label}</td>
                        <td>
                          {s.q.kind === 'cat' || s.q.kind === 'multi' ? (
                            <div className="ss-opts">{s.opts.map(o => (
                              <button key={o.idx} className="ss-opt" disabled={!o.n} onClick={() => pick(s.q, o.idx)}><b>{o.pct.toFixed(2)}%</b><i>-</i><span>{o.label}</span><em>{o.n}</em></button>
                            ))}</div>
                          ) : <div className="ss-num"><b>{s.q.kind === 'time' ? `${fmtDur(s.mean)} min:sec` : s.mean == null ? '-' : `${+s.mean.toFixed(2)}${s.q.unit ?? ''}`}</b><span className="muted"> avg · {s.answered} answers · median {s.q.kind === 'time' ? fmtDur(s.median) : f2(s.median)}</span></div>}
                        </td>
                        <td>{s.score == null ? null : (
                          <div className="ss-score"><b style={{ color: bandInk(s.score) }}>{s.score.toFixed(2)}%</b><div className="ss-bar"><i style={{ width: `${s.score}%`, background: bandInk(s.score) }} /></div>{who && co.score != null && <small className="muted">Company {co.score.toFixed(1)}%</small>}</div>
                        )}</td>
                        <td className="ss-imp">{s.impact == null ? null : `+${s.impact.toFixed(2)}`}</td>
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
      <div className="dv-qgrid">{stats.map(s => <QCard key={s.q.key} st={s} onPick={pick} />)}</div>

      <Card title="All evaluations" sub="Each row is one form · open it to see the full form, its answers and the original pages">
        <DataTable rows={evs} cols={cols} rowKey={e => e.rec.key} pageSize={15} actions={e => <button className="primary sm" onClick={() => setOpenForm(e.rec.shopId)}>Open form ↗</button>} />
      </Card>
    </div>
  )
}
