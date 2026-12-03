import { STEP_ART } from './art2d'

const PALETTE = ['#2b5c84', '#b8741a', '#2f7d4f', '#8a4f9e', '#b3372e', '#3f7f8c', '#6b6f2a']
export function colorOf(name) {
  let h = 0
  for (const c of name || '') h = (h * 31 + c.charCodeAt(0)) >>> 0
  return PALETTE[h % PALETTE.length]
}

export const isoDay = (plus) => { const d = new Date(); d.setDate(d.getDate() + plus); return d.toLocaleDateString('en-CA') }
export const niceDay = (iso) => (iso ? new Date(iso + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : '')
export const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '')
export const stamp = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + clock(iso) : '')

export function Company({ name }) {
  if (!name) return <span className="hint2">No company</span>
  return <span className="co"><i style={{ background: colorOf(name) }} />{name}</span>
}

export function PaceBar({ pace, enough = true }) {
  if (!enough || pace == null) return <span className="hint2">Needs a few more jobs</span>
  const diff = Math.round((1 - pace) * 100)
  const half = (Math.min(40, Math.abs(diff)) / 40) * 50
  const fast = diff > 0
  const text = diff === 0 ? 'Normal speed' : `${Math.abs(diff)}% ${fast ? 'faster' : 'slower'} than normal`
  return (
    <div className="pace" title="The middle line is normal speed for the same jobs. Right is faster, left is slower.">
      <div className="pace-track">
        <u />
        {diff !== 0 && <i className={fast ? 'fast' : 'slow'} style={fast ? { left: '50%', width: half + '%' } : { right: '50%', width: half + '%' }} />}
      </div>
      <span>{text}</span>
    </div>
  )
}

export function Track({ o }) {
  const released = o.status !== 'NOT_RELEASED'
  const done = o.status === 'DONE'
  const steps = [
    { name: 'Order placed', sub: stamp(o.placedAt), st: 'done' },
    { name: 'Boxes picked', sub: !released ? 'Not given to workers yet' : done ? 'All boxes picked' : `${o.done} of ${o.total} picked`, st: done ? 'done' : released ? 'active' : 'todo' },
    { name: 'On the truck', sub: done ? `Loaded at ${clock(o.onTruckAt)}` : o.truckBy ? `Due by ${clock(o.truckBy)}` : `Leaves ${niceDay(o.dispatchDate)}`, st: done ? 'done' : 'todo' },
    { name: 'Reaches customer', sub: `Expected ${niceDay(o.deliveryDate)}`, st: done ? 'active' : 'todo' },
  ]
  return (
    <ol className="otrack">
      {steps.map((s, i) => (
        <li key={s.name} className={s.st}>
          <i>{s.st === 'done' ? '✓' : i + 1}</i>
          <div className="sart">{(() => { const Art = STEP_ART[i]; return <Art /> })()}</div>
          <b>{s.name}</b>
          <span>{s.sub}</span>
        </li>
      ))}
    </ol>
  )
}
