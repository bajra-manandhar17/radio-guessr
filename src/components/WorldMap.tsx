import { useEffect, useMemo, useRef, useState } from 'react'
import { WIDTH, HEIGHT, path, project, shapes } from '../map/geo'
import type { LatLng } from '../game/scoring'

const MIN_K = 1
const MAX_K = 14
const IDENTITY = { k: 1, x: 0, y: 0 }

interface Transform {
  k: number
  x: number
  y: number
}

function clampTransform(t: Transform): Transform {
  const k = Math.min(MAX_K, Math.max(MIN_K, t.k))
  return {
    k,
    x: Math.min(0, Math.max(WIDTH - WIDTH * k, t.x)),
    y: Math.min(0, Math.max(HEIGHT - HEIGHT * k, t.y)),
  }
}

/** Fit both points in view with padding, for the result reveal. */
function fitPoints(a: [number, number], b: [number, number]): Transform {
  const pad = 80
  const minX = Math.min(a[0], b[0]) - pad
  const maxX = Math.max(a[0], b[0]) + pad
  const minY = Math.min(a[1], b[1]) - pad
  const maxY = Math.max(a[1], b[1]) + pad
  const k = Math.min(4, Math.max(MIN_K, Math.min(WIDTH / (maxX - minX), HEIGHT / (maxY - minY))))
  const cx = (minX + maxX) / 2
  const cy = (minY + maxY) / 2
  return clampTransform({ k, x: WIDTH / 2 - cx * k, y: HEIGHT / 2 - cy * k })
}

export interface ResultOverlay {
  guess: LatLng
  actual: LatLng
  actualCca2: string
}

interface Props {
  selected: string | null
  onSelect?: (cca2: string) => void
  result?: ResultOverlay
}

export function WorldMap({ selected, onSelect, result }: Props) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [cursor, setCursor] = useState<[number, number] | null>(null)
  const [transform, setTransform] = useState<Transform>(IDENTITY)
  const svgRef = useRef<SVGSVGElement>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  // Live pointer state for pan / pinch; dragged suppresses the click that ends a pan.
  const pointers = useRef(new Map<number, [number, number]>())
  const downPos = useRef(new Map<number, [number, number]>())
  const dragged = useRef(false)

  /** Map client coords to untransformed SVG viewBox coords. */
  const toSvg = (clientX: number, clientY: number): [number, number] => {
    const rect = svgRef.current!.getBoundingClientRect()
    return [((clientX - rect.left) / rect.width) * WIDTH, ((clientY - rect.top) / rect.height) * HEIGHT]
  }

  const zoomAt = (px: number, py: number, factor: number) => {
    setTransform((t) => {
      const k = Math.min(MAX_K, Math.max(MIN_K, t.k * factor))
      const scale = k / t.k
      return clampTransform({ k, x: px - (px - t.x) * scale, y: py - (py - t.y) * scale })
    })
  }

  // Native wheel listener: React's synthetic wheel can't preventDefault (passive).
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const [px, py] = toSvg(e.clientX, e.clientY)
      zoomAt(px, py, Math.pow(2, -e.deltaY * 0.0025))
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [])

  // Reset zoom when entering guess mode; auto-fit the two markers on result.
  useEffect(() => {
    setTransform(result ? fitPoints(project(result.guess), project(result.actual)) : IDENTITY)
  }, [result])

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, [e.clientX, e.clientY])
    downPos.current.set(e.pointerId, [e.clientX, e.clientY])
    if (pointers.current.size === 1) dragged.current = false
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // synthetic or already-released pointers can't be captured — pan still works
    }
  }

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const prev = pointers.current.get(e.pointerId)
    const rect = wrapRef.current?.getBoundingClientRect()
    if (rect) setCursor([e.clientX - rect.left, e.clientY - rect.top])
    if (!prev) return
    const curr: [number, number] = [e.clientX, e.clientY]
    if (pointers.current.size === 1) {
      const rectSvg = svgRef.current!.getBoundingClientRect()
      const sx = WIDTH / rectSvg.width
      const dx = (curr[0] - prev[0]) * sx
      const dy = (curr[1] - prev[1]) * sx
      if (Math.abs(curr[0] - prev[0]) + Math.abs(curr[1] - prev[1]) > 2) dragged.current = true
      setTransform((t) => clampTransform({ ...t, x: t.x + dx, y: t.y + dy }))
    } else if (pointers.current.size === 2) {
      // Pinch: zoom around the midpoint by the ratio of pointer distances.
      dragged.current = true
      const [otherId, other] = [...pointers.current.entries()].find(([id]) => id !== e.pointerId)!
      void otherId
      const dist = (p: [number, number], q: [number, number]) => Math.hypot(p[0] - q[0], p[1] - q[1])
      const factor = dist(curr, other) / dist(prev, other)
      const [mx, my] = toSvg((curr[0] + other[0]) / 2, (curr[1] + other[1]) / 2)
      zoomAt(mx, my, factor)
    }
    pointers.current.set(e.pointerId, curr)
  }

  // Pointer capture retargets click events to the svg, so path onClick never fires;
  // select via hit-test on pointerup instead.
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId)
    const start = downPos.current.get(e.pointerId)
    downPos.current.delete(e.pointerId)
    // A click is a pointer that neither moved far nor was part of a pan/pinch.
    const moved = start ? Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5 : true
    if (pointers.current.size === 0 && !dragged.current && !moved && onSelect) {
      const el = document.elementFromPoint(e.clientX, e.clientY)
      const cca2 = el?.closest('[data-cca2]')?.getAttribute('data-cca2')
      if (cca2) onSelect(cca2)
    }
  }

  const onPointerCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId)
    downPos.current.delete(e.pointerId)
  }

  const line = useMemo(() => {
    if (!result) return null
    return path({
      type: 'LineString',
      coordinates: [
        [result.guess[1], result.guess[0]],
        [result.actual[1], result.actual[0]],
      ],
    })
  }, [result])

  const { k, x, y } = transform

  return (
    <div className="map-wrap" ref={wrapRef}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className={'world-map' + (k > 1 ? ' world-map-zoomed' : '')}
        role="img"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={() => {
          setHovered(null)
          setCursor(null)
        }}
        onDoubleClick={(e) => {
          const [px, py] = toSvg(e.clientX, e.clientY)
          zoomAt(px, py, 2)
        }}
      >
        <g transform={`translate(${x},${y}) scale(${k})`}>
          <path d={path({ type: 'Sphere' }) ?? ''} className="map-sphere" />
          {shapes.map((s, i) => {
            const isSelected = s.cca2 != null && s.cca2 === selected
            const isActual = s.cca2 != null && s.cca2 === result?.actualCca2
            return (
              <path
                key={i}
                d={s.d}
                className={
                  'country' +
                  (isSelected ? ' country-selected' : '') +
                  (isActual ? ' country-actual' : '') +
                  (onSelect && s.cca2 ? ' country-clickable' : '')
                }
                data-cca2={s.cca2 ?? undefined}
                onMouseEnter={() => setHovered(s.name)}
                onMouseLeave={() => setHovered((h) => (h === s.name ? null : h))}
              />
            )
          })}
          {result && line && (
            <g>
              <path d={line} className="result-line" />
              <circle cx={project(result.guess)[0]} cy={project(result.guess)[1]} r={7 / k} strokeWidth={1.5 / k} className="marker marker-guess" />
              <circle cx={project(result.actual)[0]} cy={project(result.actual)[1]} r={7 / k} strokeWidth={1.5 / k} className="marker marker-actual" />
            </g>
          )}
        </g>
      </svg>
      <div className="zoom-controls">
        <button aria-label="Zoom in" onClick={() => zoomAt(WIDTH / 2, HEIGHT / 2, 1.6)}>+</button>
        <button aria-label="Zoom out" onClick={() => zoomAt(WIDTH / 2, HEIGHT / 2, 1 / 1.6)}>−</button>
        <button aria-label="Reset zoom" onClick={() => setTransform(IDENTITY)}>⟲</button>
      </div>
      {hovered && cursor && (
        <div className="map-tooltip" style={{ left: cursor[0] + 14, top: cursor[1] + 10 }}>
          {hovered}
        </div>
      )}
    </div>
  )
}
