import { useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { loadLayout, mmss, savedWarehouse } from './layout'
import Guide from './Guide'
import { PaceBar } from './ui'

const PAGE = 50
const dayOf = (iso) => new Date(iso).toLocaleDateString('en-CA')

export default function PastData() {
  const wid = savedWarehouse()
  const [layout, setLayout] = useState({ boxes: [], trucks: [], workers: [] })
  const [jobs, setJobs] = useState(null)
  const [worker, setWorker] = useState('')
  const [day, setDay] = useState('')
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([loadLayout(wid), api.list('jobs', '?all=true')])
      .then(([l, j]) => { setLayout(l); setJobs(j) })
      .catch((e) => setError('Cannot load the past jobs. ' + e.message))
  }, [])

  const box = (id) => layout.boxes.find((b) => b.id === id)
  const wname = (id) => layout.workers.find((w) => w.id === id)?.name ?? '-'
  const tname = (id) => layout.trucks.find((t) => t.id === id)?.name ?? '-'

  const mine = useMemo(() => (jobs || []).filter((j) => j.status === 'DONE' && j.startedAt && box(j.boxId)), [jobs, layout])
  const days = useMemo(() => [...new Set(mine.map((j) => dayOf(j.startedAt)))].sort().reverse(), [mine])
  const shown = mine.filter((j) => (!worker || String(j.workerId) === worker) && (!day || dayOf(j.startedAt) === day))

  const perWorker = useMemo(() => {
    const m = new Map()
    for (const j of mine) {
      if (!j.workerId || !j.expectedSeconds || !j.actualSeconds) continue
      const e = m.get(j.workerId) || { n: 0, exp: 0, act: 0 }
      e.n++; e.exp += j.expectedSeconds; e.act += j.actualSeconds
      m.set(j.workerId, e)
    }
    return [...m.entries()].map(([id, e]) => ({ id, ...e, pace: e.act / e.exp })).sort((a, b) => a.pace - b.pace)
  }, [mine])

  const sampleCount = mine.filter((j) => j.sample).length
  const pages = Math.max(1, Math.ceil(shown.length / PAGE))
  const view = shown.slice(page * PAGE, page * PAGE + PAGE)

  function download() {
    const head = ['Date', 'Start', 'Worker', 'Box', 'Truck', 'Walk (m)', 'Priority', 'Expected (s)', 'Actual (s)', 'Type']
    const rows = shown.map((j) => [dayOf(j.startedAt), new Date(j.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), wname(j.workerId), box(j.boxId)?.label, tname(j.truckId), j.walkMeters, j.priority, j.expectedSeconds, j.actualSeconds, j.sample ? 'sample' : 'real'])
    const csv = [head, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    a.download = 'waretwin-past-jobs.csv'
    a.click()
  }

  return (
    <div>
      <div className="pagehead">
        <div>
          <h1>Past data</h1>
          <p className="sub">The exact jobs WareTwin learned from. Each row is one box carried to one truck by one worker.</p>
        </div>
        <button className="btn alt" onClick={download} disabled={!shown.length}>Download these rows</button>
      </div>
      <Guide page="past" />
      {error && <p className="msg">{error}</p>}
      {!jobs && !error && <div className="card"><p className="empty">Loading...</p></div>}

      {jobs && (
        <>
          <div className="card warnbox">
            <p><b>{sampleCount}</b> of these {mine.length} jobs are generated sample data, made by the demo loader from simple rules: walking distance, floor, heavy boxes, the hour, and a different speed for each worker. They are not from a real warehouse.
              Jobs from real taps are marked "real".</p>
          </div>

          <div className="card">
            <h2>Each worker, in the sample history</h2>
            <p className="hint" style={{ marginTop: 0 }}>Real time compared with the expected time for the same jobs. The middle line is normal.</p>
            <table>
              <thead><tr><th>Worker</th><th>Jobs</th><th>Speed</th></tr></thead>
              <tbody>{perWorker.map((w) => <tr key={w.id}><td>{wname(w.id)}</td><td>{w.n}</td><td><PaceBar pace={w.pace} /></td></tr>)}</tbody>
            </table>
          </div>

          <div className="card">
            <div className="actions" style={{ marginBottom: 12 }}>
              <select className="searchbox" value={worker} onChange={(e) => { setWorker(e.target.value); setPage(0) }}>
                <option value="">All workers</option>
                {layout.workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
              <select className="searchbox" value={day} onChange={(e) => { setDay(e.target.value); setPage(0) }}>
                <option value="">All days ({days.length})</option>
                {days.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <span className="hint2">{shown.length} jobs</span>
            </div>
            <table>
              <thead><tr><th>Date</th><th>Worker</th><th>Box</th><th>Truck</th><th>Walk</th><th>Expected</th><th>Actual</th><th>Type</th></tr></thead>
              <tbody>
                {view.map((j) => (
                  <tr key={j.id}>
                    <td>{dayOf(j.startedAt)} <span className="hint2">{new Date(j.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></td>
                    <td>{wname(j.workerId)}</td><td>{box(j.boxId)?.label}</td><td>{tname(j.truckId)}</td>
                    <td>{j.walkMeters != null ? j.walkMeters + ' m' : '-'}</td>
                    <td className="code">{mmss(j.expectedSeconds)}</td><td className="code">{mmss(j.actualSeconds)}</td>
                    <td><span className={'state ' + (j.sample ? '' : 'free')}>{j.sample ? 'sample' : 'real'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="actions" style={{ marginTop: 12 }}>
              <button className="btn alt sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
              <span className="hint2">Page {page + 1} of {pages}</span>
              <button className="btn alt sm" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
