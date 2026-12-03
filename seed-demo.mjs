import { REAL_SIGNALS } from './frontend/src/signals.js'
const API = process.env.WT_API || 'http://localhost:8080/api'
const user = process.env.WT_USER, pass = process.env.WT_PASS
if (!user || !pass) { console.error('Set WT_USER and WT_PASS first (use load-demo-data.bat).'); process.exit(1) }
const pad = (n) => String(n).padStart(4, '0')
let token = ''

async function call(method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await r.text()
  let data = text
  try { data = JSON.parse(text) } catch {  }
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status}: ${typeof data === 'string' ? data : data.message || text}`)
  return data
}

const CATALOG = [
  ['Soundmax Audio', 'Wireless headsets, carton of 10', 'Electronics', 6],
  ['Brightwell Lighting', 'LED panel lights, carton of 8', 'Electronics', 7],
  ['Urbanfit Apparel', 'Cotton shirts, packed', 'Textiles', 9],
  ['Greenleaf Foods', 'Rice sacks, 25 kg', 'Food', 25],
  ['Ironbridge Tools', 'Steel bolts, M8', 'Hardware', 18],
  ['PaperTrail Stationery', 'Notebook cartons', 'Stationery', 8],
  ['Soundmax Audio', 'Bluetooth speakers, carton of 6', 'Electronics', 9],
  ['Brightwell Lighting', 'Ceiling fans, boxed', 'Appliances', 12],
  ['Urbanfit Apparel', 'Track pants, packed', 'Textiles', 8],
  ['Greenleaf Foods', 'Edible oil, 15 kg tins', 'Food', 16],
  ['Ironbridge Tools', 'Pump motors', 'Machinery', 22],
  ['PaperTrail Stationery', 'Printer paper, 10 reams', 'Stationery', 20],
]
const STAY = [4, 6, 9, 12, 16, 21, 30]
const TRUCKS = [['Truck 1 (Chennai)', 'Dock 1', 40], ['Truck 2 (Bengaluru)', 'Dock 2', 40], ['Truck 3 (Madurai)', 'Dock 3', 30]]
const dayPlus = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }

const SOURCE = {
  'Soundmax Audio': ['Soundmax factory, Hosur', 'Meera Nair'],
  'Brightwell Lighting': ['Brightwell plant, Coimbatore', 'Vikram Shetty'],
  'Urbanfit Apparel': ['Urbanfit mills, Tiruppur', 'Anjali Rao'],
  'Greenleaf Foods': ['Greenleaf mill, Thanjavur', 'Suresh Pillai'],
  'Ironbridge Tools': ['Ironbridge works, Ambattur', 'Karan Mehta'],
  'PaperTrail Stationery': ['PaperTrail unit, Sivakasi', 'Divya Menon'],
}
const PLATES = ['TN 09 AK 4821', 'TN 22 BM 1170', 'TN 38 CD 9034', 'KA 05 HR 2276', 'TN 11 XY 6402', 'TN 63 QP 3318', 'TN 07 LM 7745', 'TN 01 AB 5590', 'TN 19 ZC 8123']

function boxFields(n) {
  const [client, product, category, kg] = CATALOG[n % CATALOG.length]
  const day = 1 + (n % 9)
  const [origin, bookedBy] = SOURCE[client]
  return { client, product, category, weightKg: kg, heavy: kg >= 20, receivedOn: dayPlus(-day), staysUntil: dayPlus(STAY[n % STAY.length] + (n % 3)), origin, inboundTruck: PLATES[(n + day) % PLATES.length], bookedBy: bookedBy + ', ' + client }
}

const RACKS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']
const PLAN_LAYOUT = { 1: RACKS, 2: RACKS, 3: RACKS }
const BAYS = 27, FILLED = 25

async function ensureLayout(wh) {
  const floorsNow = await call('GET', '/floors?warehouseId=' + wh.id)
  const floorBy = new Map(floorsNow.map((f) => [f.number, f]))
  for (const num of Object.keys(PLAN_LAYOUT).map(Number)) if (!floorBy.has(num)) floorBy.set(num, await call('POST', '/floors', { warehouseId: wh.id, number: num }))
  const mineIds = new Set([...floorBy.values()].map((f) => f.id))
  const allBoxes = await call('GET', '/boxes')
  const shelvesNow = (await call('GET', '/shelves')).filter((x) => mineIds.has(x.floorId))
  const floorNo = new Map([...floorBy.values()].map((f) => [f.id, f.number]))
  const wanted = new Set(Object.entries(PLAN_LAYOUT).flatMap(([num, names]) => names.map((n) => num + ':' + n)))
  let removed = 0
  for (const sh of shelvesNow) {
    if (wanted.has(floorNo.get(sh.floorId) + ':' + sh.name)) continue
    for (const b of allBoxes.filter((x) => x.shelfId === sh.id)) await call('DELETE', '/boxes/' + b.id)
    await call('DELETE', '/shelves/' + sh.id)
    removed++
  }
  const keep = shelvesNow.filter((sh) => wanted.has(floorNo.get(sh.floorId) + ':' + sh.name))
  const shelfBy = new Map(keep.map((x) => [floorNo.get(x.floorId) + ':' + x.name, x]))
  const ordered = []
  for (const [num, names] of Object.entries(PLAN_LAYOUT)) {
    for (const name of names) {
      let sh = shelfBy.get(num + ':' + name)
      if (!sh) sh = await call('POST', '/shelves', { floorId: floorBy.get(Number(num)).id, name, bays: BAYS })
      else if (sh.bays !== BAYS) sh = await call('POST', '/shelves', { ...sh, bays: BAYS })
      ordered.push(sh)
    }
  }
  const have = new Map()
  for (const b of allBoxes) have.set(b.shelfId + ':' + b.bay, b)
  for (const sh of ordered) for (const b of allBoxes) if (b.shelfId === sh.id && b.bay > FILLED) await call('DELETE', '/boxes/' + b.id)
  let n = 0, made = 0
  for (const sh of ordered) {
    for (let bay = 1; bay <= FILLED; bay++) {
      const old = have.get(sh.id + ':' + bay)
      const label = `${sh.name}${floorNo.get(sh.floorId)}-${bay}`
      if (old) await call('POST', '/boxes', { ...old, ...boxFields(n), label, orderRef: null })
      else {
        const box = await call('POST', '/boxes', { shelfId: sh.id, bay, label, ...boxFields(n) })
        await call('POST', '/boxes', { ...box, nfcCode: 'BOX-' + pad(box.id) })
        made++
      }
      n++
    }
    process.stdout.write('.')
  }
  console.log(`\nLayout ready: ${ordered.length} rack levels (10 racks x 3 levels), ${n} boxes (${made} new, ${removed} old shelves removed).`)
}

async function main() {
  const st = await call('GET', '/auth/status')
  const login = st.hasManager ? await call('POST', '/auth/login', { username: user, password: pass })
                              : await call('POST', '/auth/first-manager', { username: user, password: pass })
  token = login.token
  console.log('Logged in as', login.username)

  const WH = 'Chennai Demo Warehouse'
  let wh = (await call('GET', '/warehouses')).find((w) => w.name === WH)
  const fresh = !wh
  if (!wh) wh = await call('POST', '/warehouses', { name: WH, address: 'Demo site, Chennai', openTime: '06:00' })
  for (const o of await call('GET', '/orders?warehouseId=' + wh.id)) await call('DELETE', '/orders/' + o.id)
  const stale = await call('GET', '/jobs')
  for (const j of stale) await call('DELETE', '/jobs/' + j.id)
  if (stale.length) console.log(`Cleared ${stale.length} test jobs from earlier tries.`)

  if (!fresh) await call('DELETE', '/data/sample?warehouseId=' + wh.id).catch(() => {})
  console.log(fresh ? 'Building the demo warehouse (this takes about a minute)...' : 'Demo warehouse exists. Refreshing its shelves and boxes (about a minute)...')
  await ensureLayout(wh)
  const trucksNow = (await call('GET', '/trucks?warehouseId=' + wh.id)).sort((a, b) => a.id - b.id)
  if (trucksNow.length === 0) {
    for (const [name, dock, capacity] of TRUCKS) {
      const t = await call('POST', '/trucks', { warehouseId: wh.id, name, dock, capacity })
      await call('POST', '/trucks', { ...t, nfcCode: 'TRK-' + pad(t.id) })
    }
  } else {
    for (let i = 0; i < trucksNow.length && i < TRUCKS.length; i++) await call('POST', '/trucks', { ...trucksNow[i], name: TRUCKS[i][0] })
  }
  const workersNow = await call('GET', '/workers?warehouseId=' + wh.id)
  if (workersNow.length === 0) {
    const names = ['Arun', 'Bala', 'Charan', 'Deepa', 'Elango', 'Farida', 'Gopi', 'Hema', 'Ishwar', 'Janani', 'Karthik', 'Lakshmi', 'Aasrith']
    const ages = [24, 52, 31, 45, 58, 27, 49, 36, 29, 55, 41, 33, 0]
    for (let i = 0; i < names.length; i++) await call('POST', '/workers', { warehouseId: wh.id, name: names[i], age: ages[i], phone: '90000000' + pad(i + 1).slice(-2) })
  } else if (!workersNow.some((w) => w.name === 'Aasrith')) {
    await call('POST', '/workers', { warehouseId: wh.id, name: 'Aasrith', phone: '9000000013' })
  }

  const workers = await call('GET', '/workers?warehouseId=' + wh.id)
  for (const name of ['Aasrith', 'Arun']) {
    const w = workers.find((x) => x.name === name)
    if (!w) continue
    const username = name === 'Aasrith' ? 'aasrith.worker' : 'demo.arun'
    await call('POST', '/users', { username, password: 'demo1234', workerId: w.id }).catch(() => {})
  }

  const gen = await call('POST', '/data/generate', { warehouseId: wh.id, days: 30 })
  console.log('Generated past jobs (marked as sample):', gen.created)
  const tr = await call('POST', '/model/train')
  console.log('Model trained:', JSON.stringify(tr))

  const OVER = 'Overflow Warehouse (Tambaram)'
  let over = (await call('GET', '/warehouses')).find((w) => w.name === OVER)
  if (!over) {
    over = await call('POST', '/warehouses', { name: OVER, address: 'Demo site, Tambaram, Chennai', openTime: '06:00' })
    for (const num of [1, 2]) {
      const fl = await call('POST', '/floors', { warehouseId: over.id, number: num })
      for (const name of num === 1 ? ['P', 'Q', 'R', 'S', 'T'] : ['U', 'V', 'W']) await call('POST', '/shelves', { floorId: fl.id, name, bays: 10 })
    }
    const t = await call('POST', '/trucks', { warehouseId: over.id, name: 'Truck 4 (Tambaram)', dock: 'Dock 1', capacity: 40 })
    await call('POST', '/trucks', { ...t, nfcCode: 'TRK-' + pad(t.id) })
    for (const [i, n] of ['Mani', 'Nithya', 'Omar', 'Pooja'].entries()) await call('POST', '/workers', { warehouseId: over.id, name: n, phone: '90000001' + pad(i + 1).slice(-2) })
    console.log('Empty overflow warehouse made: 8 shelves (80 spots), 1 truck, 4 workers, no boxes.')
  }

  const trucks2 = (await call('GET', '/trucks?warehouseId=' + wh.id)).sort((a, b) => a.id - b.id)
  const floorIds2 = new Set((await call('GET', '/floors?warehouseId=' + wh.id)).map((f) => f.id))
  const shelfIds2 = new Set((await call('GET', '/shelves')).filter((x) => floorIds2.has(x.floorId)).map((x) => x.id))
  const free = (await call('GET', '/boxes')).filter((b) => shelfIds2.has(b.shelfId) && !b.orderRef).sort((a, b) => a.id - b.id)
  const CUSTOMERS = {
    'Soundmax Audio': [['Priya Raman', 'Chennai'], ['Metro Mobiles', 'Bengaluru'], ['Sri Electronics', 'Madurai'], ['Hyderabad Gadgets', 'Hyderabad']],
    'Brightwell Lighting': [['Kaveri Hardware', 'Chennai'], ['Lumen Stores', 'Coimbatore'], ['Bright Homes', 'Bengaluru'], ['Annai Electricals', 'Madurai']],
    'Urbanfit Apparel': [['Rohit Menon', 'Bengaluru'], ['Style Street', 'Chennai'], ['Fashion Hub', 'Coimbatore'], ['Trendz Madurai', 'Madurai']],
    'Greenleaf Foods': [['Annapoorna Stores', 'Madurai'], ['Madurai Food Mart', 'Madurai'], ['Fresh Basket', 'Chennai'], ['Daily Needs', 'Bengaluru']],
    'Ironbridge Tools': [['Sundaram Pumps', 'Madurai'], ['Kovai Engineering', 'Coimbatore'], ['Ambattur Tools', 'Chennai'], ['Bengaluru Fasteners', 'Bengaluru']],
    'PaperTrail Stationery': [['Thenral Stationers', 'Bengaluru'], ['Campus Mart', 'Chennai'], ['Scholar Supplies', 'Madurai'], ['Office Depot Kovai', 'Coimbatore']],
  }
  const COMPANIES = Object.keys(CUSTOMERS)
  const TRUCK_OF = { Chennai: 0, Bengaluru: 1, Hyderabad: 1, Madurai: 2, Coimbatore: 2 }
  const TRANSIT = { Chennai: 1, Coimbatore: 2, Madurai: 2, Bengaluru: 2, Hyderabad: 3 }
  const DAYS = [[0, 10, 12], [1, 30, 14], [2, 6, 8], [4, 6, 8], [6, 4, 8]]
  const byClient = new Map(COMPANIES.map((c) => [c, free.filter((b) => b.client === c)]))
  let made = 0
  for (const [plus, count, size] of DAYS) {
    for (let i = 0; i < count; i++) {
      const client = COMPANIES[i % COMPANIES.length]
      const [customer, city] = CUSTOMERS[client][Math.floor(i / COMPANIES.length) % CUSTOMERS[client].length]
      const pool = byClient.get(client)
      const picks = pool.splice(0, size)
      if (picks.length === 0) continue
      const priority = i % 7 === 0 ? 'URGENT' : i % 5 === 0 ? 'LOW' : 'NORMAL'
      await call('POST', '/orders', { warehouseId: wh.id, customer, city, truckId: trucks2[TRUCK_OF[city] % trucks2.length].id, dispatchDate: dayPlus(plus), transitDays: TRANSIT[city], priority, boxIds: picks.map((b) => b.id) })
      made++
    }
    process.stdout.write('.')
  }
  console.log(`\nOrders: ${made} placed (10 for today, 30 for tomorrow, 16 for the days after). None is released yet.`)

  const have = new Set((await call('GET', '/demand/signals?warehouseId=' + wh.id)).map((x) => x.title))
  let added = 0
  for (const x of REAL_SIGNALS) if (!have.has(x.title)) { await call('POST', '/demand/signals', { ...x, warehouseId: wh.id }); added++ }
  console.log(`Demand watch: ${added} researched signals added.`)

  console.log('\nDone. Open http://localhost:5180')
  console.log('Past 30 days of history are rebuilt from today. Orders for today and tomorrow are ready; release them live, or place your own.')
  console.log('Worker phone login: aasrith.worker  /  demo1234   (also demo.arun / demo1234)')
}
main().catch((e) => { console.error('\nFAILED:', e.message); process.exit(1) })
