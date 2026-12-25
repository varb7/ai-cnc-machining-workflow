import { useEffect, useState } from 'react'
import { api } from './api'
import { ErrorBoundary } from './components/ErrorBoundary'
import { BackplotPage } from './pages/backplot/BackplotPage'
import { FloorPage } from './pages/floor/FloorPage'
import { JobsPage } from './pages/jobs/JobsPage'
import { PartsPage } from './pages/parts/PartsPage'
import { SchedulePage } from './pages/schedule/SchedulePage'
import { ShopPage } from './pages/shop/ShopPage'
import { mayLeave } from './panel'
import { useFresh } from './useFresh'

const PAGES = {
  schedule: {
    label: 'Schedule',
    intro: 'Every open job on its machine, working day by working day, with a planned finish date.',
  },
  jobs: {
    label: 'Jobs',
    intro: 'Customer orders in the order they should run, each split into operations on a machine.',
  },
  floor: {
    label: 'Floor log',
    intro: 'Start and stop setups and runs, and count the parts made. What is logged moves the plan.',
  },
  parts: {
    label: 'Parts',
    intro: 'Every part the shop has made, with the times it really took. Start a repeat order from them.',
  },
  backplot: {
    label: 'Backplot',
    intro: 'Paste a lathe program to see its tool path, how long one run takes, and anything it asks that the machine cannot do.',
  },
  shop: {
    label: 'Shop',
    intro: 'Machines, operators and the shift calendar: the capacity every plan is built on.',
  },
} satisfies Record<string, { label: string; intro: string }>
type Tab = keyof typeof PAGES

// "#jobs/12" opens job 12 on the Jobs tab
const tabFromHash = (): Tab => {
  const h = location.hash.slice(1).split('/')[0]
  return h in PAGES ? (h as Tab) : 'schedule'
}

export default function App() {
  const [tab, setTab] = useState(tabFromHash)
  const [online, setOnline] = useState<boolean | null>(null)

  useEffect(() => {
    const onHash = () => setTab(tabFromHash())
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  const check = () => { api('/health').then(() => setOnline(true), () => setOnline(false)) }
  useEffect(check, [])
  useFresh(check, 20_000) // the status follows the backend, not only how it was at first

  const page = PAGES[tab]
  return (
    <>
      <header className="top">
        <div className="wordmark">ShopPlan</div>
        <nav className="tabs" aria-label="Sections">
          {Object.entries(PAGES).map(([id, p]) => (
            <a key={id} href={`#${id}`} onClick={e => { if (tab !== id && !mayLeave()) e.preventDefault() }}
              aria-current={tab === id ? 'page' : undefined}>{p.label}</a>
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
          {tab === 'schedule' && <a className="btn" href="#jobs/new">New job</a>}
        </div>
        <ErrorBoundary key={tab}>
          {tab === 'schedule' ? <SchedulePage /> : tab === 'jobs' ? <JobsPage /> : tab === 'floor' ? <FloorPage />
            : tab === 'parts' ? <PartsPage /> : tab === 'backplot' ? <BackplotPage /> : <ShopPage />}
        </ErrorBoundary>
      </main>
    </>
  )
}
