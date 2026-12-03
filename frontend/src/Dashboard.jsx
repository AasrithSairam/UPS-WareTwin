import { useEffect, useState } from 'react'
import { api } from './api'
import { loadLayout, rememberWarehouse, savedWarehouse } from './layout'
import { DrainBar } from './Crew'
import Guide from './Guide'
import { LiquidGlass, Count } from './glass'

const go = (page) => { window.location.hash = '#' + page }
const midnight = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString() }
const STATE_TEXT = { WORKING: 'Working', FREE: 'Free', ON_BREAK: 'On break' }

export default function Dashboard() {
  const [wh, setWh] = useState(null)
  const [boxIds, setBoxIds] = useState(null)
  const [jobs, setJobs] = useState([])
  const [crew, setCrew] = useState([])
  const [alerts, setAlerts] = useState([])
  const [board, setBoard] = useState(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const list = await api.list('warehouses')
        const w = list.find((x) => x.id === savedWarehouse()) || list[0]
        if (!w) { if (alive) { setWh(null); setReady(true) } return }
        if (w.id !== savedWarehouse()) rememberWarehouse(w.id)
        let ids = boxIds
        if (!ids) { const lay = await loadLayout(w.id); ids = new Set(lay.boxes.map((b) => b.id)); if (alive) setBoxIds(ids) }
        const [j, c, a, bd] = await Promise.all([
          api.list('jobs', '?all=true&since=' + encodeURIComponent(midnight())),
          api.list('crew', `?warehouseId=${w.id}`),
          api.list('alerts', `?warehouseId=${w.id}`).catch(() => []),
          api.list('orders/board', `?warehouseId=${w.id}`).catch(() => null),
        ])
        if (!alive) return
        setWh(w); setJobs(j.filter((x) => ids.has(x.boxId))); setCrew(c); setAlerts(a); setBoard(bd); setError(''); setReady(true)
      } catch (e) { if (alive) { setError('Cannot reach the server. ' + e.message); setReady(true) } }
    }
    load()
    const t = setInterval(load, 5000)
    return () => { alive = false; clearInterval(t) }
  }, [])

  const now = Date.now()
  const waiting = jobs.filter((j) => j.status === 'WAITING').length
  const running = jobs.filter((j) => j.status === 'RUNNING').length
  const doneJobs = jobs.filter((j) => j.status === 'DONE')
  const overdue = jobs.filter((j) => j.status !== 'DONE' && j.dueAt && new Date(j.dueAt).getTime() < now).length
  const pct = jobs.length ? Math.round((doneJobs.length / jobs.length) * 100) : 0
  const usable = doneJobs.filter((j) => j.expectedSeconds > 0 && j.actualSeconds > 0)
  const ratio = usable.length >= 5 ? usable.reduce((a, j) => a + j.actualSeconds, 0) / usable.reduce((a, j) => a + j.expectedSeconds, 0) : null
  const hasSample = jobs.some((j) => j.sample)
  const todays = (board?.orders || []).filter((o) => o.day === 'TODAY' || o.day === 'OVERDUE')
  const tired = [...crew].sort((a, b) => b.drain - a.drain).slice(0, 3)
  const count = (s) => crew.filter((m) => m.state === s).length

  if (ready && !wh && !error) {
    return (
      <div>
        <h1>Home</h1>
        <Guide page="home" />
        <div className="card"><p className="empty">Nothing is set up yet. Add a warehouse, then its shelves, boxes, trucks and workers.</p><button className="btn" onClick={() => go('setup')}>Open Setup</button></div>
      </div>
    )
  }

  return (
    <div>
      <div className="mapbar">
        <div>
          <h1>{wh ? wh.name : 'Home'}</h1>
          <p className="sub" style={{ marginBottom: 14 }}>
            {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
            {hasSample && <> &nbsp;<span className="tag">Includes sample jobs</span></>}
          </p>
        </div>
        <div className="pick">
          <button className="btn" onClick={() => go('jobs')}>New job</button>
          <button className="btn alt" onClick={() => go('map')}>Open the map</button>
        </div>
      </div>
      <Guide page="home" />
      {error && <p className="msg">{error}</p>}

      <div className="dash-tiles">
        <LiquidGlass className="tile" radius={16} scale={30}><span>Waiting</span><b><Count value={waiting} /></b></LiquidGlass>
        <LiquidGlass className="tile" radius={16} scale={30}><span>Running</span><b><Count value={running} /></b></LiquidGlass>
        <LiquidGlass className="tile" radius={16} scale={30}><span>Done today</span><b><Count value={doneJobs.length} /></b></LiquidGlass>
        <LiquidGlass className={'tile' + (overdue > 0 ? ' bad' : '')} radius={16} scale={30}><span>Overdue</span><b><Count value={overdue} /></b></LiquidGlass>
      </div>

      <div className="progress-wrap" aria-label={`Today is ${pct} percent done`}>
        <div className="progress"><i style={{ width: pct + '%' }} /></div>
        <span>{jobs.length ? `${doneJobs.length} of ${jobs.length} jobs done` : 'No jobs yet today'}</span>
      </div>

      <div className="card">
        <h2>Today's orders {board && <span className="hint2">{todays.filter((o) => o.status === 'DONE').length} of {todays.length} done</span>}</h2>
        {todays.length === 0 ? <p className="empty" style={{ padding: 0 }}>No orders leave today.</p> : (
          <table>
            <tbody>
              {todays.slice(0, 6).map((o) => (
                <tr key={o.id} className="clickrow" onClick={() => go('orders')}>
                  <td><b>{o.orderRef}</b> <span className="hint2">{o.client ? o.client + ' to ' : ''}{o.customer}</span></td>
                  <td>{o.total} boxes to {o.truck}</td>
                  <td style={{ width: 150 }}><div className="mini" style={{ width: '100%' }}><i style={{ width: (o.total ? Math.round((o.done / o.total) * 100) : 0) + '%' }} /></div></td>
                  <td><span className={'tag ' + (o.status === 'DONE' ? 'st-free' : o.status === 'IN_PROGRESS' ? 'st-working' : '')}>{o.status === 'DONE' ? 'Done' : o.status === 'IN_PROGRESS' ? 'In progress' : 'Not released'}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <button className="link plain" onClick={() => go('orders')}>Open orders</button>
      </div>

      <div className="dash-cols">
        <div className="card">
          <h2>Needs attention {alerts.length > 0 && <span className="count bad">{alerts.length}</span>}</h2>
          {alerts.length === 0 ? <p className="empty" style={{ padding: 0 }}>Nothing needs attention right now.</p> : (
            <ul className="alerts">
              {alerts.slice(0, 5).map((a, i) => (
                <li key={i} className={'alert ' + a.level} onClick={() => go('map')}>
                  <b>{a.title}</b><span>{a.detail}</span>
                </li>
              ))}
            </ul>
          )}
          {alerts.length > 5 && <button className="link plain" onClick={() => go('map')}>See all {alerts.length} on the map</button>}
        </div>

        <div className="card">
          <h2>Crew right now</h2>
          <div className="crew-line">
            <span><b>{count('WORKING')}</b> working</span>
            <span><b>{count('FREE')}</b> free</span>
            <span><b>{count('ON_BREAK')}</b> on break</span>
          </div>
          {tired.length > 0 && <h3>Most tired</h3>}
          {tired.map((m) => (
            <div key={m.workerId} className="tired-row">
              <span>{m.name} <small className="hint2">{STATE_TEXT[m.state]}</small></span>
              <DrainBar value={m.drain} level={m.drainLevel} />
            </div>
          ))}
          <button className="link plain" onClick={() => go('crew')}>See the whole crew</button>
        </div>
      </div>

      <div className="card">
        <h2>Are the time estimates right?</h2>
        {ratio === null
          ? <p className="empty" style={{ padding: 0 }}>This needs at least 5 finished jobs today.</p>
          : (
            <p className="bigline">
              Jobs finished in <b>{Math.round(ratio * 100)}%</b> of the expected time.{' '}
              <span className="hint2">{ratio < 0.97 ? 'Faster than expected.' : ratio > 1.05 ? 'Slower than expected.' : 'Close to what was expected.'}</span>
            </p>
          )}
        <button className="link plain" onClick={() => go('tomorrow')}>Plan tomorrow</button>
      </div>
    </div>
  )
}
