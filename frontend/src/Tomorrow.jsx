import Replay from './Replay'
import { useEffect, useState } from 'react'
import { api } from './api'
import { loadLayout, savedWarehouse } from './layout'
import Guide from './Guide'
import { Company } from './ui'
import { hhmm, planFrom } from './dayplan'

function nextWorkingDay() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  if (d.getDay() === 0) d.setDate(d.getDate() + 1)
  return d
}

function Verdict({ smart, old }) {
  const finishGain = Math.round((old.finishHour - smart.finishHour) * 60)
  const items = [
    { label: 'Last job done', before: hhmm(old.finishHour), after: hhmm(smart.finishHour), better: finishGain > 0, worse: finishGain < 0, note: finishGain === 0 ? 'same time' : `${Math.abs(finishGain)} min ${finishGain > 0 ? 'earlier' : 'later'}` },
    { label: 'Late jobs', before: old.late, after: smart.late, better: smart.late < old.late, worse: smart.late > old.late, note: smart.late === old.late ? 'no change' : `${Math.abs(old.late - smart.late)} ${smart.late < old.late ? 'fewer' : 'more'}` },
    { label: 'Urgent jobs wait', before: old.urgentWaitMinutes + ' min', after: smart.urgentWaitMinutes + ' min', better: smart.urgentWaitMinutes < old.urgentWaitMinutes, worse: smart.urgentWaitMinutes > old.urgentWaitMinutes, note: smart.urgentWaitMinutes === old.urgentWaitMinutes ? 'no change' : `${Math.abs(Math.round((old.urgentWaitMinutes - smart.urgentWaitMinutes) * 10) / 10)} min ${smart.urgentWaitMinutes < old.urgentWaitMinutes ? 'less' : 'more'}` },
    { label: 'Overtime', before: old.overtime + ' h', after: smart.overtime + ' h', better: smart.overtime < old.overtime, worse: smart.overtime > old.overtime, note: smart.overtime === old.overtime ? 'no change' : `${Math.abs(Math.round((old.overtime - smart.overtime) * 10) / 10)} h ${smart.overtime < old.overtime ? 'less' : 'more'}` },
  ]
  const wins = items.filter((i) => i.better).length
  const losses = items.filter((i) => i.worse).length
  const line = wins === 0 && losses === 0
    ? 'On a light day both ways give nearly the same result, because there is spare capacity whoever takes the job. Pick is only different when the crew is busy: test a rush on the Surge planner to see it.'
    : losses === 0
      ? 'Smart pick gives a better day on this plan, with the same jobs and the same luck.'
      : wins > losses
        ? 'Smart pick is better on most measures for this plan, but not all. Look at the cards marked in red.'
        : 'On this plan smart pick is not clearly better. Look at the cards below before you decide.'
  return (
    <div className={'verdict ' + (wins > losses ? 'good' : wins === losses ? 'even' : 'bad')}>
      <p>{line}</p>
      <div className="deltas">
        {items.map((i) => (
          <div key={i.label} className={'delta ' + (i.better ? 'good' : i.worse ? 'bad' : '')}>
            <span>{i.label}</span>
            <b>{i.after}</b>
            <small>was {i.before}, {i.note}</small>
          </div>
        ))}
      </div>
    </div>
  )
}

const sumBoxes = (list, key) => list.reduce((a, o) => a + (key ? o[key].length : o.total), 0)

function adviceFor({ res, smart, layout, plan }) {
  const start = res.shiftStart ?? 6, end = res.shiftEnd ?? 14
  const workers = res.workers
  const spots = layout.shelves.reduce((a, s) => a + s.bays, 0)
  const used = layout.boxes.length
  const free = Math.max(0, spots - used)
  const full = spots ? Math.round((used / spots) * 100) : 0
  const finish = smart.finishHour
  const overMin = Math.max(0, Math.round((finish - end) * 60))
  const struggling = overMin > 15 || smart.late > 0 || smart.red > 0
  const extra = struggling ? Math.max(1, Math.ceil((workers * (finish - start)) / (end - start)) - workers) : 0
  const items = []

  items.push(struggling
    ? { level: 'bad', title: `Add about ${extra} ${extra === 1 ? 'worker' : 'workers'} for the day`, text: `${workers} workers finish the last box at ${hhmm(finish)}${overMin > 0 ? `, ${overMin} minutes after the shift ends at ${hhmm(end)}` : ''}. ${smart.late} ${smart.late === 1 ? 'job would' : 'jobs would'} be late and ${smart.red} ${smart.red === 1 ? 'worker ends' : 'workers end'} the day very tired. Part-timers or overtime would fix it.`, link: ['surge', 'Work out the cost'] }
    : { level: 'ok', title: `${workers} workers are enough`, text: `The last box is on a truck by ${hhmm(finish)}, before the shift ends at ${hhmm(end)}. No job is late and nobody ends the day very tired.` })

  const boxes = [...plan.carry, ...plan.due].flatMap((o) => o.left.map(() => o.priority))
  const urgent = boxes.filter((p) => p === 'URGENT').length
  if (smart.late > 0 && boxes.length && urgent / boxes.length > 0.4) {
    items.push({ level: 'warn', title: 'Too many boxes are marked Urgent', text: `${urgent} of ${boxes.length} boxes are Urgent. When almost everything is urgent, nothing is. Mark the orders that can wait as Normal or Low so workers do the truly urgent ones first.`, link: ['orders', 'Open Orders'] })
  } else if (smart.late > 0) {
    items.push({ level: 'warn', title: 'Move the least urgent orders', text: 'Some jobs would be late. Mark the orders that can wait as Low, or ask their customers for a later truck, so the urgent ones are done first.', link: ['orders', 'Open Orders'] })
  }

  const soon = layout.boxes.filter((b) => b.staysUntil && b.staysUntil <= isoTomorrow()).length
  items.push(full >= 95
    ? { level: 'bad', title: 'The shelves are almost full', text: `${used} of ${spots} spots are used (${full}%). Ask companies to collect boxes they planned to remove${soon ? ` (${soon} are due to leave by tomorrow)` : ''}, or move some stock to another warehouse.`, link: ['stock', 'Open Stock'] }
    : full >= 80
      ? { level: 'warn', title: 'Shelf room is getting tight', text: `${used} of ${spots} spots are used (${full}%), ${free} are free. Check which boxes are due to leave soon${soon ? ` (${soon} by tomorrow)` : ''}.`, link: ['stock', 'Open Stock'] }
      : { level: 'ok', title: 'There is enough shelf room', text: `${free} of ${spots} spots are free (${full}% used).` })

  if (extra > Math.max(2, workers * 0.5) || full >= 95) {
    items.push({ level: 'bad', title: 'Think about another warehouse', text: 'The load is far above what this crew and these shelves can handle. Sending part of it to a second warehouse may cost less than the extra workers.', link: ['surge', 'Compare in the Surge planner'] })
  }
  const level = items.some((i) => i.level === 'bad') ? 'bad' : items.some((i) => i.level === 'warn') ? 'warn' : 'ok'
  return { items, level }
}
const isoTomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('en-CA') }

function Bars({ hours, values, workers }) {
  const W = 620, H = 200, L = 30, R = 8, T = 14, B = 28
  const top = Math.max(5, Math.ceil(Math.max(...values) / 5) * 5)
  const bw = (W - L - R) / hours.length
  const hot = Math.max(3, Math.round(workers * 0.5))
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Boxes waiting for a free worker, by hour">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={L} x2={W - R} y1={T + (1 - f) * (H - T - B)} y2={T + (1 - f) * (H - T - B)} stroke="#e1e6ea" />
          <text x={L - 6} y={T + (1 - f) * (H - T - B) + 4} textAnchor="end" fontSize="11" fill="#5b6773">{Math.round(top * f)}</text>
        </g>
      ))}
      {hours.map((h, i) => {
        const v = values[i] || 0
        const bh = (v / top) * (H - T - B)
        return (
          <g key={h}>
            <rect x={L + i * bw + bw * 0.18} y={H - B - bh} width={bw * 0.64} height={Math.max(bh, v > 0 ? 2 : 0)} rx="3" fill={v >= hot ? '#b3372e' : '#2b5c84'} />
            {v > 0 && <text x={L + i * bw + bw / 2} y={H - B - bh - 4} textAnchor="middle" fontSize="11" fontWeight="600" fill="#17212b">{v}</text>}
            <text x={L + i * bw + bw / 2} y={H - 9} textAnchor="middle" fontSize="11" fill="#5b6773">{String(h).padStart(2, '0')}:00</text>
          </g>
        )
      })}
    </svg>
  )
}

function worstSpots(cur, hours) {
  const out = []
  cur.heat.forEach((r) => r.values.forEach((v, i) => { if (v >= 6) out.push({ area: r.area.replace('shelf Shelf ', 'shelf '), hour: hours[i], min: Math.round(v) }) }))
  return out.sort((a, b) => b.min - a.min).slice(0, 5)
}

export default function Tomorrow() {
  const wid = savedWarehouse()
  const [layout, setLayout] = useState({ floors: [], shelves: [], boxes: [], trucks: [], workers: [] })
  const [res, setRes] = useState(null)
  const [planned, setPlanned] = useState('')
  const [detail, setDetail] = useState(false)
  const [q, setQ] = useState('')
  const [board, setBoard] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rules, setRules] = useState(null)
  const day = nextWorkingDay()

  async function run(plannedValue = planned, b = board) {
    if (!wid) return
    setBusy(true); setError('')
    try {
      const fixed = planFrom(b).fixed
      const r = await api.save('sim/day', {
        warehouseId: wid,
        plannedJobs: plannedValue === '' ? null : Number(plannedValue),
        fixed: fixed.length ? fixed : null,
      })
      setRes(r)
      if (plannedValue === '') setPlanned(String(r.plannedJobs))
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  useEffect(() => {
    if (!wid) return
    loadLayout(wid).then(setLayout).catch(() => {})
    api.list('crew/rules').then(setRules).catch(() => {})
    api.list('orders/board', `?warehouseId=${wid}`).catch(() => null).then((b) => { setBoard(b); run('', b) })
  }, [])

  const freeNow = board ? board.counts.unassigned : 0
  const smart = res?.smart, old = res?.old
  const plan = planFrom(board)
  return (
    <div>
      <div className="pagehead">
        <div>
          <h1>Tomorrow</h1>
          <p className="sub">{day.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}. WareTwin plays tomorrow in advance, so you can fix problems before they happen. Nothing here is saved.</p>
        </div>
      </div>
      <Guide page="tomorrow" />
      {!wid && <div className="card"><p className="empty">Choose a warehouse on the Setup screen first.</p></div>}
      {error && <p className="msg">{error}</p>}

      {res && smart && (() => {
        const adv = adviceFor({ res, smart, layout, plan })
        const peak = Math.max(...smart.queue), peakAt = res.hours[smart.queue.indexOf(peak)]
        const spots = worstSpots(smart, res.hours)
        return (
          <>
            <div className={'advice ' + adv.level}>
              <h2>{adv.level === 'ok' ? 'Tomorrow looks fine' : adv.level === 'warn' ? 'Tomorrow is tight' : 'Tomorrow is too much for the current setup'}</h2>
              <div className="advlist">
                {adv.items.map((i) => (
                  <div key={i.title} className={'adv ' + i.level}>
                    <b>{i.title}</b>
                    <p>{i.text}</p>
                    {i.link && <a className="btn alt sm" href={'#' + i.link[0]}>{i.link[1]}</a>}
                  </div>
                ))}
              </div>
            </div>

            <Replay layout={layout} res={res} />

            <div className="maplayout" style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)' }}>
              <div>
                {plan.fixed.length > 0 ? (
                  <div className="card">
                    <h2>What tomorrow contains</h2>
                    <ul className="mix">
                      <li><b>{sumBoxes(plan.carry, 'left')}</b><span>boxes left over from today, in {plan.carry.length} {plan.carry.length === 1 ? 'order' : 'orders'}. They start the day at 06:00.</span></li>
                      <li><b>{sumBoxes(plan.due, 'left')}</b><span>boxes in {plan.due.length} {plan.due.length === 1 ? 'order' : 'orders'} booked for tomorrow. Released from 06:30, one order every 25 minutes.</span></li>
                      <li className="stay"><b>{sumBoxes(plan.stay) + freeNow}</b><span>boxes stay in storage: {sumBoxes(plan.stay)} reserved for later days and {freeNow} free stock. They only take up shelf room.</span></li>
                    </ul>
                    <input className="ordsearch" type="search" placeholder="Search order, company or truck" value={q} onChange={(e) => setQ(e.target.value)} />
                    <div className="ordscroll">
                      <table>
                        <thead><tr><th>Order</th><th>Boxes</th><th>Truck</th><th /></tr></thead>
                        <tbody>
                        {[...plan.carry.map((o) => ({ o, tag: 'Left over' })), ...plan.due.map((o) => ({ o, tag: 'Due tomorrow' }))].filter(({ o }) => !q.trim() || (o.orderRef + ' ' + (o.client || '') + ' ' + (o.truck || '')).toLowerCase().includes(q.trim().toLowerCase())).map(({ o, tag }) => (
                          <tr key={o.id}><td><b>{o.orderRef}</b><br /><span className="hint2"><Company name={o.client} /></span></td><td>{o.left.length}</td><td>{o.truck}</td><td><span className={'tag ' + (tag === 'Left over' ? 'st-on_break' : 'st-working')}>{tag}</span></td></tr>
                        ))}
                      </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="card">
                    <h2>No orders are booked for tomorrow</h2>
                    <p className="hint" style={{ marginTop: 0 }}>So this replays a usual day: {res.usualJobs} jobs for {res.workers} workers, taken from the last 30 days. Place orders on the Orders screen to see a real one.</p>
                    <div className="actions">
                      <label className="hint2">Jobs for the day <input type="number" min="0" value={planned} onChange={(e) => setPlanned(e.target.value)} style={{ width: 90 }} /></label>
                      <button className="btn" disabled={busy} onClick={() => run()}>{busy ? 'Running...' : 'Run again'}</button>
                    </div>
                  </div>
                )}

                <div className="card">
                  <h2>Want to test a change?</h2>
                  <p className="hint" style={{ marginTop: 0 }}>Someone on leave, a late truck, a rush from one company. The Surge planner replays this day with that change and tells you what to do about it.</p>
                  <a className="btn" href="#surge">Open the Surge planner</a>
                </div>
              </div>

              <div>
                <div className="card">
                  <h2>When does work pile up?</h2>
                  <Bars hours={res.hours} values={smart.queue} workers={res.workers} />
                  <p className="hint">Each bar is the number of boxes waiting for a free worker at the start of that hour. Red means too many are waiting.
                    {peak > 0 ? <> <b>The pile is biggest at {String(peakAt).padStart(2, '0')}:00, with {peak} boxes waiting.</b></> : <> <b>No box waits for a worker at any hour.</b></>}</p>
                </div>
                <button className="btn alt sm" style={{ marginBottom: 14 }} onClick={() => setDetail(!detail)}>{detail ? 'Hide the numbers' : 'Show the numbers behind this'}</button>
                {detail && (
                  <>
                    {spots.length > 0 && (
                      <div className="card">
                        <h2>Slowest places</h2>
                        <ul className="slow">
                          {spots.map((x) => <li key={x.area + x.hour}><b>{x.min} min</b> {x.area} around {String(x.hour).padStart(2, '0')}:00</li>)}
                        </ul>
                        <p className="hint">Average wait from the order arriving to a worker starting it. This is waiting for a person, not time in storage.</p>
                      </div>
                    )}
                    <Verdict smart={smart} old={old} />
                    <p className="hint">
                      "First free worker" gives each job to whoever is free. "Smart pick" thinks about urgency, speed and tiredness. Both play the same jobs.
                      {rules && <> Tea is at {hhmm(rules.teaStartHour)} and lunch at {hhmm(rules.lunchStartHour)}. A tired worker is a little slower, {+(rules.fatiguePerPoint * 100).toFixed(2)}% for each tiredness point above {rules.fatigueFrom}.  These are starting assumptions.</>}
                    </p>
                  </>
                )}
              </div>
            </div>
          </>
        )
      })()}
    </div>
  )
}
