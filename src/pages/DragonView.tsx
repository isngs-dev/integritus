import { useEffect, useMemo } from 'react'
import Dragon from './Dragon'
import DragonSurvey from './DragonUS'
import { Empty } from '../components/ui'
import { useApp } from '../store'
import { SURVEYS, type Survey } from '../lib/usls'
import { inWindow, monthOf } from '../lib/dates'

/** which Dragon view a project (form name) has: Speedway's own page, or the survey view built from its questions */
const dragonOf = (formName: string): 'speedway' | Survey | null =>
  formName.startsWith('Speedway') ? 'speedway' : Object.values(SURVEYS).find(s => Object.keys(s.forms).length && formName.startsWith(s.match)) ?? null

/** Dragon View follows the Project filter at the top of the page (the other filters are switched off here). */
export default function DragonView() {
  const { scoped, filters, setFilters } = useApp()
  const available = useMemo(() => [...new Set(scoped.filter(r => !r.demo).map(r => r.formName))].filter(n => dragonOf(n)).sort((a, b) => (a.startsWith('Speedway') ? -1 : b.startsWith('Speedway') ? 1 : a.localeCompare(b))), [scoped])
  const chosen = filters.projects.find(p => available.includes(p))
  // the months this project has data for: Dragon View shows one month at a time
  const months = useMemo(() => [...new Set(scoped.filter(r => !r.demo && r.formName === chosen).map(r => r[filters.dateField]).filter((d): d is string => inWindow(d)).map(monthOf))].sort(), [scoped, chosen, filters.dateField])
  // coming in without a project (or with several): settle on one so the page always has something to show
  useEffect(() => {
    if (!available.length) return
    if (!chosen) setFilters({ projects: [available[0]] })
    else if (filters.projects.length !== 1) setFilters({ projects: [chosen] })
    else if (!filters.from && !filters.to && months.length && !(filters.months.length === 1 && months.includes(filters.months[0]))) setFilters({ months: [months[months.length - 1]] })
  }, [available, chosen, filters.projects, filters.months, filters.from, filters.to, months, setFilters])
  if (!chosen) return filters.projects.length ? <Empty text="This project has no Dragon View yet. Choose another project in the Project filter above." /> : null
  const kind = dragonOf(chosen)!
  return kind === 'speedway' ? <Dragon /> : <DragonSurvey key={kind.key} sv={kind} />
}
