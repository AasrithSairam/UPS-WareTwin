export const AHEAD = 4
export const TEST_MONTHS = 3
const P = 12

export function parseHistory(text) {
  const lines = text.trim().split(/\r?\n/)
  const head = lines[0].split(',')
  const companies = head.slice(1)
  const months = []
  const data = Object.fromEntries(companies.map((c) => [c, []]))
  for (const line of lines.slice(1)) {
    const cells = line.split(',')
    months.push(cells[0])
    companies.forEach((c, i) => data[c].push(Number(cells[i + 1])))
  }
  return { months, companies, data }
}

export function monthAfter(ym, n) {
  const [y, m] = ym.split('-').map(Number)
  const t = y * 12 + (m - 1) + n
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`
}
export const monthName = (ym, long) => new Date(ym + '-01T00:00:00').toLocaleDateString('en-IN', { month: long ? 'long' : 'short' })
export const monthShortYear = (ym) => monthName(ym) + " '" + ym.slice(2, 4)

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length

function start(y) {
  const n = y.length
  const m1 = mean(y.slice(0, P))
  let trend = 0, count = 0
  for (let i = 0; i + P < n; i++) { trend += (y[i + P] - y[i]) / P; count++ }
  trend = count ? trend / count : 0
  const s = []
  for (let i = 0; i < P; i++) s.push(y[i] / (m1 + trend * (i - (P - 1) / 2)))
  const sm = mean(s)
  return { level: m1 + (trend * (P - 1)) / 2, trend, s: s.map((x) => x / sm) }
}

function run(y, a, b, g) {
  let { level, trend, s } = start(y)
  s = s.slice()
  let sse = 0, ape = 0, cnt = 0
  for (let t = P; t < y.length; t++) {
    const k = t % P
    const f = (level + trend) * s[k]
    const err = y[t] - f
    sse += err * err; ape += Math.abs(err) / y[t]; cnt++
    const nl = a * (y[t] / s[k]) + (1 - a) * (level + trend)
    trend = b * (nl - level) + (1 - b) * trend
    s[k] = g * (y[t] / nl) + (1 - g) * s[k]
    level = nl
  }
  return { level, trend, s, sse, sigma: Math.sqrt(sse / cnt), mape: ape / cnt, last: y.length - 1 }
}

export function train(y) {
  let best = null
  for (const a of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6])
    for (const b of [0, 0.05, 0.1, 0.2, 0.3])
      for (const g of [0.05, 0.1, 0.2, 0.3, 0.5]) {
        const r = run(y, a, b, g)
        if (!best || r.sse < best.sse) best = { ...r, a, b, g }
      }
  return best
}

export function predict(model, steps) {
  const out = []
  for (let h = 1; h <= steps; h++) {
    const value = (model.level + h * model.trend) * model.s[(model.last + h) % P]
    out.push({ value, low: Math.max(0, value - 1.28 * model.sigma), high: value + 1.28 * model.sigma })
  }
  return out
}

export function analyse(history) {
  const { months, companies, data } = history
  const n = months.length
  const lastMonth = months[n - 1]
  const futureMonths = Array.from({ length: AHEAD }, (_, i) => monthAfter(lastMonth, i + 1))
  const per = {}
  let testActual = 0, testErr = 0
  for (const c of companies) {
    const y = data[c]
    const trial = train(y.slice(0, n - TEST_MONTHS))
    const guess = predict(trial, TEST_MONTHS).map((x) => x.value)
    const real = y.slice(n - TEST_MONTHS)
    const mape = mean(real.map((v, i) => Math.abs(v - guess[i]) / v))
    real.forEach((v, i) => { testActual += v; testErr += Math.abs(v - guess[i]) })
    const model = train(y)
    per[c] = {
      forecast: predict(model, AHEAD),
      test: { months: months.slice(n - TEST_MONTHS), real, guess, mape },
      settings: { a: model.a, b: model.b, g: model.g },
    }
  }
  const sum = (arr) => arr.reduce((s, x) => s + x, 0)
  const total = {
    history: months.map((_, i) => sum(companies.map((c) => data[c][i]))),
    forecast: futureMonths.map((_, i) => {
      const value = sum(companies.map((c) => per[c].forecast[i].value))
      const spread = Math.sqrt(sum(companies.map((c) => Math.pow(per[c].forecast[i].value - per[c].forecast[i].low, 2))))
      return { value, low: Math.max(0, value - spread), high: value + spread }
    }),
  }
  return { months, futureMonths, companies, data, per, total, testError: testActual ? testErr / testActual : 0 }
}

export function advise(res, stock) {
  const base = 0
  const overflowShort = stock && stock.overflow ? stock.overflow.replace(/\s*\(.*\)/, '') : null
  const rows = res.companies.map((c) => {
    const f = res.per[c].forecast.map((x) => x.value)
    let up = null, down = null
    for (let i = 1; i < f.length; i++) {
      const r = f[i] / f[base]
      if (r >= 1.15 && (!up || r > up.ratio)) up = { i, ratio: r }
      if (r <= 0.87 && (!down || r < down.ratio)) down = { i, ratio: r }
    }
    if (up && down) { if (up.ratio - 1 >= 1 - down.ratio) down = null; else up = null }
    return { company: c, f, up, down }
  })
  const table = rows.map((r) => {
    const pick = r.up ? { ...r.up, tone: 'busy' } : r.down ? { ...r.down, tone: 'quiet' } : null
    const have = stock ? stock.boxes[r.company] || 0 : 0
    const free = stock ? stock.free[r.company] || 0 : 0
    let line = 'Steady for the next 3 months'
    if (pick && pick.tone === 'busy') line = stock && have ? `Keep about ${Math.round(have * pick.ratio - have)} spots free` : 'More boxes are coming'
    if (pick && pick.tone === 'quiet') line = stock && free ? `Store ${free} free boxes in ${overflowShort || 'another warehouse'}` : 'Room frees up'
    return {
      company: r.company, f: r.f, tone: pick ? pick.tone : 'steady',
      pct: pick ? Math.round(Math.abs(pick.ratio - 1) * 100) : 0,
      ym: pick ? res.futureMonths[pick.i] : null, line,
    }
  }).sort((a, b) => (a.tone === b.tone ? b.pct - a.pct : { busy: 0, quiet: 1, steady: 2 }[a.tone] - { busy: 0, quiet: 1, steady: 2 }[b.tone]))
  const monthsNeed = res.futureMonths.slice(1).map((ym, k) => ({
    ym,
    need: Math.round(stock ? res.companies.reduce((s, c, j) => s + (stock.boxes[c] || 0) * (rows[j].f[k + 1] / rows[j].f[base]), 0) : 0),
  }))
  let verdict = null
  if (stock && stock.spots) {
    const worst = monthsNeed.reduce((a, b) => (b.need > a.need ? b : a), monthsNeed[0])
    const over = worst.need - stock.spots
    verdict = over > 0
      ? { tone: 'bad', title: `Shelves run short in ${monthName(worst.ym, true)}`, text: `Move about ${over} boxes to ${overflowShort || 'another warehouse'}`, over }
      : { tone: 'good', title: 'Shelves have enough room', text: `The busiest month needs ${worst.need} of ${stock.spots} spots`, over: 0 }
  }
  return { table, verdict, monthsNeed }
}
