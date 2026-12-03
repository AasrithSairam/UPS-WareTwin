import { useEffect, useState } from 'react'
import { api } from './api'
import { savedWarehouse } from './layout'
import Guide from './Guide'
import Scenario from './Scenario'

const KIND_COLOR = { bad: '#b3372e', amber: '#f4c20d', brown: '#14202b', info: '#2f6690' }
const money = (n) => '₹' + Number(n).toLocaleString('en-IN')

const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
function defaultWindow() {
  const a = new Date(); a.setDate(a.getDate() + 1); a.setHours(9, 0, 0, 0)
  const b = new Date(a); b.setDate(b.getDate() + 1); b.setHours(17, 0, 0, 0)
  return [local(a), local(b)]
}

const FIELDS = [
  ['lateOrderPenalty', 'Cost of one late order (₹)'],
  ['profitPerBox', 'Profit on one box (₹)'],
  ['costPerKm', 'Truck cost per km (₹)'],
  ['distanceKm', 'Distance to the other warehouse (km)'],
  ['boxesPerTruck', 'Boxes in one truck'],
  ['partTimerWage', 'Part-timer pay per hour (₹)'],
  ['handlingWage', 'Loading and unloading pay per hour (₹)'],
  ['overflowSpots', 'Boxes that fit in the overflow area'],
  ['shiftStartHour', 'Shift starts (hour, 0 to 23)'],
  ['shiftEndHour', 'Shift ends (hour, 0 to 23)'],
]

function Batch() {
  const wid = savedWarehouse()
  const [warehouses, setWarehouses] = useState([])
  const [defaults, setDefaults] = useState(null)
  const [assume, setAssume] = useState(null)
  const [showAssume, setShowAssume] = useState(false)
  const [win] = useState(defaultWindow)
  const [form, setForm] = useState(() => {
    const base = { product: '', boxes: '', arrival: win[0], shipBy: win[1], other: 'auto' }
    try {
      const sent = JSON.parse(localStorage.getItem('surgePrefill') || 'null')
      localStorage.removeItem('surgePrefill')
      if (sent) return { ...base, ...sent }
    } catch {  }
    return base
  })
  const [res, setRes] = useState(null)
  const [sel, setSel] = useState(0)
  const [plans, setPlans] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    api.list('warehouses').then(setWarehouses).catch(() => {})
    api.list('surge/defaults').then((d) => {
      setDefaults(d)
      let saved = {}
      try { saved = JSON.parse(localStorage.getItem('surgeAssumptions') || '{}') } catch {  }
      setAssume({ ...d, ...saved })
    }).catch(() => setError('Cannot reach the server.'))
    loadPlans()
  }, [])

  async function loadPlans() {
    if (wid) try { setPlans(await api.list('surge/plans', `?warehouseId=${wid}`)) } catch {  }
  }

  function changeAssume(key, value) {
    const next = { ...assume, [key]: value === '' ? '' : Number(value) }
    setAssume(next)
    try { localStorage.setItem('surgeAssumptions', JSON.stringify(next)) } catch {  }
  }
  function resetAssume() {
    setAssume(defaults)
    try { localStorage.removeItem('surgeAssumptions') } catch {  }
  }

  async function run(e) {
    e.preventDefault()
    setError(''); setNotice(''); setBusy(true)
    try {
      const clean = Object.fromEntries(Object.entries(assume).map(([k, v]) => [k, v === '' ? defaults[k] : v]))
      const r = await api.save('surge/check', {
        warehouseId: wid, product: form.product, boxes: Number(form.boxes),
        arrival: new Date(form.arrival).toISOString(), shipBy: new Date(form.shipBy).toISOString(),
        otherWarehouseId: form.other === 'auto' ? null : Number(form.other),
        assumptions: clean,
      })
      setRes(r); setSel(r.recommended)
    } catch (err) {
      setRes(null); setError(err.message)
    } finally { setBusy(false) }
  }

  async function choose(o) {
    try {
      await api.save('surge/plans', {
        warehouseId: wid, product: form.product, boxes: Number(form.boxes),
        arrival: new Date(form.arrival).toISOString(), shipBy: new Date(form.shipBy).toISOString(),
        optionName: o.name, totalCost: o.total, lateOrders: o.lateOrders,
      })
      setNotice(`Plan saved: ${o.name}.`)
      loadPlans()
    } catch (err) { setError(err.message) }
  }
  async function removePlan(id) {
    if (!window.confirm('Delete this saved plan?')) return
    await api.remove('surge/plans', id)
    loadPlans()
  }

  const others = warehouses.filter((w) => w.id !== wid)
  const opt = res ? res.options[sel] : null
  const rec = res ? res.options[res.recommended] : null
  const pct = (a, b) => (b <= 0 ? 100 : Math.min(100, Math.round((a / b) * 100)))

  return (
    <div>
      <p className="sub">Use this when a company tells you a big batch is coming. Type what and how many. WareTwin checks whether you have room and enough workers, and shows options such as part-timers, overtime or another warehouse.</p>
      <Guide page="surge" />
      {!wid && <div className="card"><p className="empty">Choose a warehouse on the Setup screen first.</p></div>}

      {wid && assume && (
        <>
          <div className="card">
            <form className="form" onSubmit={run}>
              <label>What is coming<input type="text" required placeholder="for example Soundmax headsets" value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })} /></label>
              <label>How many boxes<input type="number" min="1" required placeholder="for example 120" value={form.boxes} onChange={(e) => setForm({ ...form, boxes: e.target.value })} style={{ minWidth: 80, width: 90 }} /></label>
              <label>Arrives<input type="datetime-local" value={form.arrival} onChange={(e) => setForm({ ...form, arrival: e.target.value })} /></label>
              <label>Ship by<input type="datetime-local" value={form.shipBy} onChange={(e) => setForm({ ...form, shipBy: e.target.value })} /></label>
              <label>Other warehouse
                <select value={form.other} onChange={(e) => setForm({ ...form, other: e.target.value })}>
                  <option value="auto">Choose the best one</option>
                  {others.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                </select>
              </label>
              <button className="btn" type="submit" disabled={busy}>{busy ? 'Checking...' : 'Check room and hands'}</button>
            </form>
            <p className="hint">The boxes arrive at the warehouse chosen on the Setup screen. Money and time numbers below are assumptions you can change.</p>
            <button className="link plain" onClick={() => setShowAssume(!showAssume)}>{showAssume ? 'Hide assumptions' : 'Show and change assumptions'}</button>
            {showAssume && (
              <div style={{ marginTop: 10 }}>
                <div className="form">
                  {FIELDS.map(([k, label]) => (
                    <label key={k}>{label}<input type="number" step="any" value={assume[k]} onChange={(e) => changeAssume(k, e.target.value)} /></label>
                  ))}
                </div>
                <button className="link plain" onClick={resetAssume}>Put back the starting numbers</button>
              </div>
            )}
            {error && <p className="msg">{error}</p>}
            {notice && <p className="okmsg">{notice}</p>}
          </div>

          {res && (
            <>
              <div className="twocol" style={{ gap: 16, marginBottom: 16 }}>
                <div className="card" style={{ marginBottom: 0 }}>
                  <h2>Room {res.room.short > 0 ? <span className="tag st-bad">Not enough room</span> : <span className="tag st-free">Enough room</span>}</h2>
                  <div className="bigline"><span><b>{res.room.free}</b> free spots</span><span><b>{res.room.needed}</b> needed</span></div>
                  <div className="drain"><i style={{ width: pct(res.room.free, res.room.needed) + '%', background: res.room.short > 0 ? '#b3372e' : '#2f7d4f' }} /></div>
                  <p className="hint">{res.warehouse} has {res.room.spots} spots on its shelves and {res.room.occupied} boxes in them.{res.room.short > 0 ? ` Short by ${res.room.short} spots.` : ''}</p>
                </div>
                <div className="card" style={{ marginBottom: 0 }}>
                  <h2>Hands {res.hands.short > 0 ? <span className="tag st-bad">Not enough hands</span> : <span className="tag st-free">Enough hands</span>}</h2>
                  <div className="bigline"><span><b>{res.hands.spare}</b> jobs the crew can still do</span><span><b>{res.hands.needed}</b> needed</span></div>
                  <div className="drain"><i style={{ width: pct(res.hands.spare, res.hands.needed) + '%', background: res.hands.short > 0 ? '#b3372e' : '#2f7d4f' }} /></div>
                  <p className="hint">
                    Each box needs 2 jobs: put it away, then move it to a truck. In {res.workHours} working hours the {res.hands.workers} workers can do about {res.hands.crewJobs} jobs
                    on a busy day, and {res.hands.usualJobs} are already taken by normal work.
                    {res.hands.historyDays === 0 ? ' There is no job history yet, so this is a rough time-based guess.' : ` This comes from the last ${res.hands.historyDays} days of real jobs.`}
                  </p>
                </div>
              </div>

              {rec.lateOrders > 0 && (
                <div className="card warnbox"><p>No option avoids every late order. The recommended one is the cheapest way to keep the most orders on time.</p></div>
              )}

              <div className="maplayout" style={{ gridTemplateColumns: '1.5fr 1fr' }}>
                <div className="card">
                  <h2>Options <span className="hint2">click a row to see its cost</span></h2>
                  <table>
                    <thead><tr><th>Option</th><th>Room</th><th>Hands</th><th>Late</th><th>Cost mix</th><th>Total</th></tr></thead>
                    <tbody>
                      {res.options.map((o, i) => (
                        <tr key={i} className={'clickrow' + (i === sel ? ' picked' : '')} onClick={() => setSel(i)}>
                          <td>{o.name}{i === res.recommended && <><br /><span className="tag rec">Recommended</span></>}</td>
                          <td>{o.roomShort > 0 ? <span className="tag st-bad">Short {o.roomShort}</span> : <span className="tag st-free">OK</span>}</td>
                          <td>{o.handsShort > 0 ? <span className="tag st-bad">Short {o.handsShort}</span> : <span className="tag st-free">OK</span>}</td>
                          <td className="code">{o.lateOrders}</td>
                          <td style={{ minWidth: 120 }}>
                            <div className="costbar">{o.total > 0 && o.parts.map((p, k) => <i key={k} style={{ width: (p[1] / o.total) * 100 + '%', background: KIND_COLOR[p[2]] }} />)}</div>
                          </td>
                          <td className="code"><b>{money(o.total)}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="legend-inline">
                    <i style={{ background: KIND_COLOR.info }} /> Transport <i style={{ background: KIND_COLOR.amber }} /> Handling <i style={{ background: KIND_COLOR.brown }} /> Hiring <i style={{ background: KIND_COLOR.bad }} /> Late penalty
                  </div>
                </div>

                <div>
                  <div className="card">
                    <h2>{sel === res.recommended ? 'Recommended: ' : ''}{opt.name}</h2>
                    {opt.parts.length === 0 ? <p className="hint">Nothing to pay.</p> : (
                      <table><tbody>
                        {opt.parts.map((p, i) => <tr key={i}><td>{p[0]}</td><td className="code" style={{ textAlign: 'right' }}>{money(p[1])}</td></tr>)}
                        <tr><td><b>Total</b></td><td className="code" style={{ textAlign: 'right' }}><b>{money(opt.total)}</b></td></tr>
                      </tbody></table>
                    )}
                    <p className="hint">
                      {opt.lateOrders > 0 ? `${opt.lateOrders} orders would be late.` : 'No late orders.'}
                      {sel !== res.recommended && ` The recommended option is ${money(Math.abs(opt.total - rec.total))} ${opt.total > rec.total ? 'cheaper' : 'dearer'} than this one.`}
                    </p>
                    <button className="btn" onClick={() => choose(opt)}>Choose this option</button>
                  </div>

                  <div className="card">
                    <h2>Profit check</h2>
                    <div className="kv">
                      <div><span>Profit on {res.boxes} boxes</span><b className="code">{money(res.profit)}</b></div>
                      <div><span>Cost of this option</span><b className="code">{money(opt.total)}</b></div>
                      <div><span>Left after cost</span><b className="code">{money(res.profit - opt.total)}</b></div>
                    </div>
                    <p className="hint">Profit per box, wages, fuel and the late penalty are assumptions.</p>
                  </div>

                  <div className="card">
                    <h2>{res.other ? res.other.name + ' check' : 'Other warehouse'}</h2>
                    {res.other ? (
                      <p>{res.other.free} free spots and {res.other.spareJobs} spare jobs in the same hours. {res.other.canTake > 0
                        ? <span className="tag st-free">Can take {res.other.canTake} boxes</span> : <span className="tag st-bad">Cannot take any</span>}</p>
                    ) : <p className="hint">There is only one warehouse. Add another on the Setup screen to compare moving boxes.</p>}
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="card">
            <h2>Saved plans</h2>
            {plans.length === 0 ? <p className="empty">No plans saved yet.</p> : (
              <table>
                <thead><tr><th>Saved</th><th>Product</th><th>Boxes</th><th>Chosen option</th><th>Cost</th><th>Late</th><th>By</th><th /></tr></thead>
                <tbody>
                  {plans.map((p) => (
                    <tr key={p.id}>
                      <td>{new Date(p.createdAt).toLocaleString()}</td><td>{p.product}</td><td>{p.boxes}</td><td>{p.optionName}</td>
                      <td className="code">{money(p.totalCost)}</td><td>{p.lateOrders}</td><td>{p.chosenBy}</td>
                      <td><button className="link" onClick={() => removePlan(p.id)}>Delete</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default function Surge() {
  const [tab, setTab] = useState(() => (localStorage.getItem('surgePrefill') ? 'batch' : 'what'))
  return (
    <div>
      <div className="pagehead">
        <div>
          <h1>Surge planner</h1>
          <p className="sub">Try changes before they happen. See what a rush, a leave or a late truck does to tomorrow, and what to do about it.</p>
        </div>
      </div>
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'what'} className={tab === 'what' ? 'on' : ''} onClick={() => setTab('what')}>What if tomorrow changes</button>
        <button role="tab" aria-selected={tab === 'batch'} className={tab === 'batch' ? 'on' : ''} onClick={() => setTab('batch')}>A big batch is coming</button>
      </div>
      {tab === 'what' ? <Scenario /> : <Batch />}
    </div>
  )
}
