import { useState } from 'react'

const go = (page) => { window.location.hash = '#' + page }

const STEPS = [
  { title: 'A worker taps', text: 'Tap the box to start. Tap the truck to finish.', art: 'tap' },
  { title: 'WareTwin learns', text: 'Every finished job teaches it how long work really takes.', art: 'learn' },
  { title: 'Jobs find the right person', text: 'Urgent jobs go to the fastest. Tired people get a rest.', art: 'assign' },
  { title: 'Try tomorrow first', text: 'Add a rush and see where the day gets stuck.', art: 'plan' },
]

function Art({ kind }) {
  if (kind === 'tap') return (
    <svg viewBox="0 0 240 130" className="art" role="presentation">
      <rect x="20" y="62" width="46" height="36" rx="4" className="a-box" />
      <rect x="170" y="52" width="52" height="46" rx="4" className="a-truck" />
      <circle cx="43" cy="62" r="6" className="a-ripple r1" />
      <circle cx="43" cy="62" r="6" className="a-ripple r2" />
      <path d="M66 82 H170" className="a-line" />
      <circle r="6" className="a-dot"><animateMotion dur="2.4s" begin="0.6s" repeatCount="indefinite" path="M66 82 H170" /></circle>
    </svg>
  )
  if (kind === 'learn') return (
    <svg viewBox="0 0 240 130" className="art" role="presentation">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => <rect key={i} x={26 + i * 28} y={110 - (28 + ((i * 37) % 50))} width="16" height={28 + ((i * 37) % 50)} rx="2" className="a-bar" style={{ animationDelay: 0.1 * i + 's' }} />)}
      <path d="M20 84 C70 70 110 64 220 44" className="a-curve" />
    </svg>
  )
  if (kind === 'assign') return (
    <svg viewBox="0 0 240 130" className="art" role="presentation">
      <rect x="18" y="48" width="36" height="30" rx="4" className="a-box" />
      {[0, 1, 2].map((i) => <circle key={i} cx="150" cy={30 + i * 36} r="13" className={'a-person' + (i === 1 ? ' pick' : '')} />)}
      <path d="M54 63 C90 63 110 66 136 66" className="a-line pick-line" />
    </svg>
  )
  return (
    <svg viewBox="0 0 240 130" className="art" role="presentation">
      <path d="M20 100 H220" className="a-axis" />
      <path d="M20 96 C80 92 120 80 220 40" className="a-before" />
      <path d="M20 96 C80 94 130 90 220 74" className="a-after" />
    </svg>
  )
}

const FIND = [
  ['home', 'Home', 'Today at a glance'],
  ['map', 'Map', 'See and click every box'],
  ['jobs', 'Jobs', 'Give out work'],
  ['crew', 'Crew', 'Speed and tiredness'],
  ['tomorrow', 'Tomorrow', 'Rehearse the next day'],
]

export default function HelpPage() {
  const [i, setI] = useState(0)
  const s = STEPS[i]
  return (
    <div>
      <h1>How WareTwin works</h1>
      <p className="sub">Four steps. About a minute.</p>

      <div className="card helpcard">
        <div className="help-art" key={i}><Art kind={s.art} /></div>
        <div className="help-text" key={'t' + i}>
          <small>Step {i + 1} of {STEPS.length}</small>
          <h2>{s.title}</h2>
          <p>{s.text}</p>
        </div>
        <div className="help-nav">
          <button className="btn alt" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
          <div className="dots">{STEPS.map((_, k) => <button key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} aria-label={`Step ${k + 1}`} />)}</div>
          {i < STEPS.length - 1
            ? <button className="btn" onClick={() => setI(i + 1)}>Next</button>
            : <button className="btn" onClick={() => go('home')}>Go to Home</button>}
        </div>
      </div>

      <div className="card">
        <h2>Where to find things</h2>
        <ul className="findlist">
          {FIND.map(([p, name, what]) => (
            <li key={p}><button onClick={() => go(p)}><b>{name}</b><span>{what}</span></button></li>
          ))}
        </ul>
        <p className="hint">Tracker, Data and model, Setup and Settings are under Behind the scenes in the menu.</p>
      </div>

      <div className="card">
        <h2>Try it in one minute</h2>
        <ol className="steps plain">
          <li><i>1</i><span>Open the Map and click a box.</span></li>
          <li><i>2</i><span>Press "Create a job for this box".</span></li>
          <li><i>3</i><span>Press "Suggest worker" and read the reason.</span></li>
        </ol>
      </div>
    </div>
  )
}
