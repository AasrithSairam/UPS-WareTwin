import { useEffect, useState } from 'react'
import { api } from './api'
import { loadLayout, mmss, savedWarehouse } from './layout'
import Guide from './Guide'
import { Count } from './glass'

export default function Tracker() {
  const wid = savedWarehouse()
  const [layout, setLayout] = useState({ floors: [], shelves: [], boxes: [], trucks: [], workers: [] })
  const [jobs, setJobs] = useState([])
  const [error, setError] = useState('')
  const [range, setRange] = useState('today')

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const start = new Date()
        start.setHours(0, 0, 0, 0)
        if (range !== 'today' && range !== 'all') start.setDate(start.getDate() - Number(range))
        const query = '?all=true' + (range === 'all' ? '' : '&since=' + start.toISOString())
        const [lay, all] = await Promise.all([loadLayout(wid), api.list('jobs', query)])
        if (alive) { setLayout(lay); setJobs(all); setError('') }
      } catch (e) {
        if (alive) setError('Cannot reach the server. ' + e.message)
      }
    }
    load()
    const t = setInterval(load, 4000)
    return () => { alive = false; clearInterval(t) }
  }, [range])

  const boxIds = new Set(layout.boxes.map((b) => b.id))
  const mine = jobs.filter((j) => boxIds.has(j.boxId))
  const done = mine.filter((j) => j.status === 'DONE')
  const running = mine.filter((j) => j.status === 'RUNNING').length
  const waiting = mine.filter((j) => j.status === 'WAITING').length

  const boxName = (id) => layout.boxes.find((b) => b.id === id)?.label ?? '#' + id
  const workerName = (id) => layout.workers.find((w) => w.id === id)?.name ?? '#' + id
  const diff = (j) => j.actualSeconds - j.expectedSeconds
  const pct = (j) => Math.round((diff(j) / j.expectedSeconds) * 100)

  const sum = (arr, f) => arr.reduce((a, x) => a + f(x), 0)
  const avgActual = done.length ? sum(done, (j) => j.actualSeconds) / done.length : 0
  const onTime = done.filter((j) => diff(j) <= 0).length
  const overall = done.length ? sum(done, (j) => j.actualSeconds) / sum(done, (j) => j.expectedSeconds) : null

  const perWorker = layout.workers.map((w) => {
    const ds = done.filter((j) => j.workerId === w.id)
    if (ds.length === 0) return { w, n: 0 }
    const pace = sum(ds, (j) => j.actualSeconds) / sum(ds, (j) => j.expectedSeconds)
    return { w, n: ds.length, avg: sum(ds, (j) => j.actualSeconds) / ds.length, pace }
  }).filter((x) => x.n > 0).sort((a, b) => a.pace - b.pace)

  const recent = done.slice(0, 12).reverse()
  const maxBar = Math.max(1, ...recent.map((j) => Math.max(j.expectedSeconds, j.actualSeconds)))
  const paceWord = (p) => (p < 0.9 ? 'Faster than expected' : p <= 1.1 ? 'About as expected' : 'Slower than expected')

  return (
    <div>
      <h1>Tracker</h1>
      <Guide page="tracker" />
      <div className="mapbar">
        <div className="pick">
          <select value={range} onChange={(e) => setRange(e.target.value)}>
            <option value="today">Today</option>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="all">All time</option>
          </select>
          {done.some((j) => j.sample) && <span className="hint2">Includes sample history (generated, not real taps).</span>}
        </div>
      </div>
      {error && <p className="msg">{error}</p>}

      <div className="stats">
        <div className="stat"><span>Jobs finished</span><b><Count value={done.length} /></b></div>
        <div className="stat"><span>Running now</span><b><Count value={running} /></b></div>
        <div className="stat"><span>Waiting</span><b><Count value={waiting} /></b></div>
        <div className="stat"><span>Average time</span><b><Count value={done.length ? mmss(avgActual) : '-'} /></b></div>
        <div className="stat"><span>At or under expected</span><b>{done.length ? `${onTime} of ${done.length}` : '-'}</b></div>
        <div className="stat"><span>Overall pace</span><b>{overall ? <Count value={overall} decimals={2} /> : '-'}</b></div>
      </div>

      {done.length === 0 ? (
        <div className="card"><p className="empty">No finished jobs in this period. When a worker taps a box and then a truck, the job appears here. You can also choose a longer period above.</p></div>
      ) : (
        <>
          <div className="card">
            <h2>Expected and real time, latest jobs</h2>
            <div className="bars">
              {recent.map((j) => (
                <div key={j.id} className="barcol" title={`Job ${j.id}: expected ${mmss(j.expectedSeconds)}, real ${mmss(j.actualSeconds)}`}>
                  <div className="pair">
                    <div className="bar exp" style={{ height: (j.expectedSeconds / maxBar) * 100 + '%' }} />
                    <div className={'bar act' + (diff(j) > 0 ? ' over' : '')} style={{ height: (j.actualSeconds / maxBar) * 100 + '%' }} />
                  </div>
                  <span>#{j.id}</span>
                </div>
              ))}
            </div>
            <div className="legend-inline"><i className="exp" /> Expected <i className="act" /> Real, on time <i className="act over" /> Real, slower</div>
          </div>

          <div className="card">
            <h2>Workers</h2>
            <table>
              <thead><tr><th>Worker</th><th>Jobs done</th><th>Average time</th><th>Pace score</th><th>Meaning</th></tr></thead>
              <tbody>
                {perWorker.map(({ w, n, avg, pace }) => (
                  <tr key={w.id}>
                    <td>{w.name}</td><td>{n}</td><td className="code">{mmss(avg)}</td>
                    <td className="code">{pace.toFixed(2)}</td><td>{paceWord(pace)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">Pace score is real time divided by expected time. 1.00 means exactly as expected, and lower means faster.</p>
          </div>

          <div className="card">
            <h2>Finished jobs{done.length > 40 ? ' (latest 40)' : ''}</h2>
            <table>
              <thead><tr><th>#</th><th>Box</th><th>Worker</th><th>Expected</th><th>Real</th><th>Difference</th></tr></thead>
              <tbody>
                {done.slice(0, 40).map((j) => (
                  <tr key={j.id}>
                    <td>{j.id}</td><td>{boxName(j.boxId)}</td><td>{workerName(j.workerId)}</td>
                    <td className="code">{mmss(j.expectedSeconds)}</td><td className="code">{mmss(j.actualSeconds)}</td>
                    <td className={diff(j) > 0 ? 'slow' : 'fast'}>
                      {diff(j) > 0 ? `${mmss(diff(j))} slower` : `${mmss(-diff(j))} faster`} ({pct(j) > 0 ? '+' : ''}{pct(j)}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint">Expected time comes from the prediction model once it has been trained (see Data and model). Before that it is a simple starting rule.</p>
          </div>
        </>
      )}
    </div>
  )
}
