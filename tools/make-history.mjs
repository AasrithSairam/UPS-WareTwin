import { writeFileSync } from 'node:fs'

const COMPANIES = {
  'Soundmax Audio':        { base: 118, growth: 0.14, season: [1.00, 0.85, 0.85, 0.80, 0.82, 0.80, 0.88, 1.00, 1.10, 1.45, 1.35, 1.10] },
  'Brightwell Lighting':   { base: 105, growth: 0.09, season: [0.85, 0.95, 1.25, 1.45, 1.35, 1.00, 0.80, 0.80, 0.95, 1.25, 1.00, 0.80] },
  'Urbanfit Apparel':      { base: 128, growth: 0.18, season: [1.20, 1.10, 0.90, 0.85, 0.80, 0.70, 0.75, 0.90, 1.05, 1.40, 1.25, 1.10] },
  'Greenleaf Foods':       { base: 150, growth: 0.06, season: [1.30, 0.95, 0.95, 0.90, 0.90, 0.90, 0.85, 0.95, 1.00, 1.20, 1.10, 1.00] },
  'Ironbridge Tools':      { base: 82,  growth: 0.11, season: [0.90, 0.95, 1.30, 1.00, 0.90, 1.05, 1.10, 1.00, 1.00, 0.90, 0.85, 1.05] },
  'PaperTrail Stationery': { base: 96,  growth: 0.07, season: [1.00, 1.15, 1.10, 0.90, 1.20, 1.55, 1.25, 0.90, 0.80, 0.70, 0.70, 0.75] },
}

function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const rand = rng(20261209)

const start = { y: 2024, m: 12 }
const rows = []
for (let i = 0; i < 24; i++) {
  const m0 = (start.m - 1 + i) % 12
  const y = start.y + Math.floor((start.m - 1 + i) / 12)
  const row = { month: `${y}-${String(m0 + 1).padStart(2, '0')}` }
  for (const [name, c] of Object.entries(COMPANIES)) {
    const mean = c.season.reduce((a, b) => a + b, 0) / 12
    const trend = Math.pow(1 + c.growth, i / 12)
    const noise = 1 + (rand() + rand() - 1) * 0.08
    row[name] = Math.round(c.base * trend * (c.season[m0] / mean) * noise)
  }
  rows.push(row)
}
const names = Object.keys(COMPANIES)
const csv = ['month,' + names.join(','), ...rows.map((r) => r.month + ',' + names.map((n) => r[n]).join(','))].join('\n') + '\n'
writeFileSync(new URL('../frontend/src/data/order-history.csv', import.meta.url), csv)
console.log(csv)
