import { useEffect, useState } from 'react'
import { api } from './api'
import { loadLayout, mmss, savedWarehouse } from './layout'
import { DrainBar } from './Crew'
import Explain from './Explain'
import Guide from './Guide'
import { PaceBar } from './ui'

const PRIORITIES = [['URGENT', 'Urgent'], ['NORMAL', 'Normal'], ['LOW', 'Low']]
const STATUS_TEXT = { WAITING: 'Waiting', RUNNING: 'Running', DONE: 'Done' }

export default function Jobs() {
  const wid = savedWarehouse()
  const [layout, setLayout] = useState({ floors: [], shelves: [], boxes: [], trucks: [], workers: [] })
  const [jobs, setJobs] = useState([])
  const [form, setForm] = useState(() => {
    const pre = localStorage.getItem('prefillBox')
    localStorage.removeItem('prefillBox')
    return { boxId: pre || '', truckId: '', priority: 'NORMAL', workerId: 'auto', dueAt: '' }
  })
  const [explainId, setExplainId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [suggestion, setSuggestion] = useState(null)
  const [now, setNow] = useState(Date.now())

  async function refreshJobs() {
    setJobs(await api.list('jobs'))
  }

  useEffect(() => {
    loadLayout(wid).then(setLayout).catch(() => setError('Cannot reach the server. Is the backend running?'))
    refreshJobs().catch(() => {})
    const t1 = setInterval(() => refreshJobs().catch(() => {}), 3000)
    const t2 = setInterval(() => setNow(Date.now()), 1000)
    return () => { clearInterval(t1); clearInterval(t2) }
  }, [])

  const boxName = (id) => layout.boxes.find((b) => b.id === id)?.label ?? '#' + id
  const boxInfo = (id) => { const b = layout.boxes.find((x) => x.id === id); return b ? [b.client, b.product].filter(Boolean).join(', ') : '' }
  const truckName = (id) => layout.trucks.find((t) => t.id === id)?.name ?? '#' + id
  const workerName = (id) => (id ? layout.workers.find((w) => w.id === id)?.name ?? '#' + id : 'Not given yet')
  const shelfName = (shelfId) => {
    const s = layout.shelves.find((x) => x.id === shelfId)
    const f = s && layout.floors.find((x) => x.id === s.floorId)
    return s ? `Floor ${f?.number ?? '?'}, shelf ${s.name}` : ''
  }
  const mine = (j) => layout.boxes.some((b) => b.id === j.boxId)

  async function create(e) {
    e.preventDefault()
    setError(''); setNotice(''); setSuggestion(null)
    if (!form.boxId || !form.truckId) return setError('Please choose a box and a truck.')
    try {
      const auto = form.workerId === 'auto'
      const job = await api.save('jobs', {
        boxId: Number(form.boxId), truckId: Number(form.truckId), priority: form.priority,
        workerId: form.workerId && !auto ? Number(form.workerId) : null,
        dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null,
      })
      setForm({ ...form, boxId: '', dueAt: '' })
      if (auto) {
        const s = await api.list('crew/suggest', `?jobId=${job.id}`)
        if (s.chosenWorkerId) {
          await api.save('crew/assign', { jobId: job.id, workerId: s.chosenWorkerId })
          setNotice(`Job #${job.id} given to ${s.candidates.find((c) => c.selected)?.name}. ${s.reason}`)
        } else {
          setNotice(`Job #${job.id} created. ${s.reason} It will go to whoever taps the box first.`)
        }
      }
      refreshJobs()
    } catch (err) {
      setError('Could not create the job. ' + err.message)
    }
  }

  async function openSuggestion(job) {
    setError(''); setNotice('')
    try { setSuggestion({ job, ...(await api.list('crew/suggest', `?jobId=${job.id}`)) }) } catch (e) { setError(e.message) }
  }

  async function give(job, workerId) {
    try {
      await api.save('crew/assign', { jobId: job.id, workerId })
      setNotice(`Job #${job.id} given to ${workerName(workerId)}.`)
      setSuggestion(null)
      refreshJobs()
    } catch (e) { setError(e.message) }
  }

  async function remove(job) {
    if (!window.confirm('Delete this job?')) return
    await api.remove('jobs', job.id)
    refreshJobs()
  }

  const timeText = (j) => {
    if (j.status === 'DONE') return mmss(j.actualSeconds)
    if (j.status === 'RUNNING') return mmss((now - new Date(j.startedAt).getTime()) / 1000)
    return '-'
  }
  const lateText = (j) => {
    if (j.status !== 'DONE') return ''
    const d = j.actualSeconds - j.expectedSeconds
    return d > 0 ? `${mmss(d)} slower` : `${mmss(-d)} faster`
  }

  const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  const visible = jobs.filter(mine)
  const freeBoxes = layout.boxes.filter((b) => !jobs.some((j) => j.boxId === b.id && j.status !== 'DONE'))

  return (
    <div>
      <h1>Jobs</h1>
      <Guide page="jobs" />

      {!wid && <div className="card"><p className="empty">Choose a warehouse on the Setup screen first.</p></div>}

      {wid && (
        <>
          <div className="card">
            <h2>New job</h2>
            {layout.boxes.length === 0 || layout.trucks.length === 0 ? (
              <p className="empty">You need at least one box and one truck. Add them on the Setup screen.</p>
            ) : (
              <form className="form" onSubmit={create}>
                <label>Box
                  <select value={form.boxId} onChange={(e) => setForm({ ...form, boxId: e.target.value })}>
                    <option value="">Choose...</option>
                    {freeBoxes.map((b) => <option key={b.id} value={b.id}>{b.label}: {b.product || 'Box'}{b.client ? ' (' + b.client + ')' : ''}, {shelfName(b.shelfId)}</option>)}
                  </select>
                </label>
                <label>Truck
                  <select value={form.truckId} onChange={(e) => setForm({ ...form, truckId: e.target.value })}>
                    <option value="">Choose...</option>
                    {layout.trucks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <label>Priority
                  <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                    {PRIORITIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </label>
                <label>Give to
                  <select value={form.workerId} onChange={(e) => setForm({ ...form, workerId: e.target.value })}>
                    <option value="auto">Smart pick (recommended)</option>
                    <option value="">Whoever taps first</option>
                    {layout.workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                </label>
                <label>Due by (optional)
                  <input type="datetime-local" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
                </label>
                <button className="btn" type="submit">Create job</button>
              </form>
            )}
            {error && <p className="msg">{error}</p>}
            {notice && <p className="okmsg">{notice}</p>}
          </div>

          {explainId && <Explain jobId={explainId} boxLabel={boxName(jobs.find((j) => j.id === explainId)?.boxId)} onClose={() => setExplainId(null)} />}

          {suggestion && (
            <div className="card suggest">
              <h2>Who should take job #{suggestion.job.id} ({boxName(suggestion.job.boxId)} to {truckName(suggestion.job.truckId)})?</h2>
              <p className="hint">{suggestion.rule}</p>
              <p className="why"><b>{suggestion.reason}</b></p>
              <table>
                <thead><tr><th>Worker</th><th>Speed</th><th>Tiredness</th><th>Now</th><th>Note</th><th /></tr></thead>
                <tbody>
                  {suggestion.candidates.map((c) => (
                    <tr key={c.workerId} className={c.selected ? 'picked' : ''}>
                      <td>{c.name}{c.selected ? ' (suggested)' : ''}</td>
                      <td><PaceBar pace={c.pace} /></td>
                      <td><DrainBar value={c.drain} level={c.drainLevel} /></td>
                      <td>{c.state === 'WORKING' ? 'Working' : c.state === 'ON_BREAK' ? 'On break' : 'Free'}</td>
                      <td className="hint2">{c.note}</td>
                      <td><button className="btn sm" onClick={() => give(suggestion.job, c.workerId)}>Give job</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <button className="btn alt sm" onClick={() => setSuggestion(null)}>Close</button>
            </div>
          )}

          <div className="card">
            <h2>All jobs</h2>
            {visible.length === 0 ? (
              <p className="empty">No jobs yet.</p>
            ) : (
              <table>
                <thead>
                  <tr><th>#</th><th>Box</th><th>To truck</th><th>Priority</th><th>Worker</th><th>Due</th><th>Status</th><th>Expected</th><th>Time</th><th /><th /></tr>
                </thead>
                <tbody>
                  {visible.map((j) => (
                    <tr key={j.id}>
                      <td>{j.id}</td>
                      <td><b>{boxName(j.boxId)}</b><br /><span className="hint2">{boxInfo(j.boxId)}</span></td>
                      <td>{truckName(j.truckId)}</td>
                      <td>{PRIORITIES.find((p) => p[0] === j.priority)?.[1]}</td>
                      <td>{workerName(j.workerId)}</td>
                      <td className={'code' + (j.status !== 'DONE' && j.dueAt && now > new Date(j.dueAt).getTime() ? ' slow' : '')}>{j.dueAt ? clock(j.dueAt) : '-'}</td>
                      <td><span className={'tag ' + j.status.toLowerCase()}>{STATUS_TEXT[j.status]}</span></td>
                      <td className="code">{mmss(j.expectedSeconds)} {j.predictedBy === 'MODEL' && <span className="tag model">model</span>}</td>
                      <td className="code">{timeText(j)}</td>
                      <td className="hint2">{lateText(j)}</td>
                      <td>
                        <div className="row-actions">
                          {j.status === 'WAITING' && <button className="btn alt sm" onClick={() => openSuggestion(j)}>{j.workerId ? 'Change worker' : 'Suggest worker'}</button>}
                          <button className="btn alt sm" onClick={() => setExplainId(j.id)}>Why this time?</button>
                          <button className="btn danger sm" onClick={() => remove(j)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="hint">
              Expected time comes from the prediction model once it has learned from past jobs (tagged "model").
              Before that it is a simple rule: 90 seconds, plus 30 for each floor above the first, plus 20 for a heavy box. See Data and model.
            </p>
          </div>
        </>
      )}
    </div>
  )
}
