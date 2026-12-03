const INK = '#14202b', STEEL = '#2b5c84', AMBER = '#f4c20d', CARD = '#c9a87c', CARD_D = '#a9865a', SKIN = '#c98f68', GREEN = '#2f7d4f'

function Box({ x, y, w = 14, h = 11 }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="1.5" fill={CARD} stroke={CARD_D} strokeWidth="1" />
      <rect x={x + w / 2 - 1.5} y={y} width="3" height={h} fill={CARD_D} opacity="0.55" />
    </g>
  )
}

export function OrderArt() {
  return (
    <svg viewBox="0 0 96 64" role="img" aria-label="Order placed">
      <ellipse cx="48" cy="60" rx="30" ry="3" fill={INK} opacity="0.08" />
      <g className="sa-sheet">
        <rect x="26" y="7" width="44" height="50" rx="5" fill="#fff" stroke={INK} strokeWidth="1.6" />
        <rect x="38" y="3" width="20" height="9" rx="3" fill={INK} />
        {[22, 30, 38].map((y, i) => <rect key={y} x="33" y={y} width={i === 2 ? 20 : 30} height="3" rx="1.5" fill="#c9d1d8" />)}
      </g>
      <circle className="sa-pop" cx="61" cy="44" r="12" fill={GREEN} />
      <path className="sa-tick" d="M55 44 l4.5 4.5 l8 -9" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function PickArt() {
  return (
    <svg viewBox="0 0 96 64" role="img" aria-label="Boxes being picked">
      <ellipse cx="48" cy="60" rx="38" ry="3" fill={INK} opacity="0.08" />
      <rect x="6" y="8" width="38" height="50" rx="2" fill="none" stroke={STEEL} strokeWidth="2" />
      <line x1="6" y1="25" x2="44" y2="25" stroke={STEEL} strokeWidth="2" />
      <line x1="6" y1="42" x2="44" y2="42" stroke={STEEL} strokeWidth="2" />
      <Box x="10" y="14" /><Box x="27" y="14" w="13" /><Box x="10" y="31" w="13" /><Box x="10" y="47" /><Box x="27" y="47" w="13" />
      <g className="sa-walker">
        <rect x="58" y="29" width="17" height="21" rx="5" fill={STEEL} />
        <rect x="60" y="48" width="5" height="10" rx="2" fill={INK} /><rect x="68" y="48" width="5" height="10" rx="2" fill={INK} />
        <circle cx="66.5" cy="21" r="7" fill={SKIN} />
        <path d="M59.5 19 a7 7 0 0 1 14 0 z" fill={AMBER} />
        <g className="sa-carry"><Box x="46" y="31" w="15" h="12" /></g>
        <rect x="55" y="35" width="8" height="4" rx="2" fill={STEEL} />
      </g>
    </svg>
  )
}

export function TruckArt() {
  return (
    <svg viewBox="0 0 96 64" role="img" aria-label="Boxes on the truck">
      <line x1="2" y1="58" x2="94" y2="58" stroke={INK} strokeWidth="1.5" opacity="0.2" strokeDasharray="6 5" className="sa-road" />
      <g className="sa-truck">
        <rect x="5" y="12" width="53" height="37" rx="3" fill="#e8eef3" stroke={INK} strokeWidth="1.6" />
        <Box x="9" y="35" w="15" h="12" /><Box x="26" y="35" w="15" h="12" /><Box x="43" y="35" w="12" h="12" /><Box x="15" y="23" w="15" h="12" />
        <path d="M58 24 h15 l11 11 v14 h-26 z" fill={AMBER} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M63 28 h8 l6 7 h-14 z" fill="#dff0fb" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
        {[22, 70].map((cx) => (
          <g key={cx} className="sa-wheel" style={{ transformOrigin: `${cx}px 52px` }}>
            <circle cx={cx} cy="52" r="7" fill={INK} /><circle cx={cx} cy="52" r="2.6" fill="#e8eef3" />
            <line x1={cx - 5} y1="52" x2={cx + 5} y2="52" stroke="#e8eef3" strokeWidth="1" />
          </g>
        ))}
      </g>
    </svg>
  )
}

export function CustomerArt() {
  return (
    <svg viewBox="0 0 96 64" role="img" aria-label="Delivered to the customer">
      <ellipse cx="48" cy="60" rx="38" ry="3" fill={INK} opacity="0.08" />
      <path d="M6 31 L33 9 L60 31 Z" fill={STEEL} />
      <rect x="11" y="30" width="44" height="28" fill="#fff" stroke={INK} strokeWidth="1.6" />
      <rect x="27" y="39" width="12" height="19" rx="1.5" fill={AMBER} stroke={INK} strokeWidth="1.2" />
      <rect x="15" y="35" width="9" height="9" fill="#dff0fb" stroke={INK} strokeWidth="1" />
      <g className="sa-receive">
        <rect x="71" y="30" width="16" height="22" rx="5" fill={GREEN} />
        <circle cx="79" cy="22" r="7" fill={SKIN} />
        <path d="M72 20 a7 7 0 0 1 14 0 z" fill={INK} />
        <path d="M75.5 24.5 q3.5 3 7 0" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
        <rect x="71" y="52" width="6" height="8" rx="2" fill={INK} /><rect x="81" y="52" width="6" height="8" rx="2" fill={INK} />
        <g className="sa-gift"><Box x="55" y="38" w="17" h="13" /></g>
      </g>
    </svg>
  )
}

export const STEP_ART = [OrderArt, PickArt, TruckArt, CustomerArt]
