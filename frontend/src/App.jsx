import { useEffect, useState } from 'react'
import './App.css'
import { api, token } from './api'
import Setup from './Setup'
import Jobs from './Jobs'
import Phone from './Phone'
import Login from './Login'
import WarehouseMap from './Map'
import Tracker from './Tracker'
import Model from './Model'
import Crew from './Crew'
import Surge from './Surge'
import Demand from './Demand'
import Tomorrow from './Tomorrow'
import Settings from './Settings'
import Dashboard from './Dashboard'
import HelpPage from './HelpPage'
import Orders from './Orders'
import Stock from './Stock'
import PastData from './PastData'
import Stickers from './Stickers'

const PAGES = [['home', 'Home', Dashboard], ['orders', 'Orders', Orders], ['stock', 'Stock', Stock], ['past', 'Past data', PastData], ['stickers', 'NFC stickers', Stickers], ['map', 'Map', WarehouseMap], ['jobs', 'Jobs', Jobs], ['crew', 'Crew', Crew], ['tomorrow', 'Tomorrow', Tomorrow], ['demand', 'Demand watch', Demand], ['surge', 'Surge planner', Surge], ['tracker', 'Tracker', Tracker], ['model', 'Data and model', Model], ['setup', 'Setup', Setup], ['settings', 'Settings', Settings], ['help', 'How it works', HelpPage]]
const NAV = [
  { group: 'Today', items: ['home', 'orders', 'stock', 'map', 'crew'] },
  { group: 'Plan ahead', items: ['tomorrow', 'demand', 'surge'] },
  { group: 'More', fold: true, items: ['jobs', 'stickers', 'past', 'tracker', 'model', 'setup', 'settings'] },
  { group: 'Help', items: ['help'] },
]
const nameOf = (id) => PAGES.find((p) => p[0] === id)[1]

export default function App() {
  const path = window.location.pathname
  const [page, setPage] = useState(window.location.hash.replace('#', '') || 'home')
  const [user, setUser] = useState(null)
  const [folded, setFolded] = useState(true)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    const onHash = () => setPage(window.location.hash.replace('#', '') || 'home')
    const onOut = () => setUser(null)
    window.addEventListener('hashchange', onHash)
    window.addEventListener('logged-out', onOut)
    if (token.get()) api.list('auth/me').then(setUser).catch(() => token.clear()).finally(() => setChecked(true))
    else setChecked(true)
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener('logged-out', onOut) }
  }, [])

  async function logout() {
    try { await api.save('auth/logout') } catch {  }
    token.clear()
    setUser(null)
  }

  if (!checked) return null
  if (!user) return <Login onLogin={setUser} />

  const onPhonePath = path.startsWith('/tap/') || path.startsWith('/phone')
  if (user.role === 'WORKER' || onPhonePath) {
    return <Phone user={user} code={path.startsWith('/tap/') ? decodeURIComponent(path.slice(5)) : null} onLogout={logout} />
  }

  const Current = (PAGES.find((p) => p[0] === page) ?? PAGES[0])[2]
  return (
    <div className="shell">
      <aside className="side">
        <div className="brand">
          <b>WareTwin</b>
          <span>Warehouse digital twin</span>
        </div>
        <nav className="nav">
          {NAV.map((g) => {
            const open = !g.fold || !folded || g.items.includes(page)
            return (
              <div key={g.group}>
                {g.fold
                  ? <button className={'group fold' + (open ? ' open' : '')} onClick={() => setFolded(!folded)} aria-expanded={open}>{g.group}<i /></button>
                  : <div className="group">{g.group}</div>}
                {open && <div className="items">{g.items.map((id) => <a key={id} className={page === id ? 'on' : ''} href={'#' + id}>{nameOf(id)}</a>)}</div>}
              </div>
            )
          })}
        </nav>
        <div className="who">
          <div>{user.name}</div>
          <button onClick={logout}>Log out</button>
        </div>
      </aside>
      <main className="main">
        <div className="tape" key={'tape-' + page} />
        <div className="route" key={page}><Current /></div>
      </main>
    </div>
  )
}
