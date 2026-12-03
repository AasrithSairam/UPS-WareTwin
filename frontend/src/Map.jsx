import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { loadLayout, mmss, rememberWarehouse, savedWarehouse } from './layout'
import { createMap } from './warehouse3d'
import Guide from './Guide'

const PRIORITY = { URGENT: 'Urgent', NORMAL: 'Normal', LOW: 'Low' }
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export default function WarehouseMap() {
  const host = useRef(null)
  const map = useRef(null)
  const [warehouses, setWarehouses] = useState([])
  const [wid, setWid] = useState(savedWarehouse())
  const [layout, setLayout] = useState({ floors: [], shelves: [], boxes: [], trucks: [], workers: [] })
  const [jobs, setJobs] = useState([])
  const [crew, setCrew] = useState([])
  const [alerts, setAlerts] = useState([])
  const [floor, setFloor] = useState('all')
  const [routes, setRoutes] = useState(false)
  const [selected, setSelected] = useState(null)
  const [hover, setHover] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState('')
  const [noWebgl, setNoWebgl] = useState(false)

  useEffect(() => {
    try {
      map.current = createMap(host.current, { onSelect: setSelected, onHover: setHover })
    } catch {
      setNoWebgl(true)
    }
    return () => { map.current?.dispose(); map.current = null }
  }, [])

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const list = await api.list('warehouses')
        const use = list.find((w) => w.id === wid)?.id ?? list[0]?.id ?? null
        if (use !== wid) { setWid(use); rememberWarehouse(use) }
        const [lay, allJobs, members, notes] = await Promise.all([
          loadLayout(use),
          api.list('jobs'),
          use ? api.list('crew', `?warehouseId=${use}`) : [],
          use ? api.list('alerts', `?warehouseId=${use}`).catch(() => []) : [],
        ])
        if (!alive) return
        setWarehouses(list); setLayout(lay); setJobs(allJobs); setCrew(members); setAlerts(notes); setError('')
      } catch (e) {
        if (alive) setError('Cannot reach the server. ' + e.message)
      }
    }
    load()
    const t = setInterval(load, 3000)
    const c = setInterval(() => setNow(Date.now()), 1000)
    return () => { alive = false; clearInterval(t); clearInterval(c) }
  }, [wid])

  useEffect(() => { map.current?.setCrew(crew) }, [crew])
  useEffect(() => { map.current?.setData(layout, jobs) }, [layout, jobs])
  useEffect(() => { map.current?.setFloor(floor === 'all' ? 'all' : Number(floor)) }, [floor])
  useEffect(() => { map.current?.setRoutes(routes) }, [routes])
  useEffect(() => { map.current?.select(selected) }, [selected])

  const boxIds = new Set(layout.boxes.map((b) => b.id))
  const myJobs = jobs.filter((j) => boxIds.has(j.boxId))
  const floorNo = (id) => layout.floors.find((f) => f.id === id)?.number
  const boxInfo = (id) => {
    const b = layout.boxes.find((x) => x.id === id)
    const s = b && layout.shelves.find((x) => x.id === b.shelfId)
    return b && s ? { ...b, where: `Floor ${floorNo(s.floorId)}, shelf ${s.name}, bay ${b.bay}` } : null
  }
  const truckName = (id) => layout.trucks.find((t) => t.id === id)?.name ?? '?'
  const workerName = (id) => layout.workers.find((w) => w.id === id)?.name ?? '?'
  const jobOfBox = (id) => myJobs.find((j) => j.boxId === id && j.status !== 'DONE')
  const lastDone = (id) => myJobs.find((j) => j.boxId === id && j.status === 'DONE')
  const runningOf = (wId) => myJobs.find((j) => j.workerId === wId && j.status === 'RUNNING')
  const doneCount = (wId) => myJobs.filter((j) => j.workerId === wId && j.status === 'DONE').length
  const crewOf = (wId) => crew.find((m) => m.workerId === wId)
  const elapsed = (j) => (now - new Date(j.startedAt).getTime()) / 1000

  function pick(sel) { setSelected(sel); map.current?.select(sel) }

  function openAlert(a) {
    if (a.jobId) {
      const j = jobs.find((x) => x.id === a.jobId)
      if (j) return pick({ type: 'box', id: j.boxId })
    }
    if (a.workerId) pick({ type: 'worker', id: a.workerId })
  }

  function newJobFor(boxId) {
    localStorage.setItem('prefillBox', String(boxId))
    window.location.hash = '#jobs'
  }

  const hoverText = () => {
    if (!hover) return ''
    if (hover.kind === 'box') { const b = boxInfo(hover.id); return b ? `${b.label}, ${b.where}` : '' }
    const j = runningOf(hover.id)
    const c = crewOf(hover.id)
    const what = c?.state === 'ON_BREAK' ? 'on a break' : j ? 'carrying ' + (boxInfo(j.boxId)?.label ?? 'a box') : 'free'
    return `${workerName(hover.id)}, ${what}${c ? `, drain ${c.drain}` : ''}`
  }

  const detail = () => {
    if (!selected) return <p className="empty">Click a box or a worker on the map to see its details.</p>
    if (selected.type === 'box') {
      const b = boxInfo(selected.id)
      if (!b) return null
      const j = jobOfBox(selected.id)
      const done = lastDone(selected.id)
      const due = j?.dueAt ? new Date(j.dueAt).getTime() : null
      const late = due && now > due
      const finishAt = j && j.status === 'RUNNING' && j.startedAt && j.expectedSeconds ? new Date(j.startedAt).getTime() + j.expectedSeconds * 1000 : null
      return (
        <>
          <div className="boxhead">
            <b>{b.label}</b>
            <span className={'tag ' + (j ? j.status.toLowerCase() : '')}>{j ? (j.status === 'RUNNING' ? 'On the move' : 'Job waiting') : 'No open job'}</span>
          </div>
          <div className="kv">
            <div><span>Where</span><b>{b.where}</b></div>
            <div><span>Company</span><b>{b.client || 'Not entered'}</b></div>
            <div><span>Product</span><b>{b.product || 'Not entered'}</b></div>
            <div><span>Order</span><b>{b.orderRef || 'Not entered'}</b></div>
            <div><span>Weight</span><b>{b.heavy ? 'Heavy' : 'Normal'}{b.weightKg ? `, ${b.weightKg} kg` : ''}</b></div>
            <div><span>Sticker code</span><b className="code">{b.nfcCode || 'not set'}</b></div>
          </div>
          {j ? (
            <>
              <h3>Its job</h3>
              <div className="kv">
                <div><span>Goes to</span><b>{truckName(j.truckId)}</b></div>
                <div><span>Priority</span><b>{PRIORITY[j.priority] ?? j.priority}</b></div>
                <div><span>Assigned to</span><b>{j.workerId ? workerName(j.workerId) : 'Nobody yet'}</b></div>
                {j.dueAt && <div><span>Due on the truck</span><b className={late ? 'slow' : ''}>{clock(j.dueAt)}{late ? ' (late)' : ''}</b></div>}
                <div><span>Expected to take</span><b className="code">{mmss(j.expectedSeconds)}</b></div>
                {j.status === 'RUNNING' && <div><span>Running for</span><b className="code">{mmss(elapsed(j))}</b></div>}
                {finishAt && <div><span>Expected on the truck</span><b>{clock(new Date(finishAt).toISOString())}</b></div>}
              </div>
            </>
          ) : (
            <>
              <p className="hint">Nothing is planned for this box.{done ? ` Last moved at ${clock(done.finishedAt)} by ${workerName(done.workerId)}, in ${mmss(done.actualSeconds)}.` : ''}</p>
              <button className="btn" onClick={() => newJobFor(b.id)}>Create a job for this box</button>
            </>
          )}
        </>
      )
    }
    const w = layout.workers.find((x) => x.id === selected.id)
    if (!w) return null
    const j = runningOf(w.id)
    return (
      <div className="kv">
        <div><span>Worker</span><b>{w.name}</b></div>
        <div><span>Status</span><b>{crewOf(w.id)?.state === 'ON_BREAK' ? 'On a break' : j ? 'Working' : 'Free'}</b></div>
        {crewOf(w.id) && <div><span>Drain meter</span><b>{crewOf(w.id).drain} ({crewOf(w.id).drainLevel.toLowerCase()})</b></div>}
        {crewOf(w.id)?.enoughHistory && <div><span>Pace score</span><b>{crewOf(w.id).pace.toFixed(2)} ({crewOf(w.id).type})</b></div>}
        {j && <div><span>Job</span><b>{boxInfo(j.boxId)?.label} to {truckName(j.truckId)}</b></div>}
        {j && <div><span>Timer</span><b className="code">{mmss(elapsed(j))} of {mmss(j.expectedSeconds)}</b></div>}
        <div><span>Jobs finished</span><b>{doneCount(w.id)}</b></div>
      </div>
    )
  }

  return (
    <div>
      <h1>Map</h1>
      <Guide page="map" />

      <div className="mapbar">
        <div className="pick">
          {warehouses.map((w) => (
            <button key={w.id} className={'chip' + (w.id === wid ? ' on' : '')} onClick={() => { setWid(w.id); rememberWarehouse(w.id); setSelected(null) }}>{w.name}</button>
          ))}
        </div>
        <div className="pick">
          <select value={floor} onChange={(e) => setFloor(e.target.value)}>
            <option value="all">All floors</option>
            {[...layout.floors].sort((a, b) => a.number - b.number).map((f) => <option key={f.id} value={f.number}>Floor {f.number}</option>)}
          </select>
          <button className={'chip' + (routes ? ' on' : '')} onClick={() => setRoutes(!routes)}>Show routes</button>
          <button className="chip" onClick={() => map.current?.resetView()}>Reset view</button>
          <button className="chip" onClick={() => map.current?.topView()}>Top view</button>
        </div>
      </div>
      {error && <p className="msg">{error}</p>}

      <div className="maplayout">
        <div className="stage">
          <div ref={host} className="canvas-host" />
          {hover && <div className="tip3d" style={{ left: hover.x, top: hover.y }}>{hoverText()}</div>}
          {noWebgl && <div className="empty" style={{ padding: 24 }}>This browser cannot show 3D (WebGL is off).</div>}
          {wid && layout.boxes.length === 0 && layout.shelves.length === 0 && (
            <div className="stage-note">The warehouse is empty. Add floors, shelves and boxes on the Setup screen and they appear here.</div>
          )}
          {!wid && <div className="stage-note">No warehouse yet. Add one on the Setup screen.</div>}
        </div>

        <div className="side-panel">
          <div className="card">
            <h2>Needs attention {alerts.length > 0 && <span className="count bad">{alerts.length}</span>}</h2>
            {alerts.length === 0 ? <p className="empty" style={{ padding: 0 }}>Nothing needs attention right now.</p> : (
              <ul className="alerts">
                {alerts.map((a, i) => (
                  <li key={i} className={'alert ' + a.level} onClick={() => openAlert(a)}>
                    <b>{a.title}</b>
                    <span>{a.detail}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="card">
            <h2>{selected ? (selected.type === 'box' ? 'Box' : 'Worker') : 'Details'}</h2>
            {detail()}
          </div>
          <div className="card">
            <h2>Workers</h2>
            {layout.workers.length === 0 ? <p className="empty">No workers yet.</p> : (
              <table>
                <tbody>
                  {layout.workers.map((w) => {
                    const j = runningOf(w.id)
                    return (
                      <tr key={w.id} className="clickrow" onClick={() => pick({ type: 'worker', id: w.id })}>
                        <td>{w.name}</td>
                        <td className="hint2">{crewOf(w.id)?.state === 'ON_BREAK' ? 'On a break' : j ? `${boxInfo(j.boxId)?.label} to ${truckName(j.truckId)}` : 'Free'}</td>
                        <td className="code">{j ? mmss(elapsed(j)) : ''}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div className="card legend">
            <h2>Key</h2>
            <div><i style={{ background: '#f4c20d' }} /> Box with a waiting job</div>
            <div><i style={{ background: '#2f6690' }} /> Box being carried now</div>
            <div><i style={{ background: '#2f7d4f' }} /> Worker ring: fresh</div>
            <div><i style={{ background: '#f4c20d' }} /> Worker ring: getting tired</div>
            <div><i style={{ background: '#b3372e' }} /> Worker ring: very tired</div>
            <div><i style={{ background: '#7a8fa6' }} /> On a break (waits in the break area)</div>
            <p className="hint">A released order shows as glowing yellow boxes. The path line appears only when a worker taps the box and starts carrying it. Turn on "Show routes" to see every running path. Drag to turn the view, scroll to zoom.</p>
          </div>
        </div>
      </div>
    </div>
  )
}
