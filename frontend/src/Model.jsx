import { useEffect, useState } from 'react'
import { api, token } from './api'
import { loadLayout, mmss, savedWarehouse } from './layout'
import Guide from './Guide'
import { Count } from './glass'

const WORDS = {
  'Walking distance': 'How far the worker walks',
  Floor: 'Which floor the box is on',
  'Heavy box': 'Whether the box is heavy',
  'Time of day': 'What time of day it is',
}

export default function Model() {
  const wid = savedWarehouse()
  const [summary, setSummary] = useState(null)
  const [model, setModel] = useState(null)
  const [layout, setLayout] = useState({ floors: [], shelves: [], boxes: [], trucks: [], workers: [] })
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [ask, setAsk] = useState({ boxId: '', truckId: '', hour: '10' })
  const [answer, setAnswer] = useState(null)

  async function refresh() {
    try {
      const [s, m, lay] = await Promise.all([
        wid ? api.list('data/summary', `?warehouseId=${wid}`) : null, api.list('model'), loadLayout(wid),
      ])
      setSummary(s); setModel(m); setLayout(lay); setError('')
    } catch (e) {
      setError('Cannot reach the server. ' + e.message)
    }
  }
  useEffect(() => { refresh() }, [])

  async function run(name, work, done) {
    setBusy(name); setError(''); setMessage('')
    try {
      const r = await work()
      setMessage(done(r))
      await refresh()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy('')
    }
  }

  const makeSample = () => {
    if (summary?.sampleJobs > 0 && !window.confirm('This replaces the existing sample history for this warehouse. Continue?')) return
    run('sample', () => api.save('data/generate', { warehouseId: wid, days: 30 }), (r) => `Created ${r.created} sample jobs for the last 30 days.`)
  }
  const removeSample = () => {
    if (!window.confirm('Delete the sample jobs of this warehouse? Real taps are not touched.')) return
    run('delete', () => api.raw('DELETE', '/api/data/sample?warehouseId=' + wid), () => 'Sample jobs deleted.')
  }
  const train = () => run('train', () => api.save('model/train'), (r) => `Learned from ${r.jobsUsed} finished jobs.`)

  async function download() {
    setBusy('xls'); setError('')
    try {
      const res = await fetch('/api/data/export?warehouseId=' + wid, { headers: { Authorization: 'Bearer ' + token.get() } })
      if (!res.ok) throw new Error('Server said ' + res.status)
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url; a.download = 'waretwin_jobs.xlsx'; a.click()
      URL.revokeObjectURL(url)
    } catch (e) { setError('Could not download. ' + e.message) } finally { setBusy('') }
  }

  async function predict(e) {
    e.preventDefault()
    setAnswer(null); setError('')
    try {
      setAnswer(await api.save('model/predict', { boxId: Number(ask.boxId), truckId: Number(ask.truckId), hour: Number(ask.hour) }))
    } catch (err) { setError(err.message) }
  }

  const boxLabel = (b) => {
    const s = layout.shelves.find((x) => x.id === b.shelfId)
    const f = s && layout.floors.find((x) => x.id === s.floorId)
    return `${b.label} (floor ${f?.number ?? '?'}, shelf ${s?.name ?? '?'}, bay ${b.bay})`
  }
  const date = (iso) => (iso ? new Date(iso).toLocaleDateString() : '-')
  const trained = model?.ready
  const maxErr = trained ? Math.max(model.ruleErrorSeconds, model.modelErrorSeconds, 1) : 1
  const maxImp = trained ? Math.max(...Object.values(model.importance), 1) : 1

  return (
    <div>
      <h1>Data and model</h1>
      <Guide page="model" />
      {!wid && <div className="card"><p className="empty">Choose a warehouse on the Setup screen first.</p></div>}
      {error && <p className="msg">{error}</p>}
      {message && <p className="okmsg">{message}</p>}

      {wid && (
        <>
          <div className="card">
            <h2>1. Past jobs</h2>
            <div className="stats three">
              <div className="stat"><span>Finished jobs</span><b><Count value={summary?.finishedJobs ?? '-'} /></b></div>
              <div className="stat"><span>Sample (generated)</span><b><Count value={summary?.sampleJobs ?? '-'} /></b></div>
              <div className="stat"><span>Real (from taps)</span><b><Count value={summary?.realJobs ?? '-'} /></b></div>
            </div>
            {summary?.from && <p className="hint">History runs from {date(summary.from)} to {date(summary.to)}.</p>}
            <div className="form" style={{ marginTop: 12 }}>
              <button className="btn" disabled={!!busy} onClick={makeSample}>{busy === 'sample' ? 'Creating...' : 'Create one month of sample data'}</button>
              <button className="btn alt" disabled={!!busy || !summary?.finishedJobs} onClick={download}>{busy === 'xls' ? 'Preparing...' : 'Download as Excel'}</button>
              <button className="link" disabled={!!busy || !summary?.sampleJobs} onClick={removeSample}>Delete sample jobs</button>
            </div>
            <p className="hint">
              Sample jobs are made up by the system from simple rules (walking, climbing, heavy boxes, slow start and after-lunch hours, each worker's own speed, a little luck).
              They are only there so the model has something to learn from on day one. They are marked as sample and are never mixed up with real taps. The warehouse needs at least one box, one truck and one worker.
            </p>
          </div>

          <div className="card">
            <h2>2. Prediction model</h2>
            <div className="form">
              <button className="btn" disabled={!!busy} onClick={train}>{busy === 'train' ? 'Learning...' : trained ? 'Learn again' : 'Learn from past jobs'}</button>
              <span className="hint2">{trained ? `Last learned ${new Date(model.trainedAt).toLocaleString()} from ${model.jobsUsed} jobs.` : `Needs at least ${model?.minJobs ?? 60} finished jobs.`}</span>
            </div>

            {trained && (
              <>
                <h3>How good is it?</h3>
                <p className="hint">
                  The model learned from the older 80% of the jobs, then guessed the newest {model.testJobs} jobs it had never seen. Here is how far off each method was, on average.
                </p>
                <div className="hbars">
                  <div className="hrow"><span>Old simple rule</span><div className="track"><div className="fill rule" style={{ width: (model.ruleErrorSeconds / maxErr) * 100 + '%' }} /></div><b>{model.ruleErrorSeconds} s off</b></div>
                  <div className="hrow"><span>Learned model</span><div className="track"><div className="fill model" style={{ width: (model.modelErrorSeconds / maxErr) * 100 + '%' }} /></div><b>{model.modelErrorSeconds} s off</b></div>
                </div>
                <p><b>{model.improvementPercent}% closer</b> than the old rule. Score for the model: {model.r2} out of 1.0 (1.0 would be perfect).</p>

                <h3>What decides how long a job takes?</h3>
                <div className="hbars">
                  {Object.entries(model.importance).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
                    <div className="hrow" key={k}><span>{WORDS[k] ?? k}</span><div className="track"><div className="fill model" style={{ width: (v / maxImp) * 100 + '%' }} /></div><b>{v}%</b></div>
                  ))}
                </div>
                <p className="hint">The model does not look at who the worker is. It estimates the normal time for the task, so each worker's pace score (real time divided by normal time) stays a fair comparison.</p>

                <h3>Examples it had never seen</h3>
                <table>
                  <thead><tr><th>Job</th><th>Real time</th><th>Model said</th><th>Old rule said</th></tr></thead>
                  <tbody>
                    {model.examples.map((e) => (
                      <tr key={e.jobId}><td>#{e.jobId}</td><td className="code">{mmss(e.actual)}</td><td className="code">{mmss(e.model)}</td><td className="code">{mmss(e.rule)}</td></tr>
                    ))}
                  </tbody>
                </table>
                <p className="hint">
                  New jobs now get their expected time from this model. It learns again every time the server starts.
                  Each time it learns, the expected time of finished jobs is updated too, so every worker is compared against the same normal time.
                </p>
              </>
            )}
          </div>

          <div className="card">
            <h2>3. Try it</h2>
            <form className="form" onSubmit={predict}>
              <label>Box
                <select value={ask.boxId} onChange={(e) => setAsk({ ...ask, boxId: e.target.value })}>
                  <option value="">Choose...</option>
                  {layout.boxes.map((b) => <option key={b.id} value={b.id}>{boxLabel(b)}</option>)}
                </select>
              </label>
              <label>Truck
                <select value={ask.truckId} onChange={(e) => setAsk({ ...ask, truckId: e.target.value })}>
                  <option value="">Choose...</option>
                  {layout.trucks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
              <label>Hour of day (0 to 23)
                <input type="number" min="0" max="23" step="0.5" value={ask.hour} onChange={(e) => setAsk({ ...ask, hour: e.target.value })} />
              </label>
              <button className="btn" type="submit" disabled={!ask.boxId || !ask.truckId}>What time do you expect?</button>
            </form>
            {answer && (
              <div className="kv" style={{ maxWidth: 420, marginTop: 12 }}>
                <div><span>Walking route</span><b>{answer.walkMeters} m, floor {answer.floor}{answer.heavy ? ', heavy box' : ''}</b></div>
                <div><span>Old simple rule</span><b className="code">{mmss(answer.ruleSeconds)}</b></div>
                <div><span>Learned model</span><b className="code">{answer.modelSeconds == null ? 'not learned yet' : mmss(answer.modelSeconds)}</b></div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
