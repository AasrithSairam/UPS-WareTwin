import { useEffect, useMemo, useRef, useState } from 'react'
import { api } from './api'
import { loadLayout, savedWarehouse } from './layout'
import { hhmm, planFrom } from './dayplan'
import Replay from './Replay'

const NO_CHANGE = {
  absent: [], urgent: [], temps: 0, slow: 0, earlier: 0, move: '',
  late: { workerId: '', hour: 10 },
  truck: { id: '', mode: 'OUT', hour: 11 },
  rush: { jobs: 0, hour: 11, client: '', truckId: '' },
  rush2: { jobs: 0, hour: 15 },
}
const isNormal = (w) => !w.absent.length && !w.urgent.length && !w.temps && !w.slow && !w.earlier && !w.move && !w.late.workerId && !w.truck.id && !Number(w.rush.jobs) && !Number(w.rush2.jobs)
const first = (n) => n.split(' ')[0]
const min = (h) => Math.round(h * 60)
const say = (n, one, many) => `${n} ${n === 1 ? one : many}`

const worse = (r, base) => r.smart.late > base.smart.late || r.smart.finishHour > base.smart.finishHour + 0.25

export default function Scenario() {
  const wid = savedWarehouse()
  const [layout, setLayout] = useState({ floors: [], shelves: [], boxes: [], trucks: [], workers: [] })
  const [board, setBoard] = useState(null)
  const [crew, setCrew] = useState([])
  const [other, setOther] = useState(null)
  const [wi, setWi] = useState(NO_CHANGE)
  const [base, setBase] = useState(null)
  const [res, setRes] = useState(null)
  const [ran, setRan] = useState(NO_CHANGE)
  const [fixes, setFixes] = useState(null)
  const [progress, setProgress] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const plan = useMemo(() => planFrom(board), [board])
  const token = useRef(0)

  function body(w) {
    const rush = (r, hour) => (Number(r.jobs) > 0 ? { jobs: Number(r.jobs), hour: Number(hour), client: w.rush.client || null, truckId: w.rush.truckId ? Number(w.rush.truckId) : null } : null)
    return {
      warehouseId: wid,
      plannedJobs: null,
      fixed: plan.fixed.length ? plan.fixed : null,
      extra: rush(w.rush, w.rush.hour),
      extra2: rush(w.rush2, w.rush2.hour),
      absent: w.absent.length ? w.absent : null,
      tempWorkers: w.temps || null,
      slowPercent: w.slow || null,
      truckIssue: w.truck.id ? { truckId: Number(w.truck.id), mode: w.truck.mode, hour: Number(w.truck.hour) } : null,
      late: w.late.workerId ? [{ workerId: Number(w.late.workerId), hour: Number(w.late.hour) }] : null,
      earlierHours: w.earlier || null,
      moveClient: w.move || null,
      urgentTo: w.urgent.length ? w.urgent : null,
    }
  }
  const sim = (w) => api.save('sim/day', body(w))

  useEffect(() => {
    if (!wid) return
    loadLayout(wid).then(setLayout).catch(() => {})
    api.list('crew', `?warehouseId=${wid}`).then(setCrew).catch(() => {})
    api.list('orders/board', `?warehouseId=${wid}`).catch(() => null).then(setBoard)
    api.list('warehouses').then(async (list) => {
      const o = list.find((x) => x.id !== wid)
      if (!o) return
      const c = await api.list('crew', `?warehouseId=${o.id}`).catch(() => [])
      setOther({ name: o.name, workers: c.length })
    }).catch(() => {})
  }, [])

  useEffect(() => {
    if (!board) return
    setBusy(true)
    sim(NO_CHANGE).then((r) => { setBase(r); setRes(r) }).catch((e) => setError(e.message)).finally(() => setBusy(false))
  }, [board])

  async function run(w = wi) {
    const mine = ++token.current
    setError(''); setBusy(true); setFixes(null); setProgress('')
    try {
      const r = await sim(w)
      if (mine !== token.current) return
      setRes(r); setRan(w)
      if (isNormal(w) || !worse(r, base)) { setFixes([]); return }
      setFixes(await searchFixes(w, r, mine))
    } catch (e) { setError(e.message) } finally { if (mine === token.current) { setBusy(false); setProgress('') } }
  }

  async function searchFixes(w, scenario, mine) {
    const out = []
    const alive = () => mine === token.current
    let tried = 0
    for (let n = 1; n <= 6 && alive(); n++) {
      setProgress(`Looking for a fix: ${n} temporary ${n === 1 ? 'worker' : 'workers'}...`)
      const next = { ...w, temps: w.temps + n }
      const r = await sim(next); tried = n
      if (!worse(r, base)) { out.push({ key: 'temps', title: `Bring ${say(n, 'temporary worker', 'temporary workers')}`, r, w: next, text: `With ${say(n, 'extra worker', 'extra workers')} the day is back to normal: done by ${hhmm(r.smart.finishHour)} with ${say(r.smart.late, 'late job', 'late jobs')}.` }); break }
      if (n === 6) out.push({ key: 'temps', weak: true, title: 'Temporary workers alone are not enough', r, w: next, text: `Even ${tried} extra workers leave ${say(r.smart.late, 'job', 'jobs')} late and the day ends at ${hhmm(r.smart.finishHour)}. Combine this with another fix.` })
    }
    if (alive()) {
      setProgress('Looking for a fix: urgent boxes to the fastest workers...')
      const quick = crew.filter((m) => !w.absent.includes(m.workerId)).sort((a, b) => a.pace - b.pace).slice(0, 3).map((m) => m.workerId)
      if (quick.length) {
        const next = { ...w, urgent: quick }
        const r = await sim(next)
        if (r.smart.urgentWaitMinutes < scenario.smart.urgentWaitMinutes - 0.5) {
          const names = layout.workers.filter((x) => quick.includes(x.id)).map((x) => first(x.name)).join(', ')
          out.push({ key: 'urgent', title: `Give urgent boxes to ${names} first`, r, w: next, text: `They are the fastest on the crew. Urgent boxes then wait ${r.smart.urgentWaitMinutes} min instead of ${scenario.smart.urgentWaitMinutes} min. This does not shorten the day, it protects the urgent orders.` })
        }
      }
    }
    if (alive() && other?.workers > 0) {
      const counts = new Map()
      for (const o of [...plan.carry, ...plan.due]) for (const b of o.left) counts.set(b.client, (counts.get(b.client) || 0) + 1)
      const list = [...counts.entries()].filter(([c]) => c).sort((a, b) => a[1] - b[1])
      for (const [c, n] of list) {
        if (!alive()) break
        setProgress(`Looking for a fix: send ${c} to ${other.name}...`)
        const next = { ...w, move: c }
        const r = await sim(next)
        if (!worse(r, base)) {
          out.push({ key: 'move', title: `Send ${c} to ${other.name}`, r, w: next, text: `That moves ${n} boxes (about ${Math.round(r.movedMinutes / 60 * 10) / 10} hours of work) to ${other.name}, which has ${other.workers} workers. This warehouse is then done by ${hhmm(r.smart.finishHour)} with ${say(r.smart.late, 'late job', 'late jobs')}.` })
          break
        }
      }
    }
    return out
  }

  const set = (patch) => setWi({ ...wi, ...patch })
  const toggle = (key, id) => set({ [key]: wi[key].includes(id) ? wi[key].filter((x) => x !== id) : [...wi[key], id] })

  const companies = useMemo(() => [...new Set(layout.boxes.map((b) => b.client).filter(Boolean))].sort(), [layout.boxes])
  const active = layout.workers.filter((w) => !wi.absent.includes(w.id))
  const sc = res?.smart, bs = base?.smart
  const changed = res && base && res !== base

  function story() {
    const w = ran
    const lines = []
    const add = (tag, text, tone = 'info') => lines.push({ tag, text, tone })
    const total = base.workers
    if (w.absent.length) {
      const names = layout.workers.filter((x) => w.absent.includes(x.id)).map((x) => first(x.name)).join(', ')
      add('On leave', `${names} ${w.absent.length === 1 ? 'is' : 'are'} on leave. ${res.workers} of ${total} workers are left, so each carries about ${Math.round(res.totalJobs / res.workers)} jobs instead of ${Math.round(base.totalJobs / total)}.`, 'bad')
    }
    if (w.temps) add('Extra hands', `${say(w.temps, 'temporary worker joins', 'temporary workers join')} at average pace.`, 'good')
    if (w.late.workerId) add('Late start', `${first(layout.workers.find((x) => x.id === Number(w.late.workerId))?.name || 'A worker')} starts at ${String(w.late.hour).padStart(2, '0')}:00, so the morning orders wait for the others.`, 'warn')
    if (w.slow) add('Slower crew', `Everyone is ${w.slow}% slower, so every job takes about ${w.slow}% longer.`, 'warn')
    if (w.truck.id) {
      const t = layout.trucks.find((x) => x.id === Number(w.truck.id))?.name || 'A truck'
      add('Truck', w.truck.mode === 'OUT' ? `${t} does not come. Its boxes go to the other trucks, which means different and often longer walks.` : `${t} arrives at ${String(w.truck.hour).padStart(2, '0')}:00. Its boxes cannot be loaded before that, so they pile up and are all done together afterwards.`, 'warn')
    }
    if (w.earlier) add('Orders earlier', `Orders arrive ${say(w.earlier, 'hour', 'hours')} earlier, so the morning queue is bigger.`, 'warn')
    if (Number(w.rush.jobs)) add('Extra boxes', `${w.rush.jobs} extra boxes${w.rush.client ? ' from ' + w.rush.client : ''} arrive around ${String(w.rush.hour).padStart(2, '0')}:00.`, 'bad')
    if (Number(w.rush2.jobs)) add('Second rush', `A second rush of ${w.rush2.jobs} boxes arrives around ${String(w.rush2.hour).padStart(2, '0')}:00.`, 'bad')
    if (w.move) add('Moved away', `${w.move}'s ${res.movedJobs} jobs go to another warehouse.`, 'good')
    if (w.urgent.length) add('Urgent first', `Urgent boxes go to ${layout.workers.filter((x) => w.urgent.includes(x.id)).map((x) => first(x.name)).join(', ')} first.`, 'info')
    const peak = Math.max(...sc.queue), peak0 = Math.max(...bs.queue)
    if (peak !== peak0) add('Busiest hour', `At the worst hour (${String(res.hours[sc.queue.indexOf(peak)]).padStart(2, '0')}:00) ${peak} boxes wait for a free worker, compared with ${peak0} on a normal day.`, peak > peak0 ? 'bad' : 'good')
    if (sc.red > bs.red) add('Tiredness', `${say(sc.red - bs.red, 'more worker ends', 'more workers end')} the day very tired, which slows them down further.`, 'bad')
    return lines
  }

  const delay = changed ? min(sc.finishHour - bs.finishHour) : 0
  const lateUp = changed ? sc.late - bs.late : 0
  const level = !changed ? 'ok' : lateUp <= 0 && delay <= 15 ? 'ok' : lateUp >= 5 || delay >= 60 ? 'bad' : 'warn'

  const Card = ({ label, a, b, bad, unit = '' }) => (
    <div className={'delta ' + (bad === true ? 'bad' : bad === false ? 'good' : '')}>
      <span>{label}</span><b>{b}{unit}</b><small>normal day: {a}{unit}</small>
    </div>
  )

  return (
    <div>
      <p className="sub">Test a change on tomorrow, then see what it does and what to do about it. Each test replays the same orders with your change, using the speeds and tiredness learned from the last 30 days. Nothing here is saved.</p>
      {!wid && <div className="card"><p className="empty">Choose a warehouse on the Setup screen first.</p></div>}
      {error && <p className="msg">{error}</p>}

      <div className="card whatif">
        <h2>1. Choose what changes</h2>

        <div className="wi-group" style={{ borderTop: 0, marginTop: 0, paddingTop: 0 }}>
          <h3>More boxes arrive</h3>
          <div className="fgrid">
            <label>Company
              <select value={wi.rush.client} onChange={(e) => set({ rush: { ...wi.rush, client: e.target.value } })}>
                <option value="">Any company</option>
                {companies.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label>Extra boxes
              <input type="number" min="0" max="500" value={wi.rush.jobs} onChange={(e) => set({ rush: { ...wi.rush, jobs: e.target.value } })} style={{ minWidth: 100, width: 100 }} />
            </label>
            <label>Around
              <select value={wi.rush.hour} onChange={(e) => set({ rush: { ...wi.rush, hour: Number(e.target.value) } })}>
                {[6, 7, 8, 9, 10, 11, 12, 13].map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
              </select>
            </label>
            <label>Truck
              <select value={wi.rush.truckId} onChange={(e) => set({ rush: { ...wi.rush, truckId: e.target.value } })}>
                <option value="">Any truck</option>
                {layout.trucks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label>A second rush (boxes)
              <input type="number" min="0" max="500" value={wi.rush2.jobs} onChange={(e) => set({ rush2: { ...wi.rush2, jobs: e.target.value } })} style={{ minWidth: 100, width: 100 }} />
            </label>
            {Number(wi.rush2.jobs) > 0 && (
              <label>Second rush around
                <select value={wi.rush2.hour} onChange={(e) => set({ rush2: { ...wi.rush2, hour: Number(e.target.value) } })}>
                  {[9, 10, 11, 12, 13, 14, 15, 16].map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                </select>
              </label>
            )}
            <label>Orders arrive earlier by
              <select value={wi.earlier} onChange={(e) => set({ earlier: Number(e.target.value) })}>
                {[[0, 'As booked'], [1, '1 hour'], [2, '2 hours'], [3, '3 hours']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="wi-group">
          <h3>People</h3>
          <div className="wi-block">
            <b>Who is on leave?</b>
            <div className="wi-chips">
              {layout.workers.map((w) => {
                const off = wi.absent.includes(w.id)
                return <button key={w.id} type="button" className={'chip' + (off ? ' off' : '')} aria-pressed={off} onClick={() => toggle('absent', w.id)}>{first(w.name)}</button>
              })}
            </div>
          </div>
          <div className="wi-block">
            <b>Urgent boxes go to these workers first</b>
            <div className="wi-chips">
              {active.map((w) => {
                const on = wi.urgent.includes(w.id)
                return <button key={w.id} type="button" className={'chip' + (on ? ' pick' : '')} aria-pressed={on} onClick={() => toggle('urgent', w.id)}>{first(w.name)}</button>
              })}
            </div>
          </div>
          <div className="fgrid">
            <label>Temporary workers
              <select value={wi.temps} onChange={(e) => set({ temps: Number(e.target.value) })}>
                {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 0 ? 'None' : n + ' extra, average pace'}</option>)}
              </select>
            </label>
            <label>A worker starts late
              <select value={wi.late.workerId} onChange={(e) => set({ late: { ...wi.late, workerId: e.target.value } })}>
                <option value="">Nobody</option>
                {active.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </label>
            {wi.late.workerId && (
              <label>Starts at
                <select value={wi.late.hour} onChange={(e) => set({ late: { ...wi.late, hour: Number(e.target.value) } })}>
                  {[8, 9, 10, 11, 12, 13, 14].map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                </select>
              </label>
            )}
            <label>Everyone is slower by
              <select value={wi.slow} onChange={(e) => set({ slow: Number(e.target.value) })}>
                {[[0, 'Normal speed'], [10, '10% (hot day)'], [20, '20% (rain or a broken lift)'], [30, '30%']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="wi-group">
          <h3>Trucks and other warehouses</h3>
          <div className="fgrid">
            <label>A truck has a problem
              <select value={wi.truck.id} onChange={(e) => set({ truck: { ...wi.truck, id: e.target.value } })}>
                <option value="">No problem</option>
                {layout.trucks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            {wi.truck.id && (
              <label>What happens
                <select value={wi.truck.mode} onChange={(e) => set({ truck: { ...wi.truck, mode: e.target.value } })}>
                  <option value="OUT">Does not come all day</option>
                  <option value="LATE">Arrives late</option>
                </select>
              </label>
            )}
            {wi.truck.id && wi.truck.mode === 'LATE' && (
              <label>Arrives at
                <select value={wi.truck.hour} onChange={(e) => set({ truck: { ...wi.truck, hour: Number(e.target.value) } })}>
                  {[8, 9, 10, 11, 12, 13, 14, 15, 16].map((h) => <option key={h} value={h}>{String(h).padStart(2, '0')}:00</option>)}
                </select>
              </label>
            )}
            <label>Send one company to {other ? other.name : 'another warehouse'}
              <select value={wi.move} onChange={(e) => set({ move: e.target.value })} disabled={!other}>
                <option value="">No, keep everything here</option>
                {companies.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="actions" style={{ marginTop: 16 }}>
          <button className="btn" disabled={busy || !base} onClick={() => run()}>{busy ? 'Running...' : 'Run this day'}</button>
          <button className="btn alt" disabled={busy || isNormal(wi)} onClick={() => { setWi(NO_CHANGE); setRes(base); setRan(NO_CHANGE); setFixes(null) }}>Back to a normal day</button>
          {busy && progress && <span className="hint2">{progress}</span>}
        </div>
      </div>

      {changed && sc && (
        <>
          <div className={'advice ' + level}>
            <h2>{level === 'ok' ? 'You can manage this' : level === 'warn' ? 'This day is tight, with some delay' : 'This day is not manageable as it stands'}</h2>
            <p style={{ margin: 0 }}>
              {level === 'ok'
                ? 'The change makes little difference. The day still ends close to a normal day, with no extra late jobs.'
                : `The last box is done at ${hhmm(sc.finishHour)}, ${delay > 0 ? `${delay} minutes later than a normal day` : 'about the same time as a normal day'}, and ${say(sc.late, 'job is', 'jobs are')} late (${bs.late} on a normal day).`}
            </p>
            <div className="advchips">
              <span><b>{hhmm(sc.finishHour)}</b>last box done</span>
              <span><b>{delay > 0 ? '+' + delay : delay}</b>minutes vs normal</span>
              <span><b>{sc.late}</b>late jobs</span>
              <span><b>{sc.red}</b>very tired workers</span>
            </div>
          </div>

          <div className="card">
            <h2>2. How it is affected</h2>
            <div className="storygrid">
              {story().map((l) => (
                <div key={l.tag + l.text} className={'storyitem ' + l.tone}>
                  <span className="storytag">{l.tag}</span>
                  <p>{l.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="card">
            <h2>3. How long it is delayed</h2>
            <div className="deltas">
              <Card label="Last box on a truck" a={hhmm(bs.finishHour)} b={hhmm(sc.finishHour)} bad={delay > 15 ? true : delay < -15 ? false : null} />
              <Card label="Late jobs" a={bs.late} b={sc.late} bad={sc.late > bs.late ? true : sc.late < bs.late ? false : null} />
              <Card label="Urgent boxes wait" a={bs.urgentWaitMinutes} b={sc.urgentWaitMinutes} unit=" min" bad={sc.urgentWaitMinutes > bs.urgentWaitMinutes + 1 ? true : sc.urgentWaitMinutes < bs.urgentWaitMinutes - 1 ? false : null} />
              <Card label="Overtime" a={bs.overtime} b={sc.overtime} unit=" h" bad={sc.overtime > bs.overtime + 0.1 ? true : null} />
            </div>
            <p className="hint" style={{ marginBottom: 0 }}>
              {delay > 0 ? `Everything takes ${delay} minutes longer to finish than normal.` : 'The day does not end later than normal.'}
              {sc.avgWaitMinutes > bs.avgWaitMinutes + 0.5 ? ` On average a box waits ${sc.avgWaitMinutes} min for a worker, up from ${bs.avgWaitMinutes} min.` : ''}
              {sc.red > bs.red ? ` ${say(sc.red, 'worker ends', 'workers end')} the day very tired (${bs.red} on a normal day).` : ''}
            </p>
          </div>

          <div className="card">
            <h2>4. What to do</h2>
            {fixes === null && busy && <p className="hint">{progress || 'Checking...'}</p>}
            {fixes && fixes.length === 0 && (
              <p className="hint" style={{ margin: 0 }}>{level === 'ok' ? 'Nothing needs to change. The crew can absorb this.' : 'No simple fix brings this day back to normal. Ask customers to move low priority orders to later days, or combine several changes.'}</p>
            )}
            {fixes && fixes.length > 0 && (
              <div className="advlist">
                {fixes.map((f) => (
                  <div key={f.key} className={'adv ' + (f.weak ? 'warn' : 'ok')}>
                    <b>{f.title}</b>
                    <p>{f.text}</p>
                    <button className="btn alt sm" onClick={() => { setWi(f.w); setRes(f.r); setRan(f.w) }}>Show this day in 3D</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {res && <Replay layout={layout} res={res} title={changed ? 'Watch this day happen' : 'Watch a normal day happen'} />}
    </div>
  )
}
