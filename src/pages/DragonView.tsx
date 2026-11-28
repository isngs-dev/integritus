import { useState } from 'react'
import Dragon from './Dragon'
import DragonSurvey from './DragonUS'
import { SURVEYS } from '../lib/usls'

type Id = 'speedway' | 'usls' | 'yale'
const CLIENTS: { id: Id; label: string; sub: string }[] = [
  { id: 'speedway', label: 'Speedway', sub: 'Delivery Verification Audit 7-MD' },
  { id: 'usls', label: 'US LawShield', sub: 'Partner Survey' },
  { id: 'yale', label: 'Yale Appliance', sub: 'Vehicle Inspection Audit' },
]

/** Dragon View: one analytic view per client form. */
export default function DragonView() {
  const [c, setC] = useState<Id>(() => {
    try { const v = localStorage.getItem('dragon-client') as Id; return CLIENTS.some(x => x.id === v) ? v : 'speedway' } catch { return 'speedway' }
  })
  const pick = (id: Id) => { setC(id); try { localStorage.setItem('dragon-client', id) } catch { /* ignore */ } }
  return (
    <>
      <div className="seg dv-client" role="tablist" aria-label="Client">
        {CLIENTS.map(x => <button key={x.id} role="tab" aria-selected={c === x.id} className={c === x.id ? 'on' : ''} onClick={() => pick(x.id)}>{x.label}<small>{x.sub}</small></button>)}
      </div>
      {c === 'speedway' ? <Dragon /> : <DragonSurvey key={c} sv={SURVEYS[c]} />}
    </>
  )
}
