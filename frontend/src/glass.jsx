import { createElement, useEffect, useId, useRef, useState } from 'react'

const CAN_REFRACT = typeof window !== 'undefined' && !!window.chrome && !/Firefox/i.test(navigator.userAgent)

function displacementMap(w, h, radius, bevel) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<defs>` +
    `<linearGradient id="x" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient>` +
    `<linearGradient id="y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#00f"/></linearGradient>` +
    `<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${Math.max(1, bevel / 2)}"/></filter>` +
    `</defs>` +
    `<rect width="${w}" height="${h}" fill="#000"/>` +
    `<rect width="${w}" height="${h}" rx="${radius}" fill="url(#x)"/>` +
    `<rect width="${w}" height="${h}" rx="${radius}" fill="url(#y)" style="mix-blend-mode:screen"/>` +
    `<rect x="${bevel}" y="${bevel}" width="${Math.max(1, w - bevel * 2)}" height="${Math.max(1, h - bevel * 2)}" rx="${Math.max(0, radius - bevel)}" fill="rgb(128,0,128)" filter="url(#b)"/>` +
    `</svg>`
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg)
}

export function LiquidGlass({
  as = 'div', children, className = '', style, contentClassName,
  radius = 22, bevelDepth = 14, scale = 48, aberration = 4, frost = 0.4, tint = 0.12, dark = false, ...rest
}) {
  const ref = useRef(null)
  const id = 'lg' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const [size, setSize] = useState({ w: 0, h: 0 })

  useEffect(() => {
    if (!CAN_REFRACT || !ref.current) return undefined
    const el = ref.current
    const read = () => setSize((s) => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight)
      return s.w === w && s.h === h ? s : { w, h }
    })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const ready = CAN_REFRACT && size.w > 0 && size.h > 0
  const merged = {
    borderRadius: radius, '--lg-tint': tint,
    ...(ready ? { backdropFilter: `url(#${id}) blur(6px) saturate(170%)`, WebkitBackdropFilter: `url(#${id}) blur(6px) saturate(170%)` } : null),
    ...style,
  }
  const inner = contentClassName ? <div className={contentClassName}>{children}</div> : children
  const filter = ready && (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }} focusable="false">
      <filter id={id} x="0" y="0" width={size.w} height={size.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
        <feImage href={displacementMap(size.w, size.h, radius, bevelDepth)} x="0" y="0" width={size.w} height={size.h} result="map" />
        {aberration > 0 ? (
          <>
            <feDisplacementMap in="SourceGraphic" in2="map" scale={scale + aberration} xChannelSelector="R" yChannelSelector="B" result="dr" />
            <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale={scale} xChannelSelector="R" yChannelSelector="B" result="dg" />
            <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
            <feDisplacementMap in="SourceGraphic" in2="map" scale={scale - aberration} xChannelSelector="R" yChannelSelector="B" result="db" />
            <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
            <feBlend in="r" in2="g" mode="screen" result="rg" />
            <feBlend in="rg" in2="b" mode="screen" result="rgb" />
            <feGaussianBlur in="rgb" stdDeviation={frost} />
          </>
        ) : (
          <>
            <feDisplacementMap in="SourceGraphic" in2="map" scale={scale} xChannelSelector="R" yChannelSelector="B" result="d" />
            <feGaussianBlur in="d" stdDeviation={frost} />
          </>
        )}
      </filter>
    </svg>
  )
  return createElement(as, { ref, className: `lg${dark ? ' lg-dark' : ''}${CAN_REFRACT ? '' : ' lg-frost'} ${className}`.trim(), style: merged, ...rest }, filter, inner)
}

export function Count({ value, decimals = 0, duration = 900 }) {
  const n = Number(value)
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    if (!Number.isFinite(n)) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { from.current = n; setShown(n); return undefined }
    const a = from.current, t0 = performance.now()
    let raf = 0
    const step = (t) => {
      const p = Math.min(1, (t - t0) / duration)
      const cur = a + (n - a) * (1 - Math.pow(1 - p, 3))
      from.current = cur
      setShown(cur)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [n, duration])
  if (!Number.isFinite(n)) return value
  return <>{shown.toFixed(decimals)}</>
}

export function Ambient() {
  return (
    <div className="amb" aria-hidden="true">
      <i className="b1" /><i className="b2" /><i className="b3" />
      <span className="grid" />
    </div>
  )
}

export function initFx() {
  if (window.__fx) return
  window.__fx = true
  const root = document.documentElement
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let raf = 0, last = null, tilted = null
  const LIGHT = '.card,.stat,.tile,.delta,.verdict,.summary,.jobcard,.drainphone,.lg,.otrack,.findlist button'
  const TILT = '.tile,.stat,.delta'

  window.addEventListener('pointermove', (e) => {
    last = e
    if (raf) return
    raf = requestAnimationFrame(() => {
      raf = 0
      const x = last.clientX, y = last.clientY, t = last.target
      root.style.setProperty('--px', x + 'px')
      root.style.setProperty('--py', y + 'px')
      if (!t || !t.closest) return
      const lit = t.closest(LIGHT)
      if (lit) {
        const r = lit.getBoundingClientRect()
        lit.style.setProperty('--mx', x - r.left + 'px')
        lit.style.setProperty('--my', y - r.top + 'px')
      }
      const tl = reduce ? null : t.closest(TILT)
      if (tilted && tilted !== tl) { tilted.style.removeProperty('--tiltx'); tilted.style.removeProperty('--tilty') }
      if (tl) {
        const r = tl.getBoundingClientRect()
        tl.style.setProperty('--tiltx', ((x - r.left) / r.width - 0.5) * 9 + 'deg')
        tl.style.setProperty('--tilty', (0.5 - (y - r.top) / r.height) * 9 + 'deg')
      }
      tilted = tl
    })
  }, { passive: true })

  window.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('.btn,.chip,.tabs button,.door button,.tabbar button,.big')
    if (!b || reduce) return
    const r = b.getBoundingClientRect()
    b.style.setProperty('--rx', e.clientX - r.left + 'px')
    b.style.setProperty('--ry', e.clientY - r.top + 'px')
    b.classList.remove('rip')
    void b.offsetWidth
    b.classList.add('rip')
    setTimeout(() => b.classList.remove('rip'), 650)
  }, { passive: true })
}
