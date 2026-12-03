import { useEffect, useState } from 'react'
import { api } from './api'
import { savedWarehouse } from './layout'
import Guide from './Guide'
import { PaceBar } from './ui'
import { Count } from './glass'

const STATE_TEXT = { WORKING: 'Working', FREE: 'Free', ON_BREAK: 'On break' }
const LEVEL_WORD = { GREEN: 'Fresh', AMBER: 'Getting tired', RED: 'Very tired' }

export function DrainBar({ value, level }) {
  return (
    <div className="dm">
      <div className={'drain ' + level.toLowerCase()}><i style={{ width: value + '%' }} /></div>
      <span>{value}</span>
    </div>
  )
}

const HUES = ['#2f6690', '#b3372e', '#2f7d4f', '#7a4fa0', '#c0661a', '#1f7a7a', '#8a6d1d', '#6b4a3a']
const RING = { GREEN: '#2f7d4f', AMBER: '#e0a800', RED: '#b3372e' }
const MIN_TAG = { DONE: ['Reached', 'ok'], ON_TRACK: ['On track', 'ok'], EARLY: ['Early in the day', 'ok'], BEHIND: ['Behind', 'bad'] }

function TiredRing({ value, level }) {
  const C = 2 * Math.PI * 34
  return (
    <div className="tring" title="Tiredness: 0 is fresh, 100 is worn out">
      <svg viewBox="0 0 84 84" aria-hidden="true">
        <circle cx="42" cy="42" r="34" fill="none" stroke="rgba(20,32,43,0.10)" strokeWidth="8" />
        <circle cx="42" cy="42" r="34" fill="none" stroke={RING[level]} strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(100, value) / 100)} transform="rotate(-90 42 42)" style={{ transition: 'stroke-dashoffset 0.9s cubic-bezier(0.2,0.8,0.2,1)' }} />
      </svg>
      <div><b><Count value={value} /></b><span>{LEVEL_WORD[level]}</span></div>
    </div>
  )
}

function CrewCard({ m, i, onTea, onLunch, onEnd }) {
  const initials = m.name.split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase()
  const pct = m.minJobs > 0 ? Math.min(100, Math.round((m.jobsToday / m.minJobs) * 100)) : 0
  const mark = m.minJobs > 0 ? Math.min(100, Math.round((m.expectedByNow / m.minJobs) * 100)) : 0
  const [tagText, tagKind] = MIN_TAG[m.targetState] || ['', 'ok']
  return (
    <div className={'card ccard st-' + m.state.toLowerCase()}>
      <div className="chead">
        <span className="avatar" style={{ background: HUES[i % HUES.length] }}>{initials}</span>
        <div className="cname">
          <b>{m.name}</b>
          <span className={'tag st-' + m.state.toLowerCase()}>{STATE_TEXT[m.state]}{m.breakType ? ` (${m.breakType === 'TEA' ? 'tea' : 'lunch'})` : ''}</span>
        </div>
        {m.enoughHistory && m.type && <span className={'ctype t-' + m.type.toLowerCase().replace('-', '')}>{m.type}</span>}
      </div>

      <div className="cmid">
        <TiredRing value={m.drain} level={m.drainLevel} />
        <div className="cnums">
          <div><b><Count value={m.jobsToday} /></b><span>jobs today</span></div>
          <div><b><Count value={m.workToday} /></b><span>min of work</span><em className={m.overWork > 8 ? 'slow' : ''}>{m.overWork > 0 ? '+' : ''}{m.overWork} vs crew</em></div>
        </div>
      </div>

      <div className="cmin">
        <div className="cminhead"><span>Daily minimum</span>{m.minJobs > 0 && <span className={'cpill ' + tagKind}>{tagText}</span>}</div>
        {m.minJobs > 0 ? (
          <>
            <div className="mbar"><i className={tagKind} style={{ width: pct + '%' }} />{mark > 0 && mark < 100 && <u style={{ left: mark + '%' }} title="Where they should be by now" />}</div>
            <span className="hint2">{m.jobsToday} of {m.minJobs} jobs{m.targetState === 'BEHIND' ? `, about ${m.expectedByNow} by now` : ''}</span>
          </>
        ) : <span className="hint2">Not enough history yet</span>}
      </div>

      <div className="cpace"><PaceBar pace={m.pace} enough={m.enoughHistory} /></div>
      {m.review && <div className="creview" title={m.reviewNote}>Worth a quiet check</div>}

      <div className="cact">
        {m.state === 'ON_BREAK' && <button className="btn alt sm" onClick={onEnd}>End break</button>}
        {m.state === 'FREE' && <><button className="btn alt sm" onClick={onTea}>Give tea</button><button className="btn alt sm" onClick={onLunch}>Give lunch</button></>}
        {m.state === 'WORKING' && <span className="hint2">On a job, breaks wait until it is done</span>}
      </div>
    </div>
  )
}

export default function Crew() {
  const wid = savedWarehouse()
  const [crew, setCrew] = useState([])
  const [rules, setRules] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    try {
      if (wid) setCrew(await api.list('crew', `?warehouseId=${wid}`))
      setError('')
    } catch (e) {
      setError('Cannot reach the server. ' + e.message)
    }
  }

  useEffect(() => {
    load()
    api.list('crew/rules').then(setRules).catch(() => {})
    const t = setInterval(load, 3000)
    return () => clearInterval(t)
  }, [])

  async function startBreak(workerId, type) {
    try { await api.save('breaks', { workerId, type }); load() } catch (e) { setError(e.message) }
  }
  async function endBreak(workerId) {
    try { await api.save('breaks/end', { workerId }); load() } catch (e) { setError(e.message) }
  }

  const count = (s) => crew.filter((m) => m.state === s).length
  const avgDrain = crew.length ? Math.round(crew.reduce((a, m) => a + m.drain, 0) / crew.length) : 0

  return (
    <div>
      <h1>Crew</h1>
      <Guide page="crew" />
      {!wid && <div className="card"><p className="empty">Choose a warehouse on the Setup screen first.</p></div>}
      {error && <p className="msg">{error}</p>}

      {wid && (
        <>
          <div className="stats">
            <div className="stat"><span>Workers</span><b><Count value={crew.length} /></b></div>
            <div className="stat"><span>Working now</span><b><Count value={count('WORKING')} /></b></div>
            <div className="stat"><span>Free</span><b><Count value={count('FREE')} /></b></div>
            <div className="stat"><span>On a break</span><b><Count value={count('ON_BREAK')} /></b></div>
            <div className="stat"><span>Average tiredness</span><b><Count value={avgDrain} /></b></div>
            <div className="stat"><span>Very tired</span><b>{crew.filter((m) => m.drainLevel === 'RED').length}</b></div>
          </div>

          {crew.length === 0 ? <div className="card"><p className="empty">No workers yet. Add them on the Setup screen.</p></div> : (
            <>
              <div className="crewgrid">
                {crew.map((m, i) => <CrewCard key={m.workerId} m={m} i={i} onTea={() => startBreak(m.workerId, 'TEA')} onLunch={() => startBreak(m.workerId, 'LUNCH')} onEnd={() => endBreak(m.workerId)} />)}
              </div>
              {crew.some((m) => m.review) && (
                <div className="notice" style={{ marginTop: 4 }}>
                  <b>Worth a quiet check</b>
                  <ul>{crew.filter((m) => m.review).map((m) => <li key={m.workerId}><b>{m.name}:</b> {m.reviewNote}</li>)}</ul>
                </div>
              )}
              <p className="hint">Speed compares each worker with the normal time for the same jobs over the last 30 days. Age is never used to decide who gets a job.</p>
            </>
          )}

          {rules && (
            <details className="card">
              <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: 16 }}>How the numbers work</summary>
              <div className="twocol">
                <div>
                  <h3>Speed</h3>
                  <p className="hint">The worker's real time compared with the normal time for the same jobs, over the last 30 days. Faster than normal is a Sprinter, slower is Easy-pace, in between is Steady. With fewer than {rules.minJobsForPace} jobs it is not shown.</p>
                  <h3>Daily minimum</h3>
                  <p className="hint">
                    The least jobs a worker should finish in a day. It is the higher of: {Math.round(rules.minShareOfTeam * 100)}% of what the middle worker usually finishes, or a fixed floor. The floor is {Math.round(rules.floorShareOfCapacity * 100)}% of the jobs that fit in a shift at normal job time, when a worker is on jobs about {Math.round(rules.busyShare * 100)}% of the shift (the rest is waiting for orders, walking and breaks). Because the floor uses normal job times, it does not fall if the whole crew slows down.
                    Nobody is marked behind early in the day: the target grows through the shift ({rules.shiftStartHour}:00 to {rules.shiftEndHour}:00) and break time is left out.
                    "Worth a quiet check" needs a pattern: {rules.reviewAfterShortDays} or more short days in the last 14, and a pace {rules.reviewSlowerThanTeam} times the middle worker's or {rules.reviewAbsPace} times normal. One slow day never counts. It starts a conversation, it is not a verdict.
                  </p>
                  <h3>Tiredness (0 fresh, 100 worn out)</h3>
                  <p className="hint">
                    It depends on the work done today. Every finished job adds {rules.pointsPerJob} points. Floor 2 jobs count {rules.floor2Times} times and floor 3 jobs {rules.floor3Times} times.
                    A heavy box adds {rules.heavyExtra}, and a walk over {rules.longWalkMeters} m adds {rules.longWalkExtra}.
                    A tea break takes off {rules.teaCredit}, lunch {rules.lunchCredit}, and every quiet minute between jobs takes off {rules.restPerMinute}.
                    Green is under {rules.greenBelow}, amber is up to {rules.redAbove}, red is above that.
                  </p>
                </div>
                <div>
                  <h3>Who gets a new job</h3>
                  <ul className="hint">
                    <li><b>Urgent:</b> the fastest worker who is free, or free within {rules.urgentWaitSeconds / 60} minutes.</li>
                    <li><b>Normal and low:</b> whoever has the least work so far today, counted at normal pace, among those free (or free within {rules.normalWaitSeconds / 60} minutes). The same job counts the same for everyone, so a fast worker is not given more just for being fast.</li>
                    <li>Nobody on a break is chosen. Nobody with drain {rules.tooTired} or more is chosen unless there is no one else.</li>
                  </ul>
                  <p className="hint">These are starting assumptions. A manager can change them on the Settings screen.</p>
                </div>
              </div>
            </details>
          )}
        </>
      )}
    </div>
  )
}
