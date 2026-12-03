import { useState } from 'react'
import { api } from './api'

export default function EntityTab({ name, rows, columns, fields, extra = {}, makeCode, afterSave, onChange }) {
  const blank = () => Object.fromEntries(fields.map((f) => [f.key, f.start ?? (f.type === 'check' ? false : '')]))
  const [form, setForm] = useState(blank)
  const [error, setError] = useState('')

  const set = (key, value) => setForm({ ...form, [key]: value })

  async function add(e) {
    e.preventDefault()
    setError('')
    const item = { ...extra }
    for (const f of fields) {
      const v = form[f.key]
      if (f.required && (v === '' || v === undefined)) return setError(`Please fill in "${f.label}".`)
      if (!f.side) item[f.key] = f.type === 'number' || f.type === 'select' ? (v === '' ? null : Number(v)) : v
    }
    try {
      const saved = await api.save(name, item)
      if (makeCode) await api.save(name, { ...saved, nfcCode: makeCode(saved.id) })
      if (afterSave) {
        try {
          await afterSave(saved, form)
        } catch (err) {
          await api.remove(name, saved.id)
          throw err
        }
      }
      setForm(blank())
      onChange()
    } catch (err) {
      setError('Could not save. ' + err.message)
    }
  }

  async function remove(row) {
    if (!window.confirm('Delete this item?')) return
    try {
      await api.remove(name, row.id)
      onChange()
    } catch (err) {
      setError('Could not delete. ' + err.message)
    }
  }

  return (
    <div>
      {rows.length === 0 ? (
        <div className="empty">Nothing added yet.</div>
      ) : (
        <table>
          <thead>
            <tr>
              {columns.map((c) => <th key={c.label}>{c.label}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {columns.map((c) => (
                  <td key={c.label} className={c.code ? 'code' : ''}>{c.show ? c.show(r) : String(r[c.key] ?? '')}</td>
                ))}
                <td><button className="link" onClick={() => remove(r)}>Delete</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <form className="form" onSubmit={add}>
        {fields.map((f) =>
          f.type === 'check' ? (
            <label key={f.key} className="check">
              <input type="checkbox" checked={form[f.key]} onChange={(e) => set(f.key, e.target.checked)} />
              {f.label}
            </label>
          ) : f.type === 'select' ? (
            <label key={f.key}>
              {f.label}
              <select value={form[f.key]} onChange={(e) => set(f.key, e.target.value)}>
                <option value="">Choose...</option>
                {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          ) : (
            <label key={f.key}>
              {f.label}
              <input type={f.type === 'number' ? 'number' : f.type === 'password' ? 'password' : 'text'} min={f.type === 'number' ? 0 : undefined} step={f.type === 'number' ? 'any' : undefined}
                autoComplete={f.type === 'password' ? 'new-password' : 'off'}
                value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} />
            </label>
          )
        )}
        <button className="btn" type="submit">Add</button>
      </form>
      {error && <p className="msg">{error}</p>}
    </div>
  )
}
