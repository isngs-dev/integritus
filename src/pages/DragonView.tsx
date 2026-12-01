import { useState } from 'react'
import Dragon from './Dragon'
import DragonSurvey from './DragonUS'
import { SURVEYS } from '../lib/usls'

/** Dragon View: one analytic view per client form. Tabs follow the surveys that are loaded (built in or imported). */
export default function DragonView() {
  const tabs = [{ id: 'speedway', label: 'Speedway', sub: 'Delivery Verification Audit 7-MD' }, ...Object.values(SURVEYS).filter(s => Object.keys(s.forms).length).map(s => ({ id: s.key, label: s.client, sub: s.project }))]
  const [c, setC] = useState<string>(() => { try { return localStorage.getItem('dragon-client') || 'speedway' } catch { return 'speedway' } })
  const cur = tabs.some(x => x.id === c) ? c : 'speedway'
  const pick = (id: string) => { setC(id); try { localStorage.setItem('dragon-client', id) } catch { /* ignore */ } }
  return (
    <>
      <div className="seg dv-client" role="tablist" aria-label="Client">
        {tabs.map(x => <button key={x.id} role="tab" aria-selected={cur === x.id} className={cur === x.id ? 'on' : ''} onClick={() => pick(x.id)}>{x.label}<small>{x.sub}</small></button>)}
      </div>
      {cur === 'speedway' ? <Dragon /> : <DragonSurvey key={cur} sv={SURVEYS[cur]} />}
    </>
  )
}
