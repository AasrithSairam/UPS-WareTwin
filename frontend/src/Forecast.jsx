import { useEffect, useMemo, useState } from 'react'
import { api } from './api'
import { loadLayout, savedWarehouse } from './layout'
import Guide from './Guide'
import historyText from './data/order-history.csv?raw'
import { parseHistory, analyse, advise, monthName, TEST_MONTHS } from './forecastModel'
import './forecast.css'

const BLUE = '#2b5c84', AMBER = '#f4c20d', AMBER_DARK = '#a77f00', GRID = '#e1e6ea', MUTED = '#5b6773', INK = '#17212b'
const RED = '#b3372e', GREEN = '#3B6D11'
const TINTS = ['#a9c0d4', '#6f97b8', '#2b5c84', '#14202b']
const HUES = ['#2f6690', '#b8860b', '#7a4fa0', '#c0661a', '#5a6b78', '#1f7a7a']
const fmt = (n) => Math.round(n).toLocaleString('en-IN')
const initials = (c) => c.split(' ').map((w) => w[0]).join('').slice(0, 2)

function niceTop(v) {
  const step = v > 400 ? 100 : v > 150 ? 50 : 20
  return Math.ceil(v / step) * step
}

function CountUp({ value, ms = 900, format = fmt }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setV(value); return undefined }
    const t0 = Date.now()
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - t0) / ms)
      setV(value * (1 - Math.pow(1 - p, 3)))
      if (p >= 1) clearInterval(id)
    }, 30)
    return () => clearInterval(id)
  }, [value, ms])
  return <>{format(v)}</>
}

const Arrow = ({ up }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d={up ? 'M6 2 L10 8 H2 Z' : 'M6 10 L2 4 H10 Z'} fill="currentColor" /></svg>
)

function Spark({ total }) {
  const past = total.history
  const fut = total.forecast.map((f) => f.value)
  const all = [...past, ...fut]
  const W = 460, H = 118, P = 10
  const max = Math.max(...all, ...total.forecast.map((f) => f.high)) * 1.06
  const min = Math.min(...all) * 0.82
  const x = (i) => P + (i * (W - 2 * P)) / (all.length - 1)
  const y = (v) => P + (1 - (v - min) / (max - min)) * (H - 2 * P)
  const line = (pts) => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  const pastPts = past.map((v, i) => [x(i), y(v)])
  const futPts = [[x(past.length - 1), y(past[past.length - 1])], ...fut.map((v, i) => [x(past.length + i), y(v)])]
  const end = futPts[futPts.length - 1]
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="fc-spark" role="img" aria-label="Orders per month, with the prediction">
      <defs>
        <linearGradient id="fcArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={BLUE} stopOpacity="0.22" />
          <stop offset="1" stopColor={BLUE} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="fc-area" d={line(pastPts) + ` L${x(past.length - 1)} ${H - P} L${x(0)} ${H - P} Z`} fill="url(#fcArea)" />
      <path className="fc-draw" pathLength="1" d={line(pastPts)} fill="none" stroke={BLUE} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
      <path className="fc-draw late" pathLength="1" d={line(futPts)} fill="none" stroke={AMBER_DARK} strokeWidth="2.4" strokeDasharray="1" strokeLinecap="round" />
      <circle className="fc-ring" cx={end[0]} cy={end[1]} r="5" fill="none" stroke={AMBER} strokeWidth="2" />
      <circle className="fc-dot" cx={end[0]} cy={end[1]} r="4.5" fill={AMBER} stroke={AMBER_DARK} strokeWidth="1.5" />
    </svg>
  )
}

function MonthBars({ res, company }) {
  const [hover, setHover] = useState(null)
  const hist = company ? res.data[company] : res.total.history
  const fut = company ? res.per[company].forecast : res.total.forecast
  const months = [...res.months, ...res.futureMonths]
  const W = 820, H = 290, L = 46, R = 10, T = 26, B = 46
  const top = niceTop(Math.max(...hist, ...fut.map((f) => f.high)))
  const bw = (W - L - R) / months.length
  const y = (v) => T + (1 - v / top) * (H - T - B)
  const x0 = L + hist.length * bw
  const val = (i) => (i >= hist.length ? fut[i - hist.length].value : hist[i])
  const tip = hover === null ? null : { i: hover, v: val(hover) }
  return (
    <div className="fc-scroll">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Orders each month, past and predicted" className="fc-svg" style={{ minWidth: 700 }} onMouseLeave={() => setHover(null)}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={W - R} y1={y(top * f)} y2={y(top * f)} stroke={GRID} />
            <text x={L - 6} y={y(top * f) + 4} textAnchor="end" fontSize="11" fill={MUTED}>{Math.round(top * f)}</text>
          </g>
        ))}
        <rect className="fc-band" x={x0} y={T - 8} width={W - R - x0} height={H - B - T + 8} fill={AMBER} fillOpacity="0.14" rx="6" />
        <line x1={x0} x2={x0} y1={T - 8} y2={H - B} stroke={AMBER_DARK} strokeDasharray="4 4" opacity="0.7" />
        <text x={x0 + 8} y={T + 4} fontSize="11" fontWeight="600" fill={AMBER_DARK}>Predicted</text>
        {months.map((ym, i) => {
          const future = i >= hist.length
          const f = future ? fut[i - hist.length] : null
          const v = val(i)
          const x = L + i * bw
          return (
            <g key={ym} onMouseEnter={() => setHover(i)} onClick={() => setHover(hover === i ? null : i)} style={{ cursor: 'pointer' }} opacity={hover === null || hover === i ? 1 : 0.55}>
              <rect className="fc-bar" style={{ '--i': i }} x={x + bw * 0.14} y={y(v)} width={bw * 0.72} height={Math.max(2, H - B - y(v))} rx="2.5" fill={future ? AMBER : BLUE} stroke={future ? AMBER_DARK : 'none'} />
              {future && <line className="fc-whisker" x1={x + bw / 2} x2={x + bw / 2} y1={y(f.high)} y2={y(f.low)} stroke={AMBER_DARK} strokeWidth="1.5" />}
              {future && hover === null && <text className="fc-val" x={x + bw / 2} y={y(f.high) - 5} textAnchor="middle" fontSize="11" fontWeight="700" fill={INK}>{fmt(v)}</text>}
              <rect x={x} y={T - 8} width={bw} height={H - B - T + 8} fill="transparent" />
              <text x={x + bw / 2} y={H - 26} textAnchor="middle" fontSize="10.5" fill={MUTED}>{monthName(ym)}</text>
              {ym.endsWith('-01') && <text x={x + bw / 2} y={H - 11} textAnchor="middle" fontSize="10.5" fontWeight="600" fill={INK}>{ym.slice(0, 4)}</text>}
            </g>
          )
        })}
        {tip && (() => {
          const ym = months[tip.i]
          const cx = Math.min(W - 70, Math.max(L + 62, L + tip.i * bw + bw / 2))
          const cy = Math.max(6, y(tip.v) - 54)
          return (
            <g pointerEvents="none">
              <rect x={cx - 60} y={cy} width="120" height="42" rx="8" fill="#14202b" opacity="0.94" />
              <text x={cx} y={cy + 17} textAnchor="middle" fontSize="11" fill="#c9d4de">{monthName(ym, true) + ' ' + ym.slice(0, 4)}</text>
              <text x={cx} y={cy + 34} textAnchor="middle" fontSize="14" fontWeight="700" fill="#fff">{fmt(tip.v)} orders{tip.i >= hist.length ? '*' : ''}</text>
            </g>
          )
        })()}
      </svg>
    </div>
  )
}

function Gauges({ need, spots }) {
  const max = Math.max(spots * 1.25, ...need.map((n) => n.need)) * 1.02
  return (
    <div className="fc-gauges">
      {need.map((n, i) => (
        <div key={n.ym} className="fc-g" style={{ '--i': i }}>
          <span>{monthName(n.ym)}</span>
          <div className="fc-track">
            <i className={n.need > spots ? 'over' : ''} style={{ '--w': (n.need / max) * 100 + '%' }} />
            <u style={{ left: (spots / max) * 100 + '%' }} title={`${fmt(spots)} spots`} />
          </div>
          <b className={n.need > spots ? 'over' : ''}>{fmt(n.need)}</b>
        </div>
      ))}
      <p className="fc-cap">Line = {fmt(spots)} spots in the warehouse</p>
    </div>
  )
}

function Row({ t, i }) {
  const max = Math.max(...t.f)
  return (
    <div className={'fc-row ' + t.tone} style={{ '--i': i, '--hue': HUES[i % HUES.length] }}>
      <span className="fc-av" aria-hidden="true">{initials(t.company)}</span>
      <b className="fc-name">{t.company}</b>
      <svg viewBox="0 0 132 52" className="fc-mini" role="img" aria-label={`${t.company} predicted orders`}>
        {t.f.map((v, k) => {
          const h = Math.max(4, (v / max) * 34)
          const mark = t.ym && t.months[k] === t.ym
          return (
            <g key={k}>
              <title>{fmt(v) + ' orders'}</title>
              <rect className="fc-bar" style={{ '--i': k + i * 2 }} x={k * 33 + 4} y={36 - h} width="25" height={h} rx="3" fill={mark ? (t.tone === 'busy' ? RED : GREEN) : TINTS[k]} />
              <text x={k * 33 + 16.5} y="49" textAnchor="middle" fontSize="9.5" fill={MUTED}>{monthName(t.months[k])}</text>
            </g>
          )
        })}
      </svg>
      <span className={'fc-badge ' + t.tone}>
        {t.tone === 'steady' ? 'Steady' : <><Arrow up={t.tone === 'busy'} />{t.pct}% {monthName(t.ym)}</>}
      </span>
      <span className="fc-line">{t.line}</span>
    </div>
  )
}
function download(res) {
  const rows = ['Month,Type,' + res.companies.join(',') + ',All companies']
  res.months.forEach((ym, i) => rows.push([ym, 'Past', ...res.companies.map((c) => res.data[c][i]), res.total.history[i]].join(',')))
  res.futureMonths.forEach((ym, i) => rows.push([ym, 'Predicted', ...res.companies.map((c) => Math.round(res.per[c].forecast[i].value)), Math.round(res.total.forecast[i].value)].join(',')))
  const url = URL.createObjectURL(new Blob([rows.join('\n') + '\n'], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url; a.download = 'waretwin-monthly-orders.csv'; a.click()
  URL.revokeObjectURL(url)
}

export default function Forecast() {
  const res = useMemo(() => analyse(parseHistory(historyText)), [])
  const [company, setCompany] = useState('')
  const [stock, setStock] = useState(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        const warehouses = await api.list('warehouses')
        let wid = savedWarehouse()
        if (!wid || !warehouses.some((w) => w.id === wid)) wid = warehouses[0] && warehouses[0].id
        if (!wid) { if (live) setFailed(true); return }
        const [board, layout] = await Promise.all([api.list('orders/board', `?warehouseId=${wid}`), loadLayout(wid)])
        const boxes = {}, free = {}
        for (const o of board.orders) for (const b of o.boxes) boxes[b.client] = (boxes[b.client] || 0) + 1
        for (const b of board.unassigned) { boxes[b.client] = (boxes[b.client] || 0) + 1; free[b.client] = (free[b.client] || 0) + 1 }
        const others = warehouses.filter((w) => w.id !== wid)
        const overflow = (others.find((w) => /overflow/i.test(w.name)) || others[0] || {}).name || null
        if (live) setStock({ spots: layout.shelves.reduce((a, s) => a + s.bays, 0), boxes, free, overflow })
      } catch {
        if (live) setFailed(true)
      }
    })()
    return () => { live = false }
  }, [])

  const advice = useMemo(() => advise(res, stock), [res, stock])
  const rows = advice.table.map((t) => ({ ...t, months: [res.futureMonths[0], res.futureMonths[1], res.futureMonths[2], res.futureMonths[3]] }))
  const next3 = res.total.forecast.slice(1)
  const next3Sum = next3.reduce((s, f) => s + f.value, 0)
  const n = res.months.length
  const lastYearSum = [1, 2, 3].reduce((s, k) => s + res.total.history[n - 12 + k - 1], 0)
  const growth = lastYearSum ? (next3Sum / lastYearSum - 1) * 100 : 0
  const busiest = next3.reduce((a, f, i) => (f.value > a.value ? { value: f.value, ym: res.futureMonths[i + 1] } : a), { value: 0, ym: res.futureMonths[1] })
  const testNames = res.per[res.companies[0]].test.months
  const v = advice.verdict

  return (
    <div className="fc">
      <header className="fc-head">
        <h1>Order forecast</h1>
        <span className="fc-tag" title="2 years of made-up monthly orders. The prediction is learned from them.">Sample data</span>
      </header>
      <Guide page="forecast" />

      <div className="fc-hero">
        <section className="card fc-main">
          <span className="fc-k">Next 3 months</span>
          <div className="fc-big"><CountUp value={next3Sum} /><small>orders</small></div>
          <span className={'fc-delta ' + (growth >= 0 ? 'up' : 'down')}>
            <Arrow up={growth >= 0} />
            <CountUp value={Math.abs(growth)} format={(x) => Math.round(x) + '%'} /> {growth >= 0 ? 'more' : 'fewer'} than last year
          </span>
          <Spark total={res.total} />
          <div className="fc-pills">
            <span>Busiest: <b>{monthName(busiest.ym, true)}</b></span>
            <span>Test error: <b><CountUp value={res.testError * 100} format={(x) => Math.round(x) + '%'} /></b></span>
          </div>
        </section>

        <section className={'card fc-shelf ' + (v ? v.tone : 'wait')} aria-live="polite">
          {!v && !failed && (
            <div className="fc-skel"><i /><i /><i /></div>
          )}
          {!v && failed && <p className="fc-quiet">Shelf advice needs the warehouse data.</p>}
          {v && (
            <>
              <div className="fc-vhead">
                <span className="fc-vicon" aria-hidden="true">
                  {v.tone === 'bad'
                    ? <svg width="22" height="22" viewBox="0 0 24 24"><path d="M12 3 L22 20 H2 Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" /><path d="M12 10 V15 M12 17.5 V18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                    : <svg width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M8 12.5 L11 15.5 L16.5 9" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                </span>
                <div><b>{v.title}</b><span>{v.text}</span></div>
              </div>
              <Gauges need={advice.monthsNeed} spots={stock.spots} />
            </>
          )}
        </section>
      </div>

      <section className="card fc-card">
        <div className="fc-sec">
          <h2>Orders each month</h2>
          <div className="fc-chips">
            <button className={'chip' + (company === '' ? ' on' : '')} onClick={() => setCompany('')}>All</button>
            {res.companies.map((c) => <button key={c} className={'chip' + (company === c ? ' on' : '')} onClick={() => setCompany(c)}>{c.split(' ')[0]}</button>)}
          </div>
        </div>
        <MonthBars key={company || 'all'} res={res} company={company} />
        <div className="fc-legend">
          <span><i style={{ background: BLUE }} />Past</span>
          <span><i style={{ background: AMBER, border: '1px solid ' + AMBER_DARK }} />Predicted</span>
          <span><u />Likely range</span>
        </div>
      </section>

      <section className="card fc-card">
        <div className="fc-sec"><h2>Company by company</h2></div>
        <div className="fc-rows">
          {rows.map((t, i) => <Row key={t.company} t={t} i={i} />)}
        </div>
      </section>

      <details className="card fc-more">
        <summary><span>How accurate is it?</span><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5 L7 9 L11 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></summary>
        <p>It learned from the first {n - TEST_MONTHS} months, then predicted the last {TEST_MONTHS}, which it had not seen. Overall it was off by <b>{(res.testError * 100).toFixed(1)}%</b>.</p>
        <div className="fc-table">
          <table>
            <thead>
              <tr><th>Company</th>{testNames.map((ym) => <th key={ym} className="num">{monthName(ym)}</th>)}<th className="num">Off by</th></tr>
            </thead>
            <tbody>
              {res.companies.map((c) => {
                const t = res.per[c].test
                return (
                  <tr key={c}>
                    <td>{c}</td>
                    {t.real.map((x, i) => <td key={i} className="num">{x} <em>vs {Math.round(t.guess[i])}</em></td>)}
                    <td className="num">{(t.mape * 100).toFixed(1)}%</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="fc-fine">Each cell: real orders, then the prediction.</p>
        <button className="btn alt" onClick={() => download(res)}>Download the numbers</button>
      </details>
    </div>
  )
}
