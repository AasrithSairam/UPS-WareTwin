import { useEffect, useState } from 'react'
import { api } from './api'

export default function ManualTap() {
  const [on, setOn] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.list('manual-tap').then((r) => setOn(!!r.enabled)).catch(() => setError('Could not read the setting.'))
  }, [])

  async function flip() {
    setError('')
    try {
      const r = await api.save('manual-tap', { enabled: !on })
      setOn(!!r.enabled)
    } catch (e) {
      setError('Could not save. ' + e.message)
    }
  }

  return (
    <div className="card resetcard">
      <h2>Tap buttons for workers</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        When on, the worker phone shows the buttons "I am at the shelf" and "I am at the truck" next to the stickers, which helps for testing without stickers.
        When off, the buttons are hidden and the server refuses button taps, so workers have to touch the real stickers. Only managers can change this.
      </p>
      {on !== null && <p className="hint2" style={{ margin: '0 0 8px' }}>Right now: <b>{on ? 'On' : 'Off'}</b></p>}
      {on !== null && <button className="btn" onClick={flip}>{on ? 'Turn off tap buttons' : 'Turn on tap buttons'}</button>}
      {error && <p className="msg" style={{ marginBottom: 0 }}>{error}</p>}
    </div>
  )
}
