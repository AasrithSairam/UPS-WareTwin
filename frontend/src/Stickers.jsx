import { useEffect, useMemo, useState } from 'react'
import { api } from './api'

export default function Stickers() {
  const [ip, setIp] = useState('')
  const [data, setData] = useState(null)
  const [copied, setCopied] = useState('')
  const [error, setError] = useState('')
  const [pick, setPick] = useState('')
  const [find, setFind] = useState('')

  useEffect(() => {
    Promise.all([api.list('server-info'), api.list('tap/stickers'), api.list('floors'), api.list('shelves')])
      .then(([s, d, floors, shelves]) => {
        const num = new Map(floors.map((f) => [f.id, f.number]))
        const seen = new Set()
        const racks = (d.racks?.length ? d.racks : shelves.map((x) => ({ rack: x.name, floor: num.get(x.floorId), bays: x.bays })))
          .filter((r) => r.floor != null && !seen.has(r.rack + '|' + r.floor) && seen.add(r.rack + '|' + r.floor))
          .sort((x, y) => x.rack.localeCompare(y.rack) || x.floor - y.floor)
        setIp(s.ip); setData({ ...d, racks })
        if (racks.length) setPick(racks[0].rack + '|' + racks[0].floor)
      })
      .catch((e) => setError(e.message))
  }, [])

  const onLaptop = ['localhost', '127.0.0.1'].includes(window.location.hostname)
  const url = (code) => (onLaptop ? `http://${ip}:${window.location.port || 5180}` : window.location.origin) + `/tap/${code}`
  async function copy(code) {
    try { await navigator.clipboard.writeText(url(code)); setCopied(code); setTimeout(() => setCopied(''), 1500) } catch {  }
  }

  const racks = data?.racks || []
  const cur = racks.find((r) => r.rack + '|' + r.floor === pick)
  const codes = useMemo(() => (cur ? Array.from({ length: cur.bays }, (_, i) => `${cur.rack}${cur.floor}-${i + 1}`) : []), [cur])
  const typed = find.trim().toUpperCase()
  const typedOk = /^[A-Z]+\d+-\d+$/.test(typed)

  const Row = ({ name, code }) => (
    <tr>
      <td>{name}</td>
      <td><code>{url(code)}</code></td>
      <td><button className="btn sm" onClick={() => copy(code)}>{copied === code ? 'Copied' : 'Copy'}</button></td>
    </tr>
  )

  return (
    <div>
      <h1>NFC stickers</h1>
      <p className="sub">One sticker for each place on the racks. Its name is the shelf, the floor and the bay: C3-12 is shelf C, floor 3, bay 12. Touching it starts that box's job. Touching a truck sticker finishes the job.</p>
      {error && <p className="msg">{error}</p>}
      <ol className="howto">
        <li>Install an app that writes NFC tags, such as NFC Tools, on your phone.</li>
        <li>Choose Write, then Add a record, then URL. Paste an address from below and hold the sticker to the back of the phone.</li>
        <li>Stick the rack stickers on their bays and the truck stickers at the truck bay.</li>
        <li>{onLaptop ? <>The phone must be on the same Wi-Fi as this laptop. The address uses {ip || 'the laptop address'}.</> : <>These links use this website address, so the stickers work on any phone with internet.</>}</li>
      </ol>
      {data && (
        <div className="stk2">
          <div className="card">
            <h2>Truck stickers</h2>
            <table className="stktbl"><tbody>{data.trucks.map((t) => <Row key={t.code} name={t.name} code={t.code} />)}</tbody></table>
          </div>
          <div className="card">
            <h2>Rack stickers</h2>
            <div className="pick" style={{ marginBottom: 10 }}>
              <label>Rack and floor{' '}
                <select value={pick} onChange={(e) => setPick(e.target.value)}>
                  {racks.map((r) => <option key={r.rack + r.floor} value={r.rack + '|' + r.floor}>Shelf {r.rack}, floor {r.floor}</option>)}
                </select>
              </label>
              <label>Or type a place{' '}
                <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="for example C3-12" style={{ width: 150 }} />
              </label>
            </div>
            {typed && (typedOk
              ? <table className="stktbl"><tbody><Row name={<b>{typed}</b>} code={typed} /></tbody></table>
              : <p className="hint2">Write it as shelf, floor, dash, bay. For example C3-12.</p>)}
            <table className="stktbl"><tbody>{codes.map((c) => <Row key={c} name={c} code={c} />)}</tbody></table>
          </div>
        </div>
      )}
    </div>
  )
}
