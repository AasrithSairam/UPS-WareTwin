import { useEffect, useMemo, useRef, useState } from 'react'
import { createMap, WORKER_COLORS } from './warehouse3d'
import { LiquidGlass } from './glass'

const SPEEDS = [[30, '30x'], [60, '60x'], [300, '300x'], [900, '900x'], [3000, '3000x']]
const hhmm = (sec) => {
  const m = Math.floor(sec / 60)
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0')
}

export default function Replay({ layout: fullLayout, res, title = 'Watch tomorrow happen' }) {
  const host = useRef(null)
  const map = useRef(null)
  const sim = useRef({ t: 0, playing: false, speed: 300, from: 0, to: 0 })
  const [which, setWhich] = useState('smart')
  const [shown, setShown] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(300)
  const [noWebgl, setNoWebgl] = useState(false)
  const layout = useMemo(() => {
    if (!res?.crew) return fullLayout
    const workers = res.crew.map((c) => fullLayout.workers.find((w) => w.id === c.id) || { id: c.id, name: c.name })
    return { ...fullLayout, workers }
  }, [fullLayout, res])
  const breaks = res?.[which]?.breaks
  const timeline = useMemo(() => res?.[which]?.timeline || [], [res, which])

  useEffect(() => {
    try { map.current = createMap(host.current, {}) } catch { setNoWebgl(true) }
    return () => { map.current?.dispose(); map.current = null }
  }, [])

  useEffect(() => {
    if (!map.current || !layout.floors.length) return
    map.current.setData(layout, [])
    map.current.setReplay(timeline.length ? timeline : null, breaks || [])
    const from = timeline.length ? Math.min(...timeline.map((e) => e.arrive)) : 0
    const to = timeline.length ? Math.max(...timeline.map((e) => e.end)) : 0
    sim.current = { ...sim.current, t: from, from, to, playing: false }
    map.current.setReplayTime(from)
    setShown(from); setPlaying(false)
  }, [layout, timeline, breaks])

  useEffect(() => {
    let raf = 0, last = performance.now(), tick = 0
    const loop = (now) => {
      raf = requestAnimationFrame(loop)
      const dt = (now - last) / 1000
      last = now
      const s = sim.current
      if (!s.playing || !map.current) return
      s.t = Math.min(s.to, s.t + dt * s.speed)
      map.current.setReplayTime(s.t)
      if (now - tick > 100) { tick = now; setShown(s.t) }
      if (s.t >= s.to) { s.playing = false; setPlaying(false); setShown(s.t) }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  function toggle() {
    const s = sim.current
    if (!s.playing && s.t >= s.to) { s.t = s.from }
    s.playing = !s.playing
    setPlaying(s.playing)
  }
  function seek(v) {
    sim.current.t = v
    map.current?.setReplayTime(v)
    setShown(v)
  }
  function pick(v) { sim.current.speed = v; setSpeed(v) }

  const s = sim.current
  const doneCount = timeline.filter((e) => e.end <= shown).length
  const mine = (id) => timeline.filter((e) => e.workerId === id).length

  return (
    <div className="card replay">
      <div className="rp-head">
        <div>
          <h2>{title}</h2>
          <p className="hint" style={{ margin: 0 }}>Each worker walks their jobs on the real route. A job takes as long as the simulation expects for that worker, so slow or tired workers walk slower. Drag to turn the view.</p>
        </div>
        <div className="rp-switch" role="group" aria-label="How jobs are given out">
          <button className={which === 'smart' ? 'on' : ''} onClick={() => setWhich('smart')}>Smart pick</button>
          <button className={which === 'old' ? 'on' : ''} onClick={() => setWhich('old')}>First free worker</button>
        </div>
      </div>

      {res && !timeline.length && <p className="msg">There is nothing to replay. If you just updated WareTwin, close the backend window and start it again with start-waretwin.bat, then run the day again.</p>}
      {noWebgl ? <p className="empty">This computer cannot show the 3D view.</p> : <div ref={host} className="rp-view" />}

      <LiquidGlass className="rp-bar" radius={16} bevelDepth={10} scale={30}>
        <button className="btn" onClick={toggle} disabled={!timeline.length}>{playing ? 'Pause' : shown >= s.to && s.to > 0 ? 'Play again' : 'Play'}</button>
        <div className="rp-speed" role="group" aria-label="Speed">
          {SPEEDS.map(([v, l]) => <button key={v} className={speed === v ? 'on' : ''} onClick={() => pick(v)}>{l}</button>)}
        </div>
        <b className="rp-clock">{hhmm(shown)}</b>
        <input className="rp-seek" type="range" min={s.from} max={Math.max(s.to, s.from + 1)} step="10" value={shown} onChange={(e) => seek(Number(e.target.value))} aria-label="Time of day" />
        <span className="hint2">{doneCount} of {timeline.length} jobs done</span>
      </LiquidGlass>
      <p className="hint" style={{ marginBottom: 6 }}>{speed}x means {speed >= 60 ? Math.round(speed / 60) + ' minutes' : speed + ' seconds'} of the warehouse day pass every second you watch.</p>

      <div className="rp-legend">
        {layout.workers.map((w, i) => (
          <span key={w.id}><i style={{ background: '#' + WORKER_COLORS[i % WORKER_COLORS.length].toString(16).padStart(6, '0') }} />{w.name.split(' ')[0]} <small>{mine(w.id)} jobs</small></span>
        ))}
      </div>
    </div>
  )
}
