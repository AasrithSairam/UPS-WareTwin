import { useEffect, useState } from 'react'
import { GUIDES } from './guides'
import { LiquidGlass } from './glass'

const TITLES = { home: 'Home', orders: 'Orders', map: 'Map', jobs: 'Jobs', crew: 'Crew', tracker: 'Tracker', tomorrow: 'Tomorrow', demand: 'Demand watch', surge: 'Surge planner', model: 'Data and model', setup: 'Setup', settings: 'Settings' }

export default function Guide({ page }) {
  const g = GUIDES[page]
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  if (!g) return null
  return (
    <>
      <p className="tip"><span>{g.what}</span> <button className="link plain" onClick={() => setOpen(true)}>Quick steps</button></p>
      {open && (
        <div className="drawer-wrap" onClick={() => setOpen(false)}>
          <LiquidGlass as="aside" className="drawer" radius={24} bevelDepth={16} scale={40} role="dialog" aria-label={`Help for ${TITLES[page]}`} onClick={(e) => e.stopPropagation()}>
            <button className="drawer-x" onClick={() => setOpen(false)} aria-label="Close help">Close</button>
            <h2>{TITLES[page]}</h2>
            <p className="drawer-what">{g.what}</p>
            <ol className="steps">
              {g.steps.map((s, i) => <li key={i} style={{ animationDelay: 0.08 * i + 0.1 + 's' }}><i>{i + 1}</i><span>{s}</span></li>)}
            </ol>
            <p className="drawer-more">{g.more}</p>
            <button className="btn alt" onClick={() => { setOpen(false); window.location.hash = '#help' }}>How WareTwin works</button>
          </LiquidGlass>
        </div>
      )}
    </>
  )
}
