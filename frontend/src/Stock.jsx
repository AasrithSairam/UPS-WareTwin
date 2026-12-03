import { useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { loadLayout, rememberWarehouse, savedWarehouse } from './layout'
import Guide from './Guide'
import { Company, isoDay, niceDay } from './ui'

const NEW = { client: '', product: '', count: 4, weightKg: '', stayDays: 14, shelfId: '', origin: '', inboundTruck: '', bookedBy: '' }
const PAGE = 60

const when = (d) => (d ? niceDay(d) : '-')

function Journey({ b }) {
  const o = b.order
  return (
    <div className="journey">
      <div>
        <h3>Coming in</h3>
        <dl>
          <dt>Came from</dt><dd>{b.origin || 'Not recorded'}</dd>
          <dt>Arrived on</dt><dd>{when(b.receivedOn)}</dd>
          <dt>Brought by</dt><dd>{b.inboundTruck || 'Not recorded'}</dd>
          <dt>Booked by</dt><dd>{b.bookedBy || 'Not recorded'}</dd>
        </dl>
      </div>
      <div>
        <h3>In the warehouse</h3>
        <dl>
          <dt>Company</dt><dd>{b.client || '-'}</dd>
          <dt>Inside</dt><dd>{b.product || '-'}{b.weightKg != null ? ', ' + b.weightKg + ' kg' : ''}</dd>
          <dt>Stored at</dt><dd>{b.where}</dd>
          <dt>Stays until</dt><dd>{when(b.staysUntil)}</dd>
        </dl>
      </div>
      <div>
        <h3>Going out</h3>
        {o ? (
          <dl>
            <dt>Order</dt><dd>{o.orderRef}</dd>
            <dt>For</dt><dd>{o.customer}, {o.city}</dd>
            <dt>Leaves on</dt><dd>{o.truck}, {when(o.dispatchDate)}</dd>
            <dt>Reaches customer</dt><dd><b>{when(o.deliveryDate)}</b> ({o.transitDays} {o.transitDays === 1 ? 'day' : 'days'} on the road)</dd>
          </dl>
        ) : <p className="hint" style={{ margin: 0 }}>Not in an order yet. It is free stock.</p>}
      </div>
    </div>
  )
}

function Status({ b }) {
  if (!b.orderRef) return <span className="state free">Free stock</span>
  if (b.state === 'DONE') return <span className="state truck">On the truck, {b.orderRef}</span>
  if (b.state === 'RUNNING' || b.state === 'QUEUED') return <span className="state moving">{b.state === 'RUNNING' ? 'Being moved' : 'Waiting for a worker'}, {b.orderRef}</span>
  return <span className="state order">Reserved for {b.orderRef}</span>
}

export default function Stock() {
  const [wid, setWid] = useState(savedWarehouse())
  const [board, setBoard] = useState(null)
  const [layout, setLayout] = useState({ floors: [], shelves: [] })
  const [co, setCo] = useState('')
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(NEW)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [open, setOpen] = useState(null)
  const [limit, setLimit] = useState(PAGE)

  async function load() {
    try {
      let use = wid
      if (!use) { const list = await api.list('warehouses'); if (list[0]) { use = list[0].id; rememberWarehouse(use); setWid(use) } }
      if (!use) return
      const [b, l] = await Promise.all([api.list('orders/board', `?warehouseId=${use}`), loadLayout(use)])
      setBoard(b); setLayout(l); setError('')
    } catch (e) {
      setError(String(e.message).includes('404') ? 'The running backend is out of date. Close the backend window and run start-waretwin.bat again.' : 'Cannot load stock. ' + e.message)
    }
  }
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t) }, [])

  const all = useMemo(() => {
    if (!board) return []
    const out = []
    for (const o of board.orders) for (const b of o.boxes) out.push({ ...b, orderRef: o.orderRef, customer: o.customer, order: o })
    for (const b of board.unassigned) out.push({ ...b, orderRef: null })
    return out.sort((a, b) => (a.client || '').localeCompare(b.client || '') || a.id - b.id)
  }, [board])

  const companies = useMemo(() => {
    const m = new Map()
    for (const b of all) {
      const k = b.client || 'No company'
      const e = m.get(k) || { name: k, total: 0, free: 0 }
      e.total++
      if (!b.orderRef) e.free++
      m.set(k, e)
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name))
  }, [all])

  const shown = all.filter((b) => (!co || (b.client || 'No company') === co)
    && (!q.trim() || [b.label, b.product, b.client, b.where, b.orderRef, b.customer, b.origin, b.inboundTruck, b.bookedBy].join(' ').toLowerCase().includes(q.trim().toLowerCase())))
  const today = isoDay(0), soon = isoDay(3)

  async function receive(e) {
    e.preventDefault(); setError(''); setNotice('')
    try {
      const r = await api.save('boxes/receive', {
        warehouseId: wid, client: form.client, product: form.product, count: Number(form.count),
        weightKg: form.weightKg === '' ? null : Number(form.weightKg), stayDays: Number(form.stayDays), shelfId: form.shelfId ? Number(form.shelfId) : null,
        origin: form.origin, inboundTruck: form.inboundTruck, bookedBy: form.bookedBy,
      })
      setNotice(`${r.created} boxes of ${form.product} from ${form.client} stored. They stay about ${form.stayDays} days.`)
      setCo(form.client); setForm(NEW); setAdding(false)
      await load()
    } catch (err) { setError(err.message) }
  }

  const floorNo = (s) => layout.floors.find((f) => f.id === s.floorId)?.number
  const freeCount = all.filter((b) => !b.orderRef).length

  return (
    <div>
      <div className="pagehead">
        <div>
          <h1>Stock</h1>
          <p className="sub">Every box in the warehouse: which company it belongs to, where it is, and how long it is expected to stay.</p>
        </div>
        <button className="btn" onClick={() => setAdding(!adding)}>{adding ? 'Close form' : 'Receive boxes'}</button>
      </div>
      <Guide page="stock" />
      {error && <p className="msg">{error}</p>}
      {notice && <p className="okmsg">{notice}</p>}

      {adding && (
        <form className="card" onSubmit={receive}>
          <h2>Receive boxes from a company</h2>
          <p className="hint" style={{ marginTop: 0 }}>Each box gets a free spot and a sticker code. "Stays about" is what the company tells you; it helps you plan room.</p>
          <div className="fgrid">
            <label>Company
              <input list="companies" type="text" value={form.client} placeholder="for example Soundmax Audio" onChange={(e) => setForm({ ...form, client: e.target.value })} />
              <datalist id="companies">{companies.filter((x) => x.name !== 'No company').map((x) => <option key={x.name} value={x.name} />)}</datalist>
            </label>
            <label>What is inside<input type="text" value={form.product} placeholder="for example Wireless headsets, carton of 10" onChange={(e) => setForm({ ...form, product: e.target.value })} style={{ minWidth: 260 }} /></label>
            <label>Number of boxes<input type="number" min="1" max="60" value={form.count} onChange={(e) => setForm({ ...form, count: e.target.value })} style={{ minWidth: 110, width: 110 }} /></label>
            <label>Weight of one box (kg)<input type="number" min="0" step="0.5" value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} style={{ minWidth: 150, width: 150 }} /></label>
            <label>Stays about
              <select value={form.stayDays} onChange={(e) => setForm({ ...form, stayDays: e.target.value })}>
                {[3, 7, 14, 21, 30, 60, 90].map((n) => <option key={n} value={n}>{n} days (until {niceDay(isoDay(n))})</option>)}
              </select>
            </label>
            <label>Came from<input type="text" value={form.origin} placeholder="for example Soundmax factory, Hosur" onChange={(e) => setForm({ ...form, origin: e.target.value })} style={{ minWidth: 240 }} /></label>
            <label>Brought by (vehicle)<input type="text" value={form.inboundTruck} placeholder="for example TN 09 AK 4821" onChange={(e) => setForm({ ...form, inboundTruck: e.target.value })} /></label>
            <label>Booked by<input type="text" value={form.bookedBy} placeholder="name of the person" onChange={(e) => setForm({ ...form, bookedBy: e.target.value })} /></label>
            <label>Shelf
              <select value={form.shelfId} onChange={(e) => setForm({ ...form, shelfId: e.target.value })}>
                <option value="">Any free spot</option>
                {layout.shelves.map((s) => <option key={s.id} value={s.id}>Floor {floorNo(s)}, shelf {s.name}</option>)}
              </select>
            </label>
          </div>
          <div className="actions" style={{ marginTop: 14 }}>
            <button className="btn" type="submit" disabled={!form.client.trim() || !form.product.trim() || Number(form.count) < 1}>Store {form.count || 0} boxes</button>
          </div>
        </form>
      )}

      {board && (
        <>
          <div className="costats">
            <button className={'costat' + (co === '' ? ' on' : '')} onClick={() => { setCo(''); setLimit(PAGE) }}><span>All companies</span><b>{all.length}</b><span>{freeCount} free for new orders</span></button>
            {companies.map((x) => (
              <button key={x.name} className={'costat' + (co === x.name ? ' on' : '')} onClick={() => { setCo(co === x.name ? '' : x.name); setLimit(PAGE) }}>
                <Company name={x.name} /><b>{x.total}</b><span>{x.free} free, {x.total - x.free} in orders</span>
              </button>
            ))}
          </div>
          <div className="card">
            <div className="actions" style={{ marginBottom: 12 }}>
              <input className="searchbox" type="search" placeholder="Search a box, product, order or customer" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PAGE) }} />
              <span className="hint2">{Math.min(limit, shown.length)} of {shown.length} boxes shown. Click a box to see where it came from and where it goes.</span>
            </div>
            {shown.length === 0 ? <p className="empty">No boxes match.</p> : (
              <table>
                <thead><tr><th>Box</th><th>Company</th><th>What is inside</th><th>Where</th><th>Stays until</th><th>Status</th></tr></thead>
                <tbody>
                  {shown.slice(0, limit).map((b) => [
                    <tr key={b.id} className={'clickrow' + (open === b.id ? ' on' : '')} onClick={() => setOpen(open === b.id ? null : b.id)}>
                      <td><b>{b.label}</b></td>
                      <td><Company name={b.client} /></td>
                      <td>{b.product || '-'}{b.weightKg != null ? <span className="hint2"> {b.weightKg} kg</span> : null}</td>
                      <td>{b.where}</td>
                      <td className={'until' + (b.staysUntil && b.staysUntil <= soon && b.staysUntil >= today && !b.orderRef ? ' soon' : '')}>{b.staysUntil ? niceDay(b.staysUntil) : '-'}</td>
                      <td><Status b={b} />{b.worker ? <span className="hint2"> {b.worker}</span> : null}</td>
                    </tr>,
                    open === b.id && <tr key={b.id + 'j'} className="detail"><td colSpan="6"><Journey b={b} /></td></tr>,
                  ])}
                </tbody>
              </table>
            )}
            {shown.length > limit && <div className="actions" style={{ marginTop: 12 }}><button className="btn alt" onClick={() => setLimit(limit + PAGE)}>Show {Math.min(PAGE, shown.length - limit)} more</button></div>}
          </div>
        </>
      )}
      {!board && !error && <div className="card"><p className="empty">Loading stock...</p></div>}
    </div>
  )
}
