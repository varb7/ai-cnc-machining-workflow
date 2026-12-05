import { useEffect, useState } from 'react'
import { api } from './api'
import { EmptyState, type Sketch } from './components/EmptyState'
import { Plate } from './components/Plate'
import { ShopPage } from './pages/shop/ShopPage'

const PAGES = {
  schedule: {
    label: 'Schedule', step: 'The scheduler', sketch: 'gantt',
    intro: 'Every open job on its machine, day by day, with a planned finish date.',
    shows: 'Machine rows by day, idle time as dots, late and at-risk jobs marked, a selected job’s route across machines.',
  },
  jobs: {
    label: 'Jobs', step: 'Job entry', sketch: 'table',
    intro: 'Customer orders, each split into operations with a quantity, time estimates and a due date.',
    shows: 'A job list with status per operation, filtered to late and at-risk work.',
  },
  floor: {
    label: 'Floor log', step: 'Floor logging', sketch: 'floor',
    intro: 'Start and stop setup and running, and count good parts. Sized for gloved hands.',
    shows: 'Large keys per machine; logged parts reduce what is left and move the schedule.',
  },
  shop: {
    label: 'Shop',
    intro: 'Machines, operators and the shift calendar: the capacity every plan is built on.',
  },
} satisfies Record<string, { label: string; intro: string; step?: string; sketch?: Sketch; shows?: string }>
type Tab = keyof typeof PAGES

const tabFromHash = (): Tab => {
  const h = location.hash.slice(1)
  return h in PAGES ? (h as Tab) : 'schedule'
}

function Seal() {
  return (
    <svg className="seal" viewBox="0 0 120 120" role="img" aria-label="Plan not calculated yet">
      <defs><path id="ring" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" /></defs>
      <circle cx="60" cy="60" r="59" />
      <text><textPath href="#ring" textLength="276" lengthAdjust="spacing">ShopPlan · plan not calculated · </textPath></text>
      <text className="mid" x="60" y="56" textAnchor="middle">No plan</text>
      <text className="mid" x="60" y="70" textAnchor="middle">yet</text>
    </svg>
  )
}

export default function App() {
  const [tab, setTab] = useState(tabFromHash)
  const [online, setOnline] = useState<boolean | null>(null)

  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    api('/health').then(() => setOnline(true), () => setOnline(false))
  }, [])

  const page = PAGES[tab]
  return (
    <>
      <header className="top">
        <div className="wordmark">ShopPlan</div>
        <nav className="tabs" aria-label="Sections">
          {Object.entries(PAGES).map(([id, p]) => (
            <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}>{p.label}</a>
          ))}
        </nav>
        <div className={`conn label ${online === null ? '' : online ? 'on' : 'off'}`} role="status">
          {online === null ? 'Connecting' : online ? 'Backend online' : 'Backend offline'}
        </div>
      </header>
      {/* the id makes each #tab link land on its page */}
      <main id={tab}>
        <div className="head">
          <h1>{page.label}</h1>
          <p>{page.intro}</p>
        </div>
        {'sketch' in page ? (
          <>
            <Plate>
              <EmptyState sketch={page.sketch} />
              {tab === 'schedule' && <Seal />}
            </Plate>
            <div className="plate-foot">
              <div><span className="label">Status</span><p>Not available yet</p></div>
              <div><span className="label">Arrives with</span><p>{page.step}</p></div>
              <div><span className="label">Will show</span><p>{page.shows}</p></div>
            </div>
          </>
        ) : (
          <ShopPage />
        )}
      </main>
    </>
  )
}
