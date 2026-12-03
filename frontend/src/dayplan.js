export const hhmm = (h) => {
  const hh = Math.floor(h), mm = Math.round((h - hh) * 60)
  return `${String(mm === 60 ? hh + 1 : hh).padStart(2, '0')}:${String(mm === 60 ? 0 : mm).padStart(2, '0')}`
}

export function planFrom(board) {
  const plan = { carry: [], due: [], stay: [], fixed: [] }
  if (!board) return plan
  for (const o of board.orders) {
    if ((o.day === 'TODAY' || o.day === 'OVERDUE') && o.status !== 'DONE') plan.carry.push({ ...o, left: o.boxes.filter((b) => b.state !== 'DONE') })
    else if (o.day === 'TOMORROW') plan.due.push({ ...o, left: o.boxes })
    else if (o.day === 'LATER') plan.stay.push(o)
  }
  plan.carry.forEach((o) => o.left.forEach((b) => plan.fixed.push({ boxId: b.id, truckId: o.truckId, hour: 6, priority: o.priority })))
  plan.due.forEach((o, i) => o.left.forEach((b) => plan.fixed.push({ boxId: b.id, truckId: o.truckId, hour: Math.min(6.5 + i * (25 / 60), 11), priority: o.priority })))
  return plan
}
