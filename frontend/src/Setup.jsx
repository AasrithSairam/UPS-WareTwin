import { useEffect, useState } from 'react'
import { api } from './api'
import EntityTab from './EntityTab'
import { loadLayout, rememberWarehouse, savedWarehouse } from './layout'
import Guide from './Guide'
import ResetDemo from './ResetDemo'
import ManualTap from './ManualTap'

const TABS = ['Floors', 'Shelves', 'Boxes', 'Trucks', 'Workers']
const pad = (n) => String(n).padStart(4, '0')

export default function Setup() {
  const [warehouses, setWarehouses] = useState([])
  const [wid, setWid] = useState(savedWarehouse())
  const [ip, setIp] = useState('localhost')
  const [tab, setTab] = useState('Floors')
  const [data, setData] = useState({ floors: [], shelves: [], boxes: [], trucks: [], workers: [] })
  const [adding, setAdding] = useState(false)
  const [newWh, setNewWh] = useState({ name: '', address: '', openTime: '06:00' })
  const [error, setError] = useState('')

  async function loadWarehouses(selectId) {
    const list = await api.list('warehouses')
    setWarehouses(list)
    if (selectId) setWid(selectId)
    else if (!wid && list.length) setWid(list[0].id)
    else if (wid && !list.find((w) => w.id === wid)) setWid(list[0]?.id ?? null)
  }

  async function loadData() {
    setData(await loadLayout(wid))
  }

  useEffect(() => {
    loadWarehouses().catch(() => setError('Cannot reach the server. Is the backend running?'))
    api.list('server-info').then((i) => setIp(i.ip)).catch(() => {})
  }, [])
  useEffect(() => {
    rememberWarehouse(wid)
    loadData().catch((e) => setError('Could not load the warehouse details. ' + e.message))
  }, [wid])

  async function addWarehouse(e) {
    e.preventDefault()
    if (!newWh.name.trim()) return setError('Please give the warehouse a name.')
    setError('')
    try {
      const saved = await api.save('warehouses', newWh)
      setNewWh({ name: '', address: '', openTime: '06:00' })
      setAdding(false)
      await loadWarehouses(saved.id)
    } catch (err) {
      setError('Could not save the warehouse. ' + err.message)
    }
  }

  async function removeWarehouse() {
    if (!window.confirm('Delete this warehouse? Its floors, shelves, boxes, trucks and workers will be removed from the list too.')) return
    for (const k of ['boxes', 'shelves', 'floors', 'trucks', 'workers']) {
      for (const row of data[k]) await api.remove(k, row.id)
    }
    await api.remove('warehouses', wid)
    setWid(null)
    await loadWarehouses()
  }

  const floorName = (id) => 'Floor ' + (data.floors.find((f) => f.id === id)?.number ?? '?')
  const shelfName = (id) => {
    const s = data.shelves.find((x) => x.id === id)
    return s ? `${floorName(s.floorId)}, shelf ${s.name}` : '?'
  }
  const shelfOptions = data.shelves.map((s) => ({ value: s.id, label: shelfName(s.id) }))
  const floorOptions = data.floors.map((f) => ({ value: f.id, label: 'Floor ' + f.number }))
  const reload = () => loadData()
  const onLaptop = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  const stickerLink = (code) => (onLaptop ? `http://${ip}:${window.location.port || 5180}` : window.location.origin) + `/tap/${code}`

  return (
    <div>
      <h1>Setup</h1>
      <Guide page="setup" />

      <ResetDemo />
      <ManualTap />

      <div className="card">
        <h2>Warehouses</h2>
        <div className="pick">
          {warehouses.map((w) => (
            <button key={w.id} className={'chip' + (w.id === wid ? ' on' : '')} onClick={() => setWid(w.id)}>{w.name}</button>
          ))}
          <button className="chip" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : '+ Add warehouse'}</button>
        </div>
        {warehouses.length === 0 && !adding && <p className="hint">No warehouse yet. Start by adding one.</p>}
        {adding && (
          <form className="form" style={{ marginTop: 14 }} onSubmit={addWarehouse}>
            <label>Name<input type="text" value={newWh.name} onChange={(e) => setNewWh({ ...newWh, name: e.target.value })} /></label>
            <label>Address<input type="text" value={newWh.address} onChange={(e) => setNewWh({ ...newWh, address: e.target.value })} /></label>
            <label>Opens at<input type="text" value={newWh.openTime} onChange={(e) => setNewWh({ ...newWh, openTime: e.target.value })} /></label>
            <button className="btn" type="submit">Save warehouse</button>
          </form>
        )}
        {error && <p className="msg">{error}</p>}
      </div>

      {wid && (
        <div className="card">
          <div className="tabs">
            {TABS.map((t) => (
              <button key={t} className={t === tab ? 'on' : ''} onClick={() => setTab(t)}>
                {t} ({data[t.toLowerCase()].length})
              </button>
            ))}
          </div>

          {tab === 'Floors' && (
            <EntityTab name="floors" rows={data.floors} extra={{ warehouseId: wid }} onChange={reload}
              columns={[{ label: 'Floor', show: (r) => 'Floor ' + r.number }]}
              fields={[{ key: 'number', label: 'Floor number', type: 'number', required: true }]} />
          )}

          {tab === 'Shelves' && (
            data.floors.length === 0 ? <div className="empty">Add a floor first.</div> :
            <EntityTab name="shelves" rows={data.shelves} onChange={reload}
              columns={[
                { label: 'Floor', show: (r) => floorName(r.floorId) },
                { label: 'Shelf', key: 'name' },
                { label: 'Bays (slots)', key: 'bays' },
              ]}
              fields={[
                { key: 'floorId', label: 'Floor', type: 'select', options: floorOptions, required: true },
                { key: 'name', label: 'Shelf name (A, B, C)', type: 'text', required: true },
                { key: 'bays', label: 'Number of bays', type: 'number', start: 10, required: true },
              ]} />
          )}

          {tab === 'Boxes' && (
            data.shelves.length === 0 ? <div className="empty">Add a shelf first.</div> :
            <EntityTab name="boxes" rows={data.boxes} onChange={reload} makeCode={(id) => 'BOX-' + pad(id)}
              columns={[
                { label: 'Label', key: 'label' },
                { label: 'Where', show: (r) => `${shelfName(r.shelfId)}, bay ${r.bay}` },
                { label: 'Product', show: (r) => r.product || '-' },
                { label: 'Order', show: (r) => r.orderRef || '-' },
                { label: 'Category', show: (r) => r.category || '-' },
                { label: 'Weight', show: (r) => (r.heavy ? 'Heavy' : 'Normal') + (r.weightKg ? `, ${r.weightKg} kg` : '') },
                { label: 'NFC code', key: 'nfcCode', code: true },
                { label: 'Link to write on the sticker', show: (r) => stickerLink(r.nfcCode), code: true },
              ]}
              fields={[
                { key: 'shelfId', label: 'Shelf', type: 'select', options: shelfOptions, required: true },
                { key: 'bay', label: 'Bay number', type: 'number', required: true },
                { key: 'label', label: 'Box label', type: 'text', required: true },
                { key: 'product', label: 'Product in the box', type: 'text' },
                { key: 'orderRef', label: 'Order reference', type: 'text' },
                { key: 'category', label: 'Category (optional)', type: 'text' },
                { key: 'weightKg', label: 'Weight in kg (optional)', type: 'number' },
                { key: 'heavy', label: 'Heavy box', type: 'check' },
              ]} />
          )}

          {tab === 'Trucks' && (
            <EntityTab name="trucks" rows={data.trucks} extra={{ warehouseId: wid }} onChange={reload} makeCode={(id) => 'TRK-' + pad(id)}
              columns={[
                { label: 'Truck', key: 'name' },
                { label: 'Dock', key: 'dock' },
                { label: 'Capacity (boxes)', key: 'capacity' },
                { label: 'NFC code', key: 'nfcCode', code: true },
                { label: 'Link to write on the sticker', show: (r) => stickerLink(r.nfcCode), code: true },
              ]}
              fields={[
                { key: 'name', label: 'Truck name', type: 'text', required: true },
                { key: 'dock', label: 'Dock', type: 'text' },
                { key: 'capacity', label: 'Capacity (boxes)', type: 'number', start: 30, required: true },
              ]} />
          )}

          {tab === 'Workers' && (
            <EntityTab name="workers" rows={data.workers} extra={{ warehouseId: wid }} onChange={reload}
              columns={[
                { label: 'Name', key: 'name' },
                { label: 'Age', key: 'age' },
                { label: 'Phone', key: 'phone' },
              ]}
              afterSave={(saved, form) => api.save('users', { username: form.loginName, password: form.loginPassword, workerId: saved.id })}
              fields={[
                { key: 'name', label: 'Worker name', type: 'text', required: true },
                { key: 'age', label: 'Age', type: 'number', required: true },
                { key: 'phone', label: 'Phone', type: 'text' },
                { key: 'loginName', label: 'Login name', type: 'text', required: true, side: true },
                { key: 'loginPassword', label: 'Password (4+ characters)', type: 'password', required: true, side: true },
              ]} />
          )}

          <p className="hint">
            Age is only shown. It is never used to decide who gets a job.
            {tab === 'Boxes' || tab === 'Trucks' ? ' Each NFC code is what you write onto a sticker.' : ''}
          </p>
          <button className="link" onClick={removeWarehouse}>Delete this warehouse</button>
        </div>
      )}
    </div>
  )
}
