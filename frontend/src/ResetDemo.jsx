import { useState } from 'react'
import { resetDemo } from './resetDemoData'
import { rememberWarehouse } from './layout'

export default function ResetDemo() {
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [pct, setPct] = useState(0)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function go() {
    setBusy(true); setError(''); setDone(false); setSure(false); setPct(0)
    try {
      const r = await resetDemo((t, p) => { setText(t); setPct(p) })
      rememberWarehouse(r.warehouseId)
      setDone(true)
    } catch (e) {
      setError('The reset stopped: ' + e.message + '. Press Reset again to continue from a clean start.')
    }
    setBusy(false)
  }

  return (
    <div className="card resetcard">
      <h2>Reset the demo from now</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        Rebuilds the demo warehouse so that everything counts from this moment: the last 30 days of past work, orders for today, orders for tomorrow and orders for the days after.
        It takes 2 to 3 minutes. Use it before each demo. Workers, trucks and shelves are kept, and all jobs and orders are replaced.
      </p>
      {!busy && !sure && <button className="btn" onClick={() => setSure(true)}>Reset from now</button>}
      {!busy && sure && (
        <div className="actions">
          <span className="hint2">This replaces all current orders and jobs. Continue?</span>
          <button className="btn" onClick={go}>Yes, reset</button>
          <button className="btn alt" onClick={() => setSure(false)}>Cancel</button>
        </div>
      )}
      {busy && (
        <div>
          <div className="resetbar"><i style={{ width: pct + '%' }} /></div>
          <p className="hint2" style={{ margin: '8px 0 0' }}>{text}. Keep this page open.</p>
        </div>
      )}
      {done && <p className="okmsg" style={{ marginBottom: 0 }}>Done. Open Tomorrow or Orders to see the new day. Past data and the model are refreshed too.</p>}
      {error && <p className="msg" style={{ marginBottom: 0 }}>{error}</p>}
    </div>
  )
}
