import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import { mmss } from './layout'
import { DrainBar } from './Crew'
import { LiquidGlass } from './glass'

const when = (iso) => (iso ? new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const gap = (j) => (j.expectedSeconds ? j.actualSeconds - j.expectedSeconds : 0)

function Compare({ expected, actual }) {
  const top = Math.max(expected || 1, actual || 1)
  return (
    <div className="cmp">
      <div><span>Expected</span><i style={{ width: (100 * (expected || 0)) / top + '%' }} /><b>{mmss(expected || 0)}</b></div>
      <div className={actual > expected ? 'slow' : 'fast'}><span>Actual</span><i style={{ width: (100 * (actual || 0)) / top + '%' }} /><b>{mmss(actual || 0)}</b></div>
    </div>
  )
}

export default function Phone({ user, code, onLogout }) {
  const isWorker = user.role === 'WORKER'
  const [tab, setTab] = useState('jobs')
  const [result, setResult] = useState(null)
  const [jobs, setJobs] = useState([])
  const [boxes, setBoxes] = useState([])
  const [trucks, setTrucks] = useState([])
  const [me, setMe] = useState(null)
  const [now, setNow] = useState(Date.now())
  const [nfc, setNfc] = useState('idle')
  const [manual, setManual] = useState(false)
  const sent = useRef(false)
  const lastRead = useRef({ code: '', at: 0 })

  const refresh = useCallback(async () => {
    try {
      const [j, m] = await Promise.all([api.list('jobs'), api.list('crew/me')])
      setJobs(j.filter((x) => x.workerId === user.workerId))
      setMe(m)
    } catch {  }
  }, [user.workerId])

  const sendTap = useCallback(async (c, byButton = false) => {
    try {
      const r = await api.save('tap', { nfcCode: c, workerId: user.workerId, manual: byButton })
      setResult(r)
      if (r.ok) setTab('jobs')
      refresh()
    } catch (e) {
      setResult({ ok: false, message: 'Could not send the tap. ' + e.message })
    }
  }, [user.workerId, refresh])

  useEffect(() => {
    Promise.all([api.list('boxes'), api.list('trucks')])
      .then(([b, t]) => { setBoxes(b); setTrucks(t) })
      .catch(() => setResult({ ok: false, message: 'Cannot reach the server. Check the Wi-Fi.' }))
    if (isWorker && code && !sent.current) { sent.current = true; sendTap(code) }
    else if (isWorker) refresh()
    const tick = setInterval(() => setNow(Date.now()), 1000)
    const loadManual = () => api.list('manual-tap').then((r) => setManual(!!r.enabled)).catch(() => {})
    loadManual()
    const poll = setInterval(() => { if (isWorker) { refresh(); loadManual() } }, 5000)
    return () => { clearInterval(tick); clearInterval(poll) }
  }, [])

  async function startNfc() {
    if (!('NDEFReader' in window)) { setNfc('unsupported'); return }
    try {
      const reader = new window.NDEFReader()
      await reader.scan()
      setNfc('on')
      reader.onreading = (ev) => {
        for (const rec of ev.message.records) {
          const text = new TextDecoder().decode(rec.data)
          const hit = text.match(/(SHF|TRK|BOX)-\d+|[A-Z]+\d+-\d+/i)
          if (!hit) continue
          const c = hit[0].toUpperCase()
          if (lastRead.current.code === c && Date.now() - lastRead.current.at < 3000) return
          lastRead.current = { code: c, at: Date.now() }
          sendTap(c)
          return
        }
      }
    } catch { setNfc('error') }
  }

  async function breakAction(path, type) {
    setResult(null)
    try { setMe(await api.save(path, { type })) } catch (e) { setResult({ ok: false, message: e.message }) }
  }

  const boxOf = (j) => boxes.find((b) => b.id === j.boxId)
  const truckOf = (j) => trucks.find((t) => t.id === j.truckId)
  const onBreak = me?.state === 'ON_BREAK'
  const running = jobs.find((j) => j.status === 'RUNNING')
  const waiting = jobs.filter((j) => j.status === 'WAITING')
  const done = jobs.filter((j) => j.status === 'DONE').sort((a, b) => new Date(b.finishedAt) - new Date(a.finishedAt))
  const doneToday = done.filter((j) => new Date(j.finishedAt).toDateString() === new Date().toDateString())
  const next = waiting[0]

  const what = (j) => {
    const b = boxOf(j)
    return b?.product ? (b.client ? b.client + ': ' : '') + b.product : ''
  }

  const totalExp = done.reduce((a, j) => a + (j.expectedSeconds || 0), 0)
  const totalAct = done.reduce((a, j) => a + (j.actualSeconds || 0), 0)
  const onTime = done.filter((j) => gap(j) <= 0).length

  return (
    <div className="phone">
      <div className="phone-head"><b>WareTwin</b> <span>{user.name}</span></div>
      <div className="phone-body">
        {!isWorker && <div className="notice badn">You are logged in as a manager. Taps only work for worker accounts. Log out and use the Worker button on the login page.</div>}
        {result && <div className={'notice ' + (result.ok ? 'good' : 'badn')}>{result.message}</div>}

        {isWorker && onBreak && (
          <div className="breakcard" role="status">
            <div className="label">{me.breakType === 'LUNCH' ? 'Lunch break' : 'Tea break'}, given by your manager</div>
            <b className="timer">{mmss(Math.max(0, (now - new Date(me.breakSince || now).getTime()) / 1000))}</b>
            <p>Take your time. Your tiredness goes down while you rest. New jobs and taps wait until you are back.</p>
            <button className="big" onClick={() => breakAction('breaks/end')}>I am back</button>
          </div>
        )}

        {isWorker && tab === 'jobs' && (
          <section>

            {!onBreak && running && (() => {
              const secs = (now - new Date(running.startedAt).getTime()) / 1000
              const pct = Math.min(100, (100 * secs) / (running.expectedSeconds || 1))
              return (
                <div className="jobcard run">
                  <div className="label">Job running</div>
                  <div className="timer">{mmss(secs)}</div>
                  <div className={'pbar' + (secs > running.expectedSeconds ? ' over' : '')}><i style={{ width: pct + '%' }} /></div>
                  <div className="hint">Expected {mmss(running.expectedSeconds)}. {secs > running.expectedSeconds ? 'You are over the expected time.' : 'You are within the expected time.'}</div>
                  <ol className="steps">
                    <li className="ok">Shelf tapped, timer started</li>
                    <li className="now">Carry <b>{boxOf(running)?.label}</b> to <b>{truckOf(running)?.name}</b></li>
                    <li>Tap the truck sticker to stop the timer</li>
                  </ol>
                  {what(running) && <div className="hint">{what(running)}</div>}
                  {manual ? <button className="big" onClick={() => sendTap(truckOf(running)?.nfcCode, true)}>I am at the truck (tap)</button> : <div className="hint">Touch the truck sticker with your phone.</div>}
                </div>
              )
            })()}

            {!onBreak && !running && next && (
              <div className="jobcard">
                <div className="label">Your next job</div>
                <div className="jobline">Take <b>{boxOf(next)?.label}</b> to <b>{truckOf(next)?.name}</b></div>
                {what(next) && <div className="hint">{what(next)}</div>}
                <div className="exp"><span>Expected time</span><b>{mmss(next.expectedSeconds)}</b></div>
                <ol className="steps">
                  <li className="now">Go to shelf <b>{boxOf(next)?.label}</b> and tap its sticker</li>
                  <li>Carry the box to {truckOf(next)?.name}</li>
                  <li>Tap the truck sticker</li>
                </ol>
                {manual ? <button className="big" onClick={() => sendTap('BOXID-' + boxOf(next)?.id, true)}>I am at the shelf (start)</button> : <div className="hint">Touch the shelf sticker with your phone.</div>}
              </div>
            )}

            {!onBreak && !running && !next && <p className="empty">No job for you right now. Your manager gives you jobs from the Orders page.</p>}

            {waiting.length > (running ? 0 : 1) && (
              <>
                <h3 className="sec">Coming up</h3>
                <ul className="joblist">
                  {waiting.slice(running ? 0 : 1).map((j) => (
                    <li key={j.id}>
                      <div><b>{boxOf(j)?.label}</b> to {truckOf(j)?.name}<small>{what(j)}</small></div>
                      <span>{mmss(j.expectedSeconds)}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <p className="hint">{doneToday.length} done today.</p>
          </section>
        )}

        {isWorker && tab === 'scan' && (
          <section>
            <h2>Scan and tap</h2>
            <p className="hint">Touch the back of your phone to a sticker. A shelf sticker starts the timer. A truck sticker stops it.</p>
            <div className={'nfcbox ' + nfc}>
              <div className="ring"><i /></div>
              <b>{nfc === 'on' ? 'Ready. Touch a sticker now.' : 'Reader is off'}</b>
              {nfc !== 'on' && <button className="big" onClick={startNfc}>Turn on the reader</button>}
              {nfc === 'unsupported' && <small>This phone or browser cannot read stickers inside the app. Just touch the sticker: your phone opens WareTwin by itself.{manual ? ' Or use the buttons below.' : ''}</small>}
              {nfc === 'error' && <small>The reader could not start. Check that NFC is on in phone settings, then try again.</small>}
            </div>
            {manual && <>
            <h3 className="sec">No sticker? Use a button</h3>
            <button className="big alt" disabled={!next || !!running || onBreak} onClick={() => sendTap('BOXID-' + boxOf(next)?.id, true)}>
              At the shelf: start my next job{next && !running ? ' (' + boxOf(next)?.label + ')' : ''}
            </button>
            <button className="big alt" disabled={!running} onClick={() => sendTap(truckOf(running)?.nfcCode, true)}>
              At the truck: finish my job{running ? ' (' + truckOf(running)?.name + ')' : ''}
            </button>
            </>}
          </section>
        )}

        {isWorker && tab === 'history' && (
          <section>
            <h2>My finished jobs</h2>
            {done.length === 0 ? <p className="empty">Nothing yet. Jobs you finish show up here with the expected time next to the real time.</p> : (
              <>
                <div className="hstat">
                  <div><b>{done.length}</b><span>jobs done</span></div>
                  <div><b>{onTime}</b><span>within expected time</span></div>
                  <div><b>{totalExp ? Math.abs(Math.round((100 * (totalAct - totalExp)) / totalExp)) + '%' : '-'}</b><span>{totalAct <= totalExp ? 'faster than expected' : 'slower than expected'}</span></div>
                </div>
                <ul className="hist">
                  {done.map((j) => (
                    <li key={j.id}>
                      <div className="top"><b>{boxOf(j)?.label} to {truckOf(j)?.name}</b><small>{when(j.finishedAt)}</small></div>
                      {what(j) && <small>{what(j)}</small>}
                      <Compare expected={j.expectedSeconds} actual={j.actualSeconds} />
                      <small className={gap(j) > 0 ? 'late' : 'early'}>{gap(j) > 0 ? mmss(gap(j)) + ' slower than expected' : mmss(-gap(j)) + ' faster than expected'}</small>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
        )}

        {isWorker && tab === 'me' && me && (
          <section>
            <h2>{user.name}</h2>
            <div className="drainphone">
              <div className="label">Tiredness today</div>
              <DrainBar value={me.drain} level={me.drainLevel} />
              <div className="hint">{me.jobsToday} jobs done today. {me.drainLevel === 'RED' ? 'You are very tired. Please take a break.' : me.drainLevel === 'AMBER' ? 'Getting tired. A break helps.' : 'You are fresh.'}</div>
            </div>
            {me.minJobs > 0 && (
              <div className="drainphone">
                <div className="label">Daily minimum</div>
                <div className={'drain ' + (me.targetState === 'BEHIND' ? 'amber' : 'green')}><i style={{ width: Math.min(100, Math.round(me.jobsToday / me.minJobs * 100)) + '%' }} /></div>
                <div className="hint">
                  {me.jobsToday} of {me.minJobs} jobs.{' '}
                  {me.targetState === 'DONE' ? 'Minimum reached. Anything more is a bonus.' : me.targetState === 'BEHIND' ? `About ${me.expectedByNow} should be done by now. Keep going.` : me.targetState === 'EARLY' ? 'The day has just started.' : 'You are on track.'}
                </div>
              </div>
            )}
            <p className="hint">Tea and lunch breaks are given by your manager. When one starts, it appears here on your phone.</p>
            <button className="big alt" onClick={onLogout}>Log out</button>
          </section>
        )}

        {!isWorker && <button className="big alt" onClick={onLogout}>Log out ({user.name})</button>}
      </div>

      {isWorker && (
        <LiquidGlass as="nav" className="tabbar" radius={28} bevelDepth={16} scale={40} aria-label="Worker menu">
          {[['jobs', 'My jobs'], ['scan', 'Scan'], ['history', 'History'], ['me', 'Me']].map(([id, label]) => (
            <button key={id} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => { setTab(id); setResult(null) }}>
              {label}{id === 'jobs' && waiting.length + (running ? 1 : 0) > 0 && <em>{waiting.length + (running ? 1 : 0)}</em>}
            </button>
          ))}
        </LiquidGlass>
      )}
    </div>
  )
}
