import { useEffect, useState } from 'react'
import { api } from './api'
import Guide from './Guide'

const GROUP_NOTES = {
  'Drain meter': 'How quickly a worker gets tired and how much a break helps. The meter goes from 0 to 100.',
  'Pace and style': 'How the pace score is turned into Sprinter, Steady or Easy-pace.',
  'Smart pick': 'The rules for who gets a new job, and how long each kind of job may wait.',
  'Fair minimum': 'The least a worker should finish in a day, so the crew shares the work fairly. It is a share of what the middle worker normally finishes.',
  'Day simulator': 'What the Tomorrow screen assumes about breaks and tiredness.',
}

export default function Settings() {
  const [items, setItems] = useState([])
  const [edits, setEdits] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () => api.list('settings').then((r) => { setItems(r); setEdits({}) }).catch((e) => setError('Cannot load the settings. ' + e.message))
  useEffect(() => { load() }, [])

  const groups = [...new Set(items.map((i) => i.group))]
  const changed = Object.entries(edits).filter(([k, v]) => v !== '' && Number(v) !== items.find((i) => i.key === k)?.value)

  async function save() {
    setBusy(true); setError(''); setNotice('')
    try {
      const body = Object.fromEntries(changed.map(([k, v]) => [k, Number(v)]))
      const r = await api.save('settings', body)
      setItems(r); setEdits({})
      setNotice('Saved. The Crew, Jobs and Tomorrow screens now use these numbers.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  async function reset() {
    if (!window.confirm('Put every number back to its starting value?')) return
    setBusy(true); setError(''); setNotice('')
    try {
      setItems(await api.save('settings/reset', {})); setEdits({})
      setNotice('All numbers are back to their starting values.')
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  return (
    <div>
      <h1>Settings</h1>
      <Guide page="settings" />
      {error && <p className="msg">{error}</p>}
      {notice && <p className="okmsg">{notice}</p>}

      {groups.map((g) => (
        <div className="card" key={g}>
          <h2>{g}</h2>
          <p className="hint" style={{ marginTop: -6 }}>{GROUP_NOTES[g]}</p>
          <div className="settings">
            {items.filter((i) => i.group === g).map((i) => {
              const v = edits[i.key] ?? i.value
              const different = Number(v) !== i.default
              return (
                <label key={i.key} className="setrow">
                  <span>{i.label}<small>{different ? `starting value ${i.default}` : ' '}</small></span>
                  <input type="number" step="any" min="0" value={v} onChange={(e) => setEdits({ ...edits, [i.key]: e.target.value })} />
                  <em>{i.unit}</em>
                </label>
              )
            })}
          </div>
        </div>
      ))}

      <div className="savebar">
        <button className="btn" disabled={busy || changed.length === 0} onClick={save}>{busy ? 'Saving...' : changed.length ? `Save ${changed.length} change${changed.length === 1 ? '' : 's'}` : 'No changes'}</button>
        <button className="btn alt" disabled={busy} onClick={reset}>Reset everything to starting values</button>
      </div>
    </div>
  )
}
