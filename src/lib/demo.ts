import type { Rec } from './types'
import { addDays } from './dates'

function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const STATES = ['CA', 'TX', 'FL', 'NY', 'IL', 'OH', 'PA', 'GA', 'NC', 'MI', 'WA', 'AZ', 'CO', 'MA', 'VA', 'TN', 'MO', 'MN', 'OR', 'NJ']
const FIRST = ['Alex', 'Sam', 'Jordan', 'Taylor', 'Morgan', 'Casey', 'Riley', 'Jamie', 'Drew', 'Avery', 'Quinn', 'Reese', 'Blake', 'Cameron', 'Dana']
const LAST = ['Ng', 'Patel', 'Kim', 'Lopez', 'Reed', 'Shaw', 'Cruz', 'Bell', 'Hart', 'Frye', 'Vega', 'Dunn']
const DATASETS = [
  { id: 'A', name: 'Retail Store Audit', projects: ['Northwind Retail: Store Audit', 'Northwind Retail: Planogram Check'], n: 130, late: 0.18 },
  { id: 'B', name: 'Mystery Shopping', projects: ['Contoso Bank: Mystery Shop', 'Contoso Bank: Branch Visit'], n: 120, late: 0.1 },
  { id: 'C', name: 'Vehicle Inspection Audit', projects: ['Fabrikam Motors: Vehicle Inspection'], n: 90, late: 0.25 },
  { id: 'D', name: 'Delivery Verification Audit', projects: ['Tailspin Logistics: Delivery Verification', 'Tailspin Logistics: Last-Mile Check'], n: 140, late: 0.2 },
  { id: 'E', name: 'Customer Experience Survey', projects: ['Adventure Works: CX Survey'], n: 80, late: 0.08 },
  { id: 'F', name: 'Field Operations Audit', projects: ['Litware Field Ops: Site Audit', 'Litware Field Ops: Safety Walk'], n: 110, late: 0.3 },
]

/** Synthetic records – always flagged demo:true and source "DEMO · …". */
export function makeDemo(): Rec[] {
  const out: Rec[] = []
  DATASETS.forEach((ds, di) => {
    const r = rng(1000 + di * 77)
    const pick = <T,>(a: T[]): T => a[Math.floor(r() * a.length)]
    const shoppers = Array.from({ length: 12 + di * 2 }, () => `${pick(FIRST)} ${pick(LAST)[0]}`)
    const states = STATES.slice(0, 8 + di * 2)
    for (let i = 0; i < ds.n; i++) {
      const due = addDays('2026-07-01', Math.floor(r() * 92))
      const delta = Math.floor(r() * 6) - 5 + (r() < ds.late ? Math.floor(r() * 8) : 0)
      const x = r()
      const status = x < 0.72 ? 'Finalized' : x < 0.8 ? 'Excluded' : x < 0.88 ? 'In Progress' : x < 0.94 ? 'Pending' : 'Delayed'
      out.push({
        key: `demo-${ds.id}-${i}`, shopId: `D${ds.id}${1000 + i}`, dueDate: due, shopDate: r() < 0.04 ? null : addDays(due, delta),
        formName: pick(ds.projects), shopCode: `L${Math.floor(r() * 90 + 10)}`, shopName: `Demo Location ${Math.floor(r() * 40 + 1)}`,
        state: pick(states), country: 'US', shopper: pick(shoppers), status, source: `DEMO · ${ds.name}`, demo: true,
      })
    }
  })
  return out
}
