import { useEffect, useState } from 'react'
import { api, token } from './api'
import { LiquidGlass } from './glass'

export default function Login({ onLogin }) {
  const [first, setFirst] = useState(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [who, setWho] = useState('MANAGER')

  useEffect(() => {
    api.list('auth/status')
      .then((s) => setFirst(!s.hasManager))
      .catch(() => setError('Cannot reach the server. Is the backend running?'))
  }, [])

  async function submit(e) {
    e.preventDefault()
    setError('')
    try {
      const session = await api.save(first ? 'auth/first-manager' : 'auth/login', { username, password })
      if (!first && session.role !== who) {
        try { token.set(session.token); await api.save('auth/logout') } catch {  }
        token.clear()
        setError(who === 'WORKER' ? 'This is a manager login. Choose Manager above.' : 'This is a worker login. Choose Worker above.')
        return
      }
      token.set(session.token)
      onLogin(session)
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="login">
      <div className="login-split">
        <section className="login-art" aria-hidden="true">
          <div className="name"><i />WareTwin</div>
          <div>
            <h2>Know what is happening in the warehouse, and what comes next.</h2>
            <p>WareTwin keeps a live copy of your warehouse. See every job and every worker today, and rehearse tomorrow before it happens.</p>
            <svg viewBox="0 0 640 330" role="presentation">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => <line key={'v' + i} className="lg-grid" x1={60 + i * 42.5} x2={60 + i * 42.5} y1="20" y2="310" />)}
              {[0, 1, 2].map((r) => (
                <g key={r}>
                  <rect className="lg-rack" x="60" y={40 + r * 90} width="340" height="30" rx="3" />
                  {[1, 2, 3, 4, 5, 6, 7].map((i) => <rect key={i} className="lg-bay" x={60 + i * 42.5 - 1} y={40 + r * 90} width="2" height="30" />)}
                </g>
              ))}
              {[0, 1, 2].map((t) => (
                <g key={t}>
                  <rect className="lg-dock" x="500" y={44 + t * 90} width="92" height="44" rx="4" />
                  <rect className="lg-truck" x="530" y={52 + t * 90} width="56" height="28" rx="3" />
                </g>
              ))}
              <rect className="lg-box" x="242" y="123" width="18" height="14" rx="2" />
              <path id="lg-path" className="lg-route" d="M251 138 V190 H470 V222 H505" />
              <circle className="lg-walker" r="7">
                <animateMotion dur="5s" begin="0.4s" repeatCount="indefinite" keyPoints="0;1" keyTimes="0;1" calcMode="linear">
                  <mpath href="#lg-path" />
                </animateMotion>
              </circle>
            </svg>
          </div>
          <p style={{ fontSize: 14 }}>Each job is one box taken to one truck. WareTwin measures that route.</p>
        </section>
        <section className="login-form">
          <LiquidGlass className="login-box" radius={26} bevelDepth={18} scale={56} tint={0.1}>
            <h1>{first ? 'Create the manager account' : 'Log in'}</h1>
            <p className="sub">{first ? 'This is the first time WareTwin is running here.' : 'Use the login name and password you were given.'}</p>
            {first === false && (
              <div className="door" role="tablist" aria-label="Log in as">
                <button type="button" role="tab" aria-selected={who === 'MANAGER'} className={who === 'MANAGER' ? 'on' : ''} onClick={() => { setWho('MANAGER'); setError('') }}>
                  <b>Manager</b><span>Orders, stock, plans</span>
                </button>
                <button type="button" role="tab" aria-selected={who === 'WORKER'} className={who === 'WORKER' ? 'on' : ''} onClick={() => { setWho('WORKER'); setError('') }}>
                  <b>Worker</b><span>My jobs, scan and tap</span>
                </button>
              </div>
            )}
            {first !== null && (
              <form onSubmit={submit}>
                <label>{who === 'WORKER' && !first ? 'Worker ID' : 'Login name'}
                  <input type="text" autoCapitalize="none" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
                </label>
                <label>Password
                  <input type="password" autoComplete={first ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                {first && <p className="hint">At least 6 characters. Write it down, there is no reset yet.</p>}
                <button className="btn wide" type="submit">{first ? 'Create manager account' : who === 'WORKER' ? 'Log in as worker' : 'Log in as manager'}</button>
              </form>
            )}
            {error && <p className="msg">{error}</p>}
          </LiquidGlass>
        </section>
      </div>
    </div>
  )
}
