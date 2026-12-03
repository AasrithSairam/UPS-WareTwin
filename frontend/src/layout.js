import { api } from './api'

export async function loadLayout(wid) {
  const empty = { floors: [], shelves: [], boxes: [], trucks: [], workers: [] }
  if (!wid) return empty
  const q = `?warehouseId=${wid}`
  const [floors, trucks, workers, allShelves, allBoxes] = await Promise.all([
    api.list('floors', q), api.list('trucks', q), api.list('workers', q), api.list('shelves'), api.list('boxes'),
  ])
  const floorIds = floors.map((f) => f.id)
  const shelves = allShelves.filter((s) => floorIds.includes(s.floorId))
  const shelfIds = shelves.map((s) => s.id)
  const boxes = allBoxes.filter((b) => shelfIds.includes(b.shelfId))
  return { floors, shelves, boxes, trucks, workers }
}

export const savedWarehouse = () => Number(localStorage.getItem('wid')) || null
export const rememberWarehouse = (id) => (id ? localStorage.setItem('wid', id) : localStorage.removeItem('wid'))

export const mmss = (sec) => {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
