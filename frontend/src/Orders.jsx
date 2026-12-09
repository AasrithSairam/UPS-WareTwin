import { useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { loadLayout, mmss, rememberWarehouse, savedWarehouse } from './layout'
import Guide from './Guide'
import { Company, Track, isoDay, niceDay } from './ui'

const STATUS = { NOT_RELEASED: 'Waiting to be released', IN_PROGRESS: 'Being picked', DONE: 'On the truck' }
const STATUS_CLASS = { NOT_RELEASED: '', IN_PROGRESS: 'st-working', DONE: 'st-free' }
const BOX = { STORED: 'In storage', QUEUED: 'Waiting for a worker', RUNNING: 'Being moved', DONE: 'On the truck' }
const PRIORITY = { URGENT: 'Urgent', NORMAL: 'Normal', LOW: 'Low' }
const TABS = [['today', 'Today'], ['tomorrow', 'Tomorrow'], ['later', 'Later'], ['past', 'Finished']]
const EMPTY = { customer: '', city: '', client: '', truckId: '', plus: 0, transit: 2, priority: 'NORMAL', boxIds: [] }

function LivePanel({ o }) {
  const [jobs, setJobs] = useState([])
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    let alive = true
    const ids = new Set((o.boxes || []).map((b) => b.id))
    const load = () => api.list('jobs').then((all) => { if (alive) setJobs(all.filter((j) => ids.has(j.boxId))) }).catch(() => {})
    load()
    const a = setInterval(load, 3000), t = setInterval(() => setNow(Date.now()), 1000)
    return () => { alive = false; clearInterval(a); clearInterval(t) }
  }, [o.id, o.boxes])
  const label = (id) => (o.boxes || []).find((b) => b.id === id)?.label || '#' + id
  const nameOf = (id) => (o.boxes || []).find((b) => b.id === id)?.worker
  if (jobs.length === 0) return <div className="obox"><p className="hint2">No jobs yet. Release the order to workers first.</p></div>
  return (
    <div className="obox">
      <table>
        <thead><tr><th>Box</th><th>Worker</th><th>Status</th><th>Time</th></tr></thead>
        <tbody>
          {jobs.map((j) => {
            const exp = j.expectedSeconds || 0
            const el = j.status === 'RUNNING' && j.startedAt ? Math.max(0, Math.round((now - new Date(j.startedAt).getTime()) / 1000)) : null
            return (
              <tr key={j.id}>
                <td><b>{label(j.boxId)}</b></td>
                <td>{nameOf(j.boxId) || <span className="hint2">Anyone</span>}</td>
                <td>{j.status === 'RUNNING' ? 'Moving it now' : j.status === 'DONE' ? 'Done' : 'Waiting to start'}</td>
                <td>
                  {j.status === 'RUNNING' && (
                    <div className="livebar">
                      <div className={'drain ' + (exp && el > exp * 1.15 ? 'red' : 'green')}><i style={{ width: Math.min(100, exp ? (el / exp) * 100 : 50) + '%' }} /></div>
                      <span>{mmss(el)} of about {mmss(exp)}</span>
                    </div>
                  )}
                  {j.status === 'DONE' && <span>{mmss(j.actualSeconds || 0)} <span className="hint2">(normal {mmss(exp)})</span></span>}
                  {j.status === 'WAITING' && <span className="hint2">Normally {mmss(exp)}</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function TapLinks({ o, tags }) {
  const [copied, setCopied] = useState('')
  const places = (o.boxes || []).filter((b) => b.state !== 'DONE').map((b) => {
    const m = /Floor (\d+), shelf (\S+), bay (\d+)/.exec(b.where || '')
    return m ? { code: `${m[2]}${m[1]}-${m[3]}`.toUpperCase(), label: b.label, where: b.where } : null
  }).filter(Boolean)
  const truckCode = tags?.trucks.get(o.truck)
  const onLaptop = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  const url = (code) => (onLaptop ? `http://${tags.ip}:${window.location.port || 5180}` : window.location.origin) + `/tap/${code}`
  async function copy(code) {
    try { await navigator.clipboard.writeText(url(code)); setCopied(code); setTimeout(() => setCopied(''), 1500) } catch {  }
  }
  if (!tags) return <p className="hint2">Loading the links...</p>
  const Row = ({ label, code }) => (
    <tr>
      <td>{label}</td>
      <td>{code ? <code>{url(code)}</code> : <span className="hint2">No sticker code yet</span>}</td>
      <td>{code && <button className="btn sm" onClick={() => copy(code)}>{copied === code ? 'Copied' : 'Copy'}</button>}</td>
    </tr>
  )
  return (
    <div className="obox">
      <p className="hint2" style={{ marginTop: 0 }}>One sticker for each place on the racks, named shelf + floor + bay (C3-12 is shelf C, floor 3, bay 12). Touch it to start the job, then touch the truck sticker to finish.</p>
      <table className="stktbl">
        <tbody>
          {places.map((p) => <Row key={p.code} label={<><b>{p.code}</b> <span className="hint2">{p.where}, box {p.label}</span></>} code={p.code} />)}
          <Row label={<><b>Finish</b> <span className="hint2">{o.truck}</span></>} code={truckCode} />
        </tbody>
      </table>
    </div>
  )
}

function OrderCard({ o, open, onToggle, onRelease, onCancel, busy, workers, give, onGive, tags }) {
  const [links, setLinks] = useState(false)
  const [live, setLive] = useState(false)
  const overdue = o.day === 'OVERDUE'
  return (
    <div className="ocard">
      <div className="ohead">
        <div>
          <div className="oref">{o.orderRef} <Company name={o.client} /></div>
          <div className="oto">Ordered by <b>{o.customer}</b>{o.city ? `, ${o.city}` : ''}</div>
          <div className="ometa">{o.total} {o.total === 1 ? 'box' : 'boxes'} · {o.truck} · leaves {niceDay(o.dispatchDate)}</div>
        </div>
        <div className="otags">
          {overdue && <span className="tag st-bad">Overdue</span>}
          {o.priority === 'URGENT' && <span className="tag st-bad">Urgent</span>}
          {o.priority === 'LOW' && <span className="tag">Low priority</span>}
          <span className={'tag ' + STATUS_CLASS[o.status]}>{STATUS[o.status]}</span>
          {o.status === 'NOT_RELEASED' && o.day !== 'LATER' && (
            <>
              <select className="givesel" value={give} onChange={(e) => onGive(e.target.value)} aria-label="Give this order to" disabled={busy}>
                <option value="smart">Smart pick</option>
                <option value="tap">First to tap</option>
                {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
              <button className="btn go sm" disabled={busy} onClick={onRelease}>Release to workers</button>
            </>
          )}
        </div>
      </div>
      <Track o={o} />
      {(() => {
        const by = new Map()
        let open = 0
        for (const b of o.boxes || []) {
          if (!b.worker) { if (b.state === 'QUEUED') open++; continue }
          const w = by.get(b.worker) || { total: 0, done: 0, now: null, waiting: 0 }
          w.total++
          if (b.state === 'DONE') w.done++
          else if (b.state === 'RUNNING') w.now = b.label
          else w.waiting++
          by.set(b.worker, w)
        }
        if (by.size === 0 && open === 0) return null
        return (
          <div className="whoon">
            {[...by.entries()].map(([name, w]) => (
              <span key={name} className={'whochip' + (w.done === w.total ? ' fin' : w.now ? ' run' : '')}>
                <b>{name}</b>
                {w.done === w.total ? `finished ${w.total}` : `${w.done} of ${w.total} done`}
                {w.now ? `, moving ${w.now}` : w.waiting ? `, ${w.waiting} waiting` : ''}
              </span>
            ))}
            {open > 0 && <span className="whochip"><b>Anyone</b>{open} {open === 1 ? 'box' : 'boxes'} waiting for a tap</span>}
          </div>
        )
      })()}
      <div className="actions">
        <button className="btn alt sm" onClick={onToggle}>{open ? 'Hide boxes' : `Show the ${o.total} boxes`}</button>
        {o.status !== 'NOT_RELEASED' && <button className="btn alt sm" onClick={() => setLive(!live)}>{live ? 'Hide live view' : 'Watch live'}</button>}
        {o.status !== 'DONE' && <button className="btn alt sm" onClick={() => setLinks(!links)}>{links ? 'Hide tap links' : 'Tap links'}</button>}
        {o.status !== 'DONE' && <button className="btn danger sm" disabled={busy} onClick={onCancel}>Cancel order</button>}
        {o.status === 'NOT_RELEASED' && o.day === 'LATER' && <span className="hint2">These boxes wait on their shelves until the day.</span>}
      </div>
      {live && <LivePanel o={o} />}
      {links && <TapLinks o={o} tags={tags} />}
      {open && (
        <div className="obox">
          <table>
            <thead><tr><th>Box</th><th>Product</th><th>Where it is</th><th>Weight</th><th>Now</th></tr></thead>
            <tbody>
              {o.boxes.map((b) => (
                <tr key={b.id}>
                  <td><b>{b.label}</b></td><td>{b.product || '-'}</td><td>{b.where}</td>
                  <td>{b.weightKg != null ? b.weightKg + ' kg' : '-'}</td>
                  <td>{BOX[b.state]}{b.worker ? <span className="hint2"> ({b.worker})</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default function Orders() {
  const [wid, setWid] = useState(savedWarehouse())
  const [board, setBoard] = useState(null)
  const [layout, setLayout] = useState({ trucks: [], workers: [] })
  const [tab, setTab] = useState('today')
  const [openId, setOpenId] = useState(null)
  const [adding, setAdding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [giveTo, setGiveTo] = useState('smart')
  const [tags, setTags] = useState(null)
  useEffect(() => {
    Promise.all([api.list('server-info'), api.list('tap/stickers')])
      .then(([si, d]) => setTags({ ip: si.ip, shelves: new Map(d.shelves.map((x) => [x.name, x.code])), trucks: new Map(d.trucks.map((x) => [x.name, x.code])) }))
      .catch(() => {})
  }, [])
  const [giveMap, setGiveMap] = useState({})
  const [form, setForm] = useState(EMPTY)

  async function load(id = wid) {
    try {
      let use = id
      if (!use) { const list = await api.list('warehouses'); if (list[0]) { use = list[0].id; rememberWarehouse(use); setWid(use) } }
      if (!use) return
      const [b, l] = await Promise.all([api.list('orders/board', `?warehouseId=${use}`), loadLayout(use)])
      setBoard(b); setLayout(l); setError('')
    } catch (e) {
      setError(String(e.message).includes('404')
        ? 'The running backend does not have orders yet. Close the backend window and run start-waretwin.bat again.'
        : 'Cannot load orders. ' + e.message)
    }
  }
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t) }, [])

  const rows = (board?.orders || []).filter((o) => (tab === 'today' ? o.day === 'TODAY' || o.day === 'OVERDUE' : o.day === tab.toUpperCase()))
  const waitingRelease = rows.filter((o) => o.status === 'NOT_RELEASED' && (tab === 'today'))
  const c = board?.counts

  const companies = useMemo(() => {
    const m = new Map()
    for (const b of board?.unassigned || []) {
      const k = b.client || 'No company'
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(b)
    }
    return [...m.entries()].map(([name, boxes]) => ({ name, boxes })).sort((a, b) => a.name.localeCompare(b.name))
  }, [board])
  const chosenCo = companies.find((x) => x.name === form.client)
  const truck = layout.trucks.find((t) => String(t.id) === String(form.truckId))
  const leaves = niceDay(isoDay(Number(form.plus)))
  const arrives = niceDay(isoDay(Number(form.plus) + Number(form.transit)))

  async function giveJobs(ids, to = giveTo) {
    const got = {}
    if (to === 'tap') return got
    const nameOf = (wid) => layout.workers.find((w) => w.id === wid)?.name || 'Worker ' + wid
    for (const id of ids) {
      try {
        const wid = to === 'smart' ? (await api.list('crew/suggest', `?jobId=${id}`)).chosenWorkerId : Number(to)
        if (wid) { await api.save('crew/assign', { jobId: id, workerId: wid }); got[nameOf(wid)] = (got[nameOf(wid)] || 0) + 1 }
      } catch {  }
    }
    return got
  }
  const whoText = (got) => { const e = Object.entries(got); return e.length ? 'Given to ' + e.map(([n, c]) => `${n} (${c})`).join(', ') + '.' : '' }
  const giveText = (to = giveTo) => (to === 'smart' ? 'Smart pick chose the workers.' : to === 'tap' ? 'Whoever taps the box first gets it.' : `Given to ${layout.workers.find((w) => String(w.id) === String(to))?.name}.`)

  async function release(o) {
    setBusy(true); setNotice(''); setError('')
    try {
      const r = await api.save(`orders/${o.id}/release`)
      const to = giveMap[o.id] ?? giveTo
      const got = await giveJobs(r.jobIds || [], to)
      setNotice(`${o.orderRef} released: ${r.created} ${r.created === 1 ? 'job' : 'jobs'}. ${whoText(got) || giveText(to)}`)
      await load()
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function releaseAll() {
    setBusy(true); setNotice(''); setError('')
    try {
      let n = 0
      const all = {}
      for (const o of waitingRelease) {
        const r = await api.save(`orders/${o.id}/release`)
        const got = await giveJobs(r.jobIds || [], giveMap[o.id] ?? giveTo)
        for (const [k, v] of Object.entries(got)) all[k] = (all[k] || 0) + v
        n += r.created
      }
      setNotice(`${waitingRelease.length} orders released: ${n} jobs. ${whoText(all) || giveText()}`)
      await load()
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function cancel(o) {
    if (!window.confirm(`Cancel ${o.orderRef}? Its boxes go back to free stock.`)) return
    setBusy(true)
    try { await api.remove('orders', o.id); setNotice(`${o.orderRef} cancelled. Its boxes are free stock again.`); await load() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function create(e) {
    e.preventDefault(); setError(''); setNotice('')
    try {
      const o = await api.save('orders', {
        warehouseId: wid, customer: form.customer, city: form.city, truckId: Number(form.truckId),
        dispatchDate: isoDay(Number(form.plus)), transitDays: Number(form.transit), priority: form.priority, boxIds: form.boxIds,
      })
      setNotice(`${o.orderRef} placed for ${o.customer}. It reaches them about ${niceDay(o.deliveryDate)}.`)
      setForm(EMPTY); setAdding(false)
      setTab(Number(form.plus) === 0 ? 'today' : Number(form.plus) === 1 ? 'tomorrow' : 'later')
      await load()
    } catch (err) { setError(err.message) }
  }
  const toggleBox = (id) => setForm((f) => ({ ...f, boxIds: f.boxIds.includes(id) ? f.boxIds.filter((x) => x !== id) : [...f.boxIds, id] }))
  const ready = form.customer.trim() && form.city.trim() && form.truckId && form.boxIds.length > 0

  return (
    <div>
      <div className="pagehead">
        <div>
          <h1>Orders</h1>
          <p className="sub">An order is a customer asking a company for goods. Here you see where its boxes are, when they reach the truck, and when they reach the customer.</p>
        </div>
        <button className="btn" onClick={() => setAdding(!adding)}>{adding ? 'Close form' : 'New order'}</button>
      </div>
      <Guide page="orders" />
      {error && <p className="msg">{error}</p>}
      {notice && <p className="okmsg">{notice}</p>}

      {adding && (
        <form className="card" onSubmit={create}>
          <div className="fstep">
            <em>1</em>
            <div>
              <h3>Which company's goods?<span className="hint2">only companies with free stock are shown</span></h3>
              {companies.length === 0
                ? <p className="hint2">No free stock. Receive boxes on the Stock screen first.</p>
                : (
                  <div className="cochips">
                    {companies.map((x) => (
                      <button type="button" key={x.name} className={'cochip' + (form.client === x.name ? ' on' : '')} onClick={() => setForm({ ...form, client: x.name, boxIds: [] })}>
                        <Company name={x.name} /><small>{x.boxes.length} free {x.boxes.length === 1 ? 'box' : 'boxes'}</small>
                      </button>
                    ))}
                  </div>
                )}
            </div>
          </div>

          <div className="fstep">
            <em>2</em>
            <div>
              <h3>Which boxes does the customer want?
                {chosenCo && <span className="hint2"><button type="button" className="btn alt sm" onClick={() => setForm({ ...form, boxIds: chosenCo.boxes.map((b) => b.id) })}>Select all</button>{' '}<button type="button" className="btn alt sm" onClick={() => setForm({ ...form, boxIds: [] })}>Clear</button></span>}
              </h3>
              {!chosenCo ? <p className="hint2">Choose a company first.</p> : (
                <div className="boxpick">
                  {chosenCo.boxes.map((b) => (
                    <label key={b.id} className={'boxchip' + (form.boxIds.includes(b.id) ? ' on' : '')}>
                      <input type="checkbox" checked={form.boxIds.includes(b.id)} onChange={() => toggleBox(b.id)} />
                      <b>{b.label}: {b.product || 'Box'}</b><span>{b.where}{b.staysUntil ? `, stays until ${niceDay(b.staysUntil)}` : ''}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="fstep">
            <em>3</em>
            <div>
              <h3>Who ordered it, and where is it going?</h3>
              <div className="fgrid">
                <label>Customer name<input type="text" value={form.customer} placeholder="for example Priya Raman" onChange={(e) => setForm({ ...form, customer: e.target.value })} /></label>
                <label>City<input type="text" value={form.city} placeholder="for example Chennai" onChange={(e) => setForm({ ...form, city: e.target.value })} /></label>
              </div>
            </div>
          </div>

          <div className="fstep">
            <em>4</em>
            <div>
              <h3>When does it leave?</h3>
              <div className="fgrid">
                <label>Truck
                  <select value={form.truckId} onChange={(e) => setForm({ ...form, truckId: e.target.value })}>
                    <option value="">Choose a truck</option>
                    {layout.trucks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </label>
                <label>Truck leaves on
                  <select value={form.plus} onChange={(e) => setForm({ ...form, plus: e.target.value })}>
                    <option value="0">Today</option><option value="1">Tomorrow</option>
                    {[2, 3, 4, 5].map((n) => <option key={n} value={n}>{niceDay(isoDay(n))}</option>)}
                  </select>
                </label>
                <label>Delivery takes
                  <select value={form.transit} onChange={(e) => setForm({ ...form, transit: e.target.value })}>
                    {[1, 2, 3, 4, 5, 7].map((n) => <option key={n} value={n}>{n} {n === 1 ? 'day' : 'days'}</option>)}
                  </select>
                </label>
                <label>How urgent
                  <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                    <option value="URGENT">Urgent</option><option value="NORMAL">Normal</option><option value="LOW">Low</option>
                  </select>
                </label>
              </div>
              {ready && (
                <div className="promise">
                  {form.boxIds.length} {form.boxIds.length === 1 ? 'box' : 'boxes'} from <b>{form.client}</b> leave on <b>{truck?.name}</b> on <b>{leaves}</b> and reach <b>{form.customer}</b> in {form.city} about <b>{arrives}</b>.
                </div>
              )}
              <button className="btn" type="submit" disabled={!ready}>Place order</button>
            </div>
          </div>
        </form>
      )}

      <div className="tabs">
        {TABS.map(([k, name]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setOpenId(null) }}>{name}{c && c[k] != null ? <span className="tabcount">{c[k]}</span> : null}</button>)}
      </div>

      {tab === 'today' && rows.some((o) => o.status === 'NOT_RELEASED') && (
        <div className="relbar">
          <label>Default for every order (you can change it on each order)
            <select value={giveTo} onChange={(e) => setGiveTo(e.target.value)}>
              <option value="smart">Smart pick (recommended)</option>
              <option value="tap">Whoever taps the box first</option>
              {layout.workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </label>
          {waitingRelease.length > 1 && <button className="btn go sm" disabled={busy} onClick={releaseAll}>Release all {waitingRelease.length}</button>}
        </div>
      )}
      {tab === 'later' && <p className="hint">These boxes stay on their shelves until their day. They still take up room.</p>}

      {!board ? <div className="card"><p className="empty">Loading orders...</p></div> : rows.length === 0 ? (
        <div className="card">
          <p className="empty">
            {tab === 'today' ? 'No orders leave today.' : tab === 'tomorrow' ? 'Nothing is booked for tomorrow yet.' : tab === 'later' ? 'Nothing is waiting for later days.' : 'No finished orders yet.'}
            {tab !== 'past' && <><br /><br /><button className="btn" onClick={() => setAdding(true)}>Place an order</button></>}
          </p>
        </div>
      ) : (
        <div className="olist">
          {rows.map((o) => <OrderCard key={o.id} o={o} busy={busy} open={openId === o.id} onToggle={() => setOpenId(openId === o.id ? null : o.id)} onRelease={() => release(o)} onCancel={() => cancel(o)} workers={layout.workers} tags={tags} give={giveMap[o.id] ?? giveTo} onGive={(v) => setGiveMap((m) => ({ ...m, [o.id]: v }))} />)}
        </div>
      )}
    </div>
  )
}
