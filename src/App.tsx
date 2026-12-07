import { useEffect, useState } from 'react'
import { Provider, useApp } from './store'
import FilterBar from './components/FilterBar'
import Overview from './pages/Overview'
import Home, { projectLabel } from './pages/Home'
import { client } from './lib/analytics'
import AnalyticsHub from './pages/AnalyticsHub'
import Forms from './pages/Forms'
import DragonView from './pages/DragonView'
import DeckStudio from './components/DeckStudio'
import ChatBot from './components/ChatBot'
import FormViewer, { FormListModal } from './components/FormViewer'
import Insights from './pages/Insights'
import Records from './pages/Records'
import Data from './pages/Data'
import Reports from './pages/Reports'
import { signOut } from './lib/session'

const NAV = [
  { id: 'home', label: 'Projects', ico: '▦', el: <Home /> },
  { id: 'overview', label: 'Executive Overview', ico: '◧', el: <Overview /> },
  { id: 'forms', label: 'Forms & Scores', ico: '❏', el: <Forms /> },
  { id: 'dragon', label: 'Dragon View', ico: '❖', el: <DragonView /> },
  { id: 'analytics', label: 'Analytics', ico: '◈', el: <AnalyticsHub /> },
  { id: 'insights', label: 'Advanced Insights', ico: '✦', el: <Insights /> },
  { id: 'records', label: 'Shop Records', ico: '▤', el: <Records />, admin: false },
  { id: 'data', label: 'Data Management', ico: '⇪', el: <Data />, admin: true },
  { id: 'reports', label: 'Reports & Export', ico: '⤓', el: <Reports />, admin: true },
]

/** The Executive Overview is named after what is selected: the client, or client — project. */
function overviewTitle(selected: string[], fallback: string) {
  if (!selected.length) return fallback
  const clients = [...new Set(selected.map(client))]
  if (clients.length > 1) return `${clients.length} clients · ${selected.length} projects`
  const c = clients[0]
  return selected.length === 1 ? `${c} — ${projectLabel(selected[0])}` : c
}

function Shell() {
  const { page, setPage, dark, setDark, present, setPresent, filtered, filters, setFilters, scoped, loading, formsRev } = useApp()
  const [collapsed, setCollapsed] = useState(false)
  const [deckOpen, setDeckOpen] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [auto, setAuto] = useState(false)
  const [tick, setTick] = useState(0)
  useEffect(() => { if (!present) return; const h = () => !document.fullscreenElement && setPresent(false); document.addEventListener('fullscreenchange', h); return () => document.removeEventListener('fullscreenchange', h) }, [present, setPresent])
  useEffect(() => { if (!present || !auto) return; const t = setInterval(() => setTick(x => x + 1), 30000); return () => clearInterval(t) }, [present, auto])
  const visible = NAV.filter(n => !(present && n.admin !== undefined && n.admin))
  const cur = NAV.find(n => n.id === page && visible.includes(n)) ?? visible[0]
  const startPresent = () => { setPresent(true); document.documentElement.requestFullscreen?.().catch(() => undefined) }
  const stopPresent = () => { setPresent(false); if (document.fullscreenElement) document.exitFullscreen() }
  return (
    <div className={`app ${collapsed ? 'collapsed' : ''} ${present ? 'present' : ''} ${mobile ? 'mob-open' : ''}`}>
      <aside className="side">
        <div className="brand"><span className="logo">I</span><div><b>Integritus</b><small>Analytics</small></div></div>
        <nav>{visible.map(n => <button key={n.id} className={cur.id === n.id ? 'on' : ''} onClick={() => { if (n.id === 'home') setFilters({ projects: [] }); setPage(n.id); setMobile(false) }} title={n.label}><i>{n.ico}</i><span>{n.label}</span></button>)}</nav>
        <button className="collapse" onClick={() => setCollapsed(c => !c)}>{collapsed ? '»' : '« Collapse'}</button>
      </aside>
      <main>
        <header className="top">
          <button className="ghost burger" onClick={() => setMobile(m => !m)}>☰</button>
          <div><h1>{cur.id === 'overview' ? overviewTitle(filters.projects, cur.label) : cur.label}</h1></div>
          <div className="top-r">
            {present && <label className="auto"><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)} /> Auto-refresh {auto && `(#${tick})`}</label>}
            <button className="ghost" onClick={() => setDark(!dark)}>{dark ? '☀ Light' : '☾ Dark'}</button>
            <button className="ghost" onClick={signOut}>Sign out</button>
            {present ? <button className="primary" onClick={stopPresent}>Exit presentation</button> : <button className="primary" onClick={() => setDeckOpen(true)}>▶ Present</button>}
          </div>
        </header>
        {cur.id !== 'data' && cur.id !== 'reports' && <div className="filters-wrap"><FilterBar /></div>}
        {cur.id !== 'home' && cur.id !== 'data' && cur.id !== 'reports' && cur.id !== 'dragon' && <Crumb />}
        <div className="content" key={cur.id + tick + ':' + formsRev}>{loading ? <div className="loading"><div className="spin" />Loading data…</div> : cur.el}</div>
      </main>
      {deckOpen && <DeckStudio onClose={() => setDeckOpen(false)} />}
      {!present && <ChatBot />}
      <FormListModal />
      <FormViewer />
    </div>
  )
}
export default function App() { return <Provider><Shell /></Provider> }

function Crumb() {
  const { filters, setFilters, scoped, setPage } = useApp()
  const sel = filters.projects
  const clients = [...new Set(sel.map(client))]
  const one = clients.length === 1 ? clients[0] : null
  const forms = one ? [...new Set(scoped.map(r => r.formName).filter(f => client(f) === one))].sort() : []
  const value = !one ? '' : sel.length === forms.length && forms.length > 1 ? '__all__' : sel.length === 1 ? sel[0] : '__all__'
  return (
    <div className="crumb">
      <button className="ghost" onClick={() => { setFilters({ projects: [] }); setPage('home') }}>← All projects</button>
      {sel.length === 0 ? <span>Showing <b>all clients</b></span> : one ? (
        <><span>Client: <b>{one}</b></span>
          {forms.length > 1 ? <select value={value} onChange={e => setFilters({ projects: e.target.value === '__all__' ? forms : [e.target.value] })}><option value="__all__">All projects</option>{forms.map(f => <option key={f} value={f}>{projectLabel(f)}</option>)}</select> : <span>Project: <b>{projectLabel(forms[0])}</b></span>}</>
      ) : <span>Showing <b>{sel.length} projects</b> from {clients.length} clients</span>}
    </div>
  )
}
