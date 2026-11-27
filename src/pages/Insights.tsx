import { useApp } from '../store'
import { insights } from '../lib/analytics'
import { Card, Empty } from '../components/ui'

const SECTIONS = [
  ['finding', 'Key findings', '◆'], ['highlight', 'Performance highlights', '★'], ['bottleneck', 'Potential bottlenecks', '⚠'],
  ['opportunity', 'Improvement opportunities', '↗'], ['recommendation', 'Business recommendations', '✔'],
] as const

export default function Insights() {
  const { filtered, filters } = useApp()
  if (!filtered.length) return <Empty />
  const list = insights(filtered, filters)
  return (
    <>
      <p className="hint">Generated live from the {filtered.length.toLocaleString()} records matching your current filters — rule-based statistics, not a language model.{filters.scope !== 'original' && ' Includes DEMO data.'}</p>
      <div className="grid g2">
        {SECTIONS.map(([k, title, ico]) => {
          const items = list.filter(i => i.kind === k)
          return items.length ? <Card key={k} title={`${ico}  ${title}`}><ul className="ins">{items.map((i, n) => <li key={n}>{i.text}</li>)}</ul></Card> : null
        })}
      </div>
    </>
  )
}
