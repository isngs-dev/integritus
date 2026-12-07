import { useState } from 'react'
import { Projects, Shoppers, Time } from './Analytics'
import Geo from './Geo'

const TABS = [
  { id: 'projects', label: 'Project Analytics', el: <Projects /> },
  { id: 'shoppers', label: 'Shopper Performance', el: <Shoppers /> },
  { id: 'time', label: 'Time-Based Analytics', el: <Time /> },
  { id: 'geo', label: 'Geographic Analytics', el: <Geo /> },
]

/** Project, Shopper, Time-based and Geographic analytics in one module: every page is shown exactly as it was, one tab each. */
export default function AnalyticsHub() {
  const [tab, setTab] = useState(() => { try { return localStorage.getItem('analytics-tab') || 'projects' } catch { return 'projects' } })
  const cur = TABS.find(t => t.id === tab) ?? TABS[0]
  const pick = (id: string) => { setTab(id); try { localStorage.setItem('analytics-tab', id) } catch { /* ignore */ } }
  return (
    <>
      <div className="seg ah-tabs" role="tablist" aria-label="Analytics">
        {TABS.map(t => <button key={t.id} role="tab" aria-selected={cur.id === t.id} className={cur.id === t.id ? 'on' : ''} onClick={() => pick(t.id)}>{t.label}</button>)}
      </div>
      <div key={cur.id}>{cur.el}</div>
    </>
  )
}
