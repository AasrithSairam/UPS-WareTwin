import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { savedWarehouse } from './layout'
import Guide from './Guide'
import { Count } from './glass'

const CONF_TEXT = { HIGH: 'High confidence', MEDIUM: 'Medium confidence', LOW: 'Low confidence' }
const CONF_CLASS = { HIGH: 'st-free', MEDIUM: 'st-on_break', LOW: 'st-bad' }

const CAT_HUE = { Electronics: '#2f6690', Textiles: '#7a4fa0', Food: '#c0661a', Appliances: '#1f7a7a', Stationery: '#8a6d1d', Machinery: '#5a6b78' }
const LEGACY = ['Online shopping keeps growing in 2026', 'Christmas gifting sales', 'Christmas and year-end clothing sales', 'Rainy season: pumps and repair goods', 'Pongal shopping run-up', 'Pongal new clothes']
const todayIso = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const dayDiff = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 86400000)
const niceDate = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
function when(s, today) {
  if (s.endDate < today) return ['Ended', 'past']
  if (s.startDate <= today) return [dayDiff(s.endDate, today) === 0 ? 'Last day' : `Happening now, ${dayDiff(s.endDate, today)} days left`, 'now']
  const n = dayDiff(s.startDate, today)
  return [n === 1 ? 'Starts tomorrow' : `Starts in ${n} days`, n <= 14 ? 'soon' : 'later']
}

function SignalCard({ s, today, onDelete, i }) {
  const [label, tone] = when(s, today)
  const hue = CAT_HUE[s.category] || '#2b5c84'
  const total = Math.max(1, dayDiff(s.endDate, s.startDate) + 1)
  const done = Math.min(total, Math.max(0, dayDiff(today, s.startDate) + 1))
  return (
    <article className={'card sigcard ' + tone} style={{ '--hue': hue, animationDelay: Math.min(i, 8) * 60 + 'ms' }}>
      <header>
        <span className="sigcat" style={{ background: hue }}>{s.category || 'All products'}</span>
        {s.origin === 'LIVE' && <span className="siglive">Live</span>}
        <span className={'sigwhen ' + tone}>{label}</span>
      </header>
      <h3>{s.title}</h3>
      {s.product && <p className="sigprod">{s.product}</p>}
      <div className="siglift">
        <b>+<Count value={s.liftLow} /> to +<Count value={s.liftHigh} />%</b>
        <span>extra orders, <em className={'conf ' + s.confidence}>{CONF_TEXT[s.confidence].toLowerCase()}</em></span>
      </div>
      <div className="sigdates">
        <div className="sigline"><i style={{ width: (tone === 'now' ? (done / total) * 100 : tone === 'past' ? 100 : 0) + '%' }} /></div>
        <span>{niceDate(s.startDate)} to {niceDate(s.endDate)}</span>
      </div>
      {s.reason && <p className="sigwhy">{s.reason}</p>}
      {s.evidence && <div className="sigdata"><span>Real data</span>{s.evidence}</div>}
      <footer>
        {s.source && (s.sourceUrl
          ? <a href={s.sourceUrl} target="_blank" rel="noreferrer">Source: {s.source}</a>
          : <span>Source: {s.source}</span>)}
        {s.note && <p>{s.note}</p>}
        <button className="btn danger sm" onClick={() => onDelete(s.id)}>Remove</button>
      </footer>
    </article>
  )
}

export default function Demand() {
  const wid = savedWarehouse()
  const [fc, setFc] = useState(null)
  const [signals, setSignals] = useState([])
  const [form, setForm] = useState({ kind: 'CALENDAR', title: '', category: '', startDate: '', endDate: '', liftLow: 10, liftHigh: 30, confidence: 'MEDIUM', note: '' })
  const [error, setError] = useState('')
  const [live, setLive] = useState(null)
  const [fetching, setFetching] = useState(false)

  async function load() {
    if (!wid) return
    try {
      const [f, s] = await Promise.all([api.list('demand/forecast', `?warehouseId=${wid}`), api.list('demand/signals', `?warehouseId=${wid}`)])
      setFc(f); setSignals(s); setError('')
    } catch (e) { setError('Cannot reach the server. ' + e.message) }
  }
  useEffect(() => { load() }, [])
  const tried = useRef(false)
  useEffect(() => {
    if (!fc || tried.current) return
    tried.current = true
    ;(async () => {
      const old = signals.filter((x) => x.origin === 'RESEARCH' || (!x.origin && LEGACY.includes(x.title)))
      for (const x of old) { try { await api.remove('demand/signals', x.id) } catch {  } }
      if (!signals.some((x) => x.origin === 'LIVE')) fetchLive()
      else if (old.length) load()
    })()
  }, [fc, signals])

  async function add(e) {
    e.preventDefault()
    setError('')
    try {
      await api.save('demand/signals', { ...form, warehouseId: wid, liftLow: Number(form.liftLow), liftHigh: Number(form.liftHigh), category: form.category || null })
      setForm({ ...form, title: '', note: '' })
      load()
    } catch (err) { setError(err.message) }
  }
  async function fetchLive() {
    setError(''); setFetching(true); setLive(null)
    try {
      const r = await api.save(`demand/refresh?warehouseId=${wid}`, null)
      setLive(r)
      await load()
    } catch (err) { setError('Could not read the internet. ' + err.message) }
    setFetching(false)
  }
  async function remove(id) {
    await api.remove('demand/signals', id)
    load()
  }

  function sendToSurge(c) {
    const day = new Date(c.peakDate + 'T09:00:00')
    const end = new Date(day); end.setDate(end.getDate() + 1); end.setHours(17, 0, 0, 0)
    const local = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
    localStorage.setItem('surgePrefill', JSON.stringify({ product: c.category + ' boxes', boxes: Math.max(1, c.extraHigh), arrival: local(day), shipBy: local(end) }))
    window.location.hash = '#surge'
  }

  const cats = fc?.categories ?? []
  const scale = Math.max(10, ...cats.map((c) => c.extraHigh))
  const catNames = cats.map((c) => c.category)
  const today = todayIso()
  const rank = (x) => (x.endDate < today ? 3 : x.startDate <= today ? 0 : dayDiff(x.startDate, today) <= 14 ? 1 : 2)
  const BUILT_IN = ['GTA 6 has launched, so PS5 buying is up', 'Winter wedding season', 'Wedding gifts and new homes', 'Christmas and New Year gifting', 'Christmas and New Year clothing', 'Pongal: food and sweets', 'Pongal: new clothes', 'Republic Day online sales', 'Board exams and practicals approach', 'Northeast monsoon rain', 'Online orders keep growing']
  const seenTitle = new Set()
  const clean = signals.filter((x) => {
    if (x.origin !== 'LIVE' && (BUILT_IN.includes(x.title) || x.origin === 'RESEARCH')) return false
    const k = (x.title || '').trim().toLowerCase()
    if (seenTitle.has(k)) return false
    seenTitle.add(k)
    return true
  })
  const sorted = [...clean].sort((a, b) => rank(a) - rank(b) || a.startDate.localeCompare(b.startDate))
  const active = clean.filter((x) => rank(x) === 0)
  const soon = clean.filter((x) => rank(x) === 1)
  const top = [...active, ...soon].sort((a, b) => b.liftHigh - a.liftHigh)[0]

  return (
    <div>
      <h1>Demand watch</h1>
      <Guide page="demand" />
      {!wid && <div className="card"><p className="empty">Choose a warehouse on the Setup screen first.</p></div>}
      {error && <p className="msg">{error}</p>}

      {wid && fc && (
        <>
          <div className="sigintro">
            <div>
              <h2>What is pushing orders up</h2>
              <p>Press the button and WareTwin reads recent news headlines and India's public holiday calendar right now, then turns what it finds into the cards below. Every card shows the real headline or date and links to its source. The percentages are our assumptions, so correct them with what you know.</p>
            </div>
            <div className="sigbtns">
              <button className="btn go" disabled={fetching} onClick={fetchLive}>{fetching ? 'Reading the internet' : 'Fetch from the internet now'}</button>
            </div>
          </div>
          {fetching && <div className="card livebox"><span className="spinner" /> Searching recent news about gadget sales, weddings, Pongal, Christmas, rain, exams and more, and reading the holiday calendar. This takes a few seconds.</div>}
          {live && (
            <div className={'card livebox ' + (live.online ? 'ok' : 'bad')}>
              {live.online
                ? <><b>Done at {live.when}.</b> Reached {live.reached} of {live.searches} news searches and found {live.holidaysFound} upcoming holidays. Added {live.added} signals.{live.added === 0 && ' Not enough recent news matched, so nothing was added.'}</>
                : <><b>Nothing was read.</b> See the reason below. If it says nothing about the server, check the laptop's internet and try again.</>}
              {live.problems?.length > 0 && <ul>{live.problems.slice(0, 4).map((x) => <li key={x}>{x}</li>)}</ul>}
            </div>
          )}
          <div className="sigstats">
            <div className="stat"><span>Signals</span><b><Count value={clean.length} /></b></div>
            <div className="stat"><span>Active now</span><b><Count value={active.length} /></b></div>
            <div className="stat"><span>Starting within 14 days</span><b><Count value={soon.length} /></b></div>
            <div className="stat"><span>Biggest push</span><b style={{ fontSize: 18 }}>{top ? top.title : 'None'}</b></div>
          </div>
          {clean.length === 0 ? <div className="card"><p className="empty">No signals yet. Press the button above to read the internet.</p></div> : (
            <div className="siggrid">
              {sorted.map((s, i) => <SignalCard key={s.id} s={s} today={today} i={i} onDelete={remove} />)}
            </div>
          )}

          <div className="maplayout" style={{ gridTemplateColumns: '1.6fr 1fr', marginTop: 18 }}>
            <div className="card">
              <h2>Expected extra boxes <span className="hint2">{fc.from} to {fc.to}, {fc.workingDays} working days</span></h2>
              {fc.historyDays === 0 && <p className="hint">There are no finished jobs in the last 30 days yet, so a normal day is unknown and every estimate is zero. Collect some jobs or create sample data first.</p>}
              <table>
                <thead><tr><th>Category</th><th>Likely range</th><th>Confidence</th><th>Main reason</th><th /></tr></thead>
                <tbody>
                  {cats.map((c) => (
                    <tr key={c.category}>
                      <td><b>{c.category}</b><br /><span className="hint2">normal {c.normalPerDay} boxes a day</span></td>
                      <td style={{ minWidth: 190 }}>
                        <div className="rangebar"><i style={{ left: (c.extraLow / scale) * 100 + '%', width: c.extraHigh === 0 ? 0 : Math.max(2, ((c.extraHigh - c.extraLow) / scale) * 100) + '%' }} /></div>
                        <span className="code hint2">{c.extraHigh === 0 ? 'no extra expected' : `+${c.extraLow} to +${c.extraHigh} boxes`}</span>
                      </td>
                      <td><span className={'tag ' + CONF_CLASS[c.confidence]}>{CONF_TEXT[c.confidence]}</span></td>
                      <td className="hint2">{c.reason}</td>
                      <td>{c.extraHigh > 0 && <button className="btn alt sm" onClick={() => sendToSurge(c)}>Plan for this</button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="hint">
                How it is worked out: a normal day for the category (from the last 30 days of finished jobs) times the extra percentage of every signal that falls in these days.
                {fc.trend.on ? ` Orders over the last 7 days are ${fc.trend.percent}% above the weeks before, so that trend is added too.` : ' Recent orders are steady, so no trend is added.'}
                Boxes with no category are counted under General. You can set a category for each box on the Setup screen.
              </p>
            </div>

            <div>
              <div className="card">
                <h2>Add a signal</h2>
                <form className="form" onSubmit={add}>
                  <label>Type
                    <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                      <option value="CALENDAR">Calendar (sale, festival)</option>
                      <option value="NEWS">News (shortage, trend)</option>
                    </select>
                  </label>
                  <label>What is it?<input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="for example Diwali sale" /></label>
                  <label>Category
                    <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                      <option value="">All categories</option>
                      {catNames.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label>First day<input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></label>
                  <label>Last day<input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></label>
                  <label>Extra orders, low (%)<input type="number" min="0" value={form.liftLow} onChange={(e) => setForm({ ...form, liftLow: e.target.value })} style={{ minWidth: 80, width: 90 }} /></label>
                  <label>Extra orders, high (%)<input type="number" min="0" value={form.liftHigh} onChange={(e) => setForm({ ...form, liftHigh: e.target.value })} style={{ minWidth: 80, width: 90 }} /></label>
                  <label>How sure are you?
                    <select value={form.confidence} onChange={(e) => setForm({ ...form, confidence: e.target.value })}>
                      <option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option>
                    </select>
                  </label>
                  <label>Note (optional)<input type="text" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
                  <button className="btn" type="submit">Add signal</button>
                </form>
                <p className="hint">Example: a sale that usually brings 20% to 40% more orders for 3 days.</p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
