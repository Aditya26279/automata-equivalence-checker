import { useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { Expand, Focus, Maximize, Minimize, Minus, Plus } from 'lucide-react'
import { downloadFile, validXmlCharacters } from '../lib/download'
import { cellKey } from '../lib/dfa'
import type { DFA } from '../lib/dfa'

export interface GraphNode {
  id: string
  label: string
  initial?: boolean
  accepting?: boolean
  unexplored?: boolean
  status?: 'accept' | 'reject' | 'mismatch' | 'unexplored' | 'visited'
}

export interface GraphEdge {
  from: string
  to: string
  symbols: string[]
}

export interface Highlight {
  current?: string
  active?: GraphEdge
  traversed: GraphEdge[]
  step: number
}

type Point = { x: number; y: number }
type View = Point & { width: number; height: number }

export function dfaGraph(dfa: DFA) {
  const states = new Set(dfa.states)
  const alphabet = new Set(dfa.alphabet)
  const ordered = [...states]
  if (dfa.initial !== null && states.has(dfa.initial)) {
    ordered.splice(ordered.indexOf(dfa.initial), 1)
    ordered.unshift(dfa.initial)
  }
  const accepting = new Set(dfa.accepting)
  const nodes: GraphNode[] = ordered.map(state => ({
    id: state, label: state, initial: state === dfa.initial, accepting: accepting.has(state),
  }))
  const edges: GraphEdge[] = []
  for (const from of ordered) {
    if (!Object.hasOwn(dfa.transitions, from)) continue
    const grouped = new Map<string, string[]>()
    for (const [symbol, to] of Object.entries(dfa.transitions[from])) {
      if (!alphabet.has(symbol) || !states.has(to)) continue
      const label = grouped.get(to) ?? []
      label.push(symbol)
      grouped.set(to, label)
    }
    for (const [to, symbols] of grouped) edges.push({ from, to, symbols })
  }
  return { nodes, edges }
}

const RADIUS = 27
const limitText = (value: string, limit: number) =>
  Array.from(value).length > limit ? `${Array.from(value).slice(0, limit - 1).join('')}…` : value

function autoLayout(nodes: GraphNode[]) {
  const columns = Math.min(5, nodes.length)
  const spacing = nodes.length <= 3 ? 150 : 132
  return Object.fromEntries(nodes.map((node, index) => [
    node.id, { x: (index % columns) * spacing, y: Math.floor(index / columns) * 143 },
  ]))
}

function fitView(positions: Record<string, Point>): View {
  const points = Object.values(positions)
  if (!points.length) return { x: -210, y: -105, width: 420, height: 210 }
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (const { x, y } of points) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  const width = Math.max(430, right - left + 160)
  return { x: (left + right - width) / 2 - 12, y: top - 96, width, height: bottom - top + 171 }
}

function edgeGeometry(from: Point, to: Point, loop: boolean, bend: number) {
  if (loop) {
    const { x, y } = from
    return {
      path: `M ${x - 16} ${y - 22} C ${x - 48} ${y - 80}, ${x + 48} ${y - 80}, ${x + 17} ${y - 24}`,
      x, y: y - 65,
    }
  }
  const dx = to.x - from.x
  const dy = to.y - from.y
  const length = Math.hypot(dx, dy) || 1
  const cx = (from.x + to.x) / 2 - dy / length * bend
  const cy = (from.y + to.y) / 2 + dx / length * bend
  const first = Math.hypot(cx - from.x, cy - from.y) || 1
  const last = Math.hypot(cx - to.x, cy - to.y) || 1
  const start = { x: from.x + (cx - from.x) / first * RADIUS, y: from.y + (cy - from.y) / first * RADIUS }
  const end = { x: to.x + (cx - to.x) / last * (RADIUS + 4), y: to.y + (cy - to.y) / last * (RADIUS + 4) }
  return {
    path: `M ${start.x} ${start.y} Q ${cx} ${cy} ${end.x} ${end.y}`,
    x: (start.x + 2 * cx + end.x) / 4,
    y: (start.y + 2 * cy + end.y) / 4,
  }
}

interface Props {
  label: string
  nodes: GraphNode[]
  edges: GraphEdge[]
  dark: boolean
  tone?: 'purple' | 'teal'
  highlight?: Highlight
  onExport?: (message: string) => void
}

export function AutomataGraph({ label, nodes, edges, dark, tone = 'purple', highlight, onExport }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const layout = useMemo(() => autoLayout(nodes), [nodes])
  const [offsets, setOffsets] = useState<Record<string, Point>>({})
  const [viewOverride, setView] = useState<View>()
  const [full, setFull] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ node?: string; point: Point; view: View; offset: Point; scale: number } | null>(null)
  const positions = Object.fromEntries(nodes.map(({ id }) => {
    const offset = Object.hasOwn(offsets, id) ? offsets[id] : { x: 0, y: 0 }
    return [id, { x: layout[id].x + offset.x, y: layout[id].y + offset.y }]
  }))
  const view = viewOverride ?? fitView(layout)
  const base = dark ? '#19182a' : '#fafaff'
  const labelBackground = dark ? '#232238' : '#fff'
  const muted = dark ? '#a7a3be' : '#655e80'
  const ink = dark ? '#f4f1ff' : '#26203b'
  const accent = tone === 'teal' ? (dark ? '#58d6c8' : '#087c75') : (dark ? '#b4a0ff' : '#6044c9')
  const fill = tone === 'teal' ? (dark ? '#17332f' : '#e6f8f5') : (dark ? '#2e2451' : '#f1ecff')
  const green = dark ? '#68dfad' : '#08744d'
  const red = dark ? '#ff9eac' : '#ae344a'
  const pairs = new Set(edges.map(edge => cellKey(edge.from, edge.to)))
  const traversed = new Set(highlight?.traversed.map(edge => cellKey(edge.from, edge.to)))
  const active = highlight?.active
  const zoom = (factor: number) => {
    const width = Math.max(120, Math.min(6000, view.width * factor))
    const height = view.height * width / view.width
    setView({ x: view.x + (view.width - width) / 2, y: view.y + (view.height - height) / 2, width, height })
  }

  function startDrag(event: PointerEvent<SVGElement>, node?: string) {
    if (event.button !== 0) return
    event.stopPropagation()
    const scale = svg.current?.getScreenCTM()?.a
    if (!scale) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      node, scale, view, point: { x: event.clientX, y: event.clientY },
      offset: node !== undefined && Object.hasOwn(offsets, node) ? offsets[node] : { x: 0, y: 0 },
    }
  }

  function moveDrag(event: PointerEvent<SVGSVGElement>) {
    const action = drag.current
    if (!action) return
    const x = (event.clientX - action.point.x) / action.scale
    const y = (event.clientY - action.point.y) / action.scale
    if (action.node !== undefined) {
      setOffsets(previous => ({ ...previous, [action.node!]: { x: action.offset.x + x, y: action.offset.y + y } }))
    } else {
      setView({ ...action.view, x: action.view.x - x, y: action.view.y - y })
    }
  }

  function keys(event: KeyboardEvent<SVGElement>, node?: string) {
    const movement: Record<string, Point> = {
      ArrowLeft: { x: -12, y: 0 }, ArrowRight: { x: 12, y: 0 },
      ArrowUp: { x: 0, y: -12 }, ArrowDown: { x: 0, y: 12 },
    }
    if (!Object.hasOwn(movement, event.key)) return
    event.preventDefault()
    event.stopPropagation()
    const delta = movement[event.key]
    if (node === undefined) setView({ ...view, x: view.x + delta.x, y: view.y + delta.y })
    else setOffsets(previous => {
      const point = Object.hasOwn(previous, node) ? previous[node] : { x: 0, y: 0 }
      return { ...previous, [node]: { x: point.x + delta.x, y: point.y + delta.y } }
    })
  }

  async function fullscreen() {
    if (document.fullscreenElement === frame.current && document.fullscreenElement) {
      await document.exitFullscreen()
      return
    }
    if (full) { setFull(false); return }
    try {
      if (!frame.current?.requestFullscreen) { setFull(true); return }
      await frame.current.requestFullscreen()
    } catch { setFull(true) }
  }

  function exportSVG() {
    if (!svg.current || !nodes.length) return
    const clone = svg.current.cloneNode(true) as SVGSVGElement
    const bounds = fitView(positions)
    clone.setAttribute('viewBox', `${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`)
    clone.setAttribute('width', String(bounds.width))
    clone.setAttribute('height', String(bounds.height))
    clone.querySelector('rect[data-background]')?.setAttribute('x', String(bounds.x))
    clone.querySelector('rect[data-background]')?.setAttribute('y', String(bounds.y))
    clone.querySelector('rect[data-background]')?.setAttribute('width', String(bounds.width))
    clone.querySelector('rect[data-background]')?.setAttribute('height', String(bounds.height))
    downloadFile(`${label.toLowerCase().replaceAll(' ', '-')}.svg`, new Blob(
      [validXmlCharacters(new XMLSerializer().serializeToString(clone))], { type: 'image/svg+xml' },
    ))
    onExport?.(`${label} diagram downloaded.`)
  }

  return (
    <div ref={frame} className={`graph-frame ${full ? 'graph-full' : ''}`}
      onKeyDown={event => { if (event.key === 'Escape') setFull(false) }}>
      <div className="graph-tools" aria-label={`${label} view controls`}>
        <button type="button" title="Zoom in" aria-label={`Zoom in on ${label}`} onClick={() => zoom(0.8)}><Plus size={16} /></button>
        <button type="button" title="Zoom out" aria-label={`Zoom out on ${label}`} onClick={() => zoom(1.25)}><Minus size={16} /></button>
        <button type="button" title="Fit diagram" aria-label={`Fit ${label} diagram`} onClick={() => setView(fitView(positions))}><Focus size={16} /></button>
        <button type="button" title="Reset layout" aria-label={`Reset ${label} layout`} onClick={() => { setOffsets({}); setView(undefined) }}><Expand size={15} /></button>
        <button type="button" title="Toggle fullscreen" aria-label={`Toggle ${label} fullscreen`} onClick={() => void fullscreen()}>{full ? <Minimize size={15} /> : <Maximize size={15} />}</button>
      </div>
      {nodes.length ? (
        <svg ref={svg} xmlns="http://www.w3.org/2000/svg" className="graph-svg"
          viewBox={`${view.x} ${view.y} ${view.width} ${view.height}`}
          aria-label={`${label} state diagram. Arrow keys pan. Focus a state to move it.`} tabIndex={0}
          onPointerDown={event => startDrag(event)} onPointerMove={moveDrag}
          onPointerUp={() => { drag.current = null }} onLostPointerCapture={() => { drag.current = null }}
          onKeyDown={event => keys(event)} fontFamily="ui-monospace, Consolas, monospace">
          <rect data-background="" x={view.x} y={view.y} width={view.width} height={view.height} fill={base} fillOpacity={0.22} />
          <defs>
            {[['normal', muted], ['path', accent]].map(([name, color]) => (
              <marker key={name} id={`${uid}-${name}`} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
                <path d="M0 0 L7 3.5 L0 7 Z" fill={color} />
              </marker>
            ))}
          </defs>
          {edges.map(({ from, to, symbols }) => {
            const key = cellKey(from, to)
            const used = traversed.has(key)
            const current = active?.from === from && active.to === to
            const color = current || used ? accent : muted
            const a = positions[from]
            const b = positions[to]
            if (!a || !b) return null
            const bend = pairs.has(cellKey(to, from)) ? 39 : Math.abs(a.x - b.x) > 190 ? -64 : 0
            const { path, x, y } = edgeGeometry(a, b, from === to, bend)
            const text = limitText(symbols.join(', '), 20)
            const width = Math.max(21, Array.from(text).length * 7 + 10)
            return <g key={key}>
              <title>{`${from} to ${to} on ${symbols.join(', ')}${current ? ' (current)' : used ? ' (traversed)' : ''}`}</title>
              <path d={path} fill="none" stroke={color} strokeWidth={current ? 3 : used ? 2.5 : 1.5}
                markerEnd={`url(#${uid}-${current || used ? 'path' : 'normal'})`} />
              {current && <path key={highlight?.step} className="edge-motion" d={path} fill="none"
                stroke={labelBackground} strokeWidth={1.6} strokeDasharray="5 10" />}
              <rect x={x - width / 2} y={y - 10} width={width} height="20" rx="5" fill={current ? fill : labelBackground} />
              <text x={x} y={y + 0.5} textAnchor="middle" dominantBaseline="middle" fill={color}
                fontWeight={current || used ? 800 : 600} fontSize="11.5">{text}</text>
            </g>
          })}
          {nodes.map(node => {
            const { x, y } = positions[node.id]
            const current = highlight?.current === node.id
            const color = node.status === 'accept' ? green : node.status === 'reject' || node.status === 'mismatch' ? red
              : node.status === 'unexplored' ? muted : accent
            const statusText = node.status === 'accept' ? '✓' : node.status === 'reject' ? '×'
              : node.status === 'mismatch' ? '≠' : node.status === 'visited' ? '=' : node.status === 'unexplored' ? '?' : ''
            return <g key={node.id} transform={`translate(${x} ${y})`} tabIndex={0} role="group"
              aria-label={`State ${node.label}${node.initial ? ', initial' : ''}${node.accepting ? ', accepting' : ''}${current ? ', current' : ''}${node.status ? `, ${node.status}` : ''}`}
              className="graph-node" onPointerDown={event => startDrag(event, node.id)} onKeyDown={event => keys(event, node.id)}>
              <title>{node.label}{node.initial ? ' · initial' : ''}{node.accepting ? ' · accepting' : ''}{current ? ' · current' : ''}</title>
              {node.initial && <path d="M -66 0 H -31" stroke={color} strokeWidth="1.8" markerEnd={`url(#${uid}-path)`} />}
              {current && <circle r="34" fill="none" stroke={color} strokeWidth="1.5" strokeDasharray="3 3" />}
              <circle r={RADIUS} fill={current || node.accepting ? fill : labelBackground} stroke={color}
                strokeWidth={current ? 2.8 : 1.6} strokeDasharray={(node.unexplored || node.status === 'unexplored') ? '4 3' : undefined} />
              {node.accepting && <circle r="22" fill="none" stroke={color} strokeWidth="1.3" />}
              <text y="1" textAnchor="middle" dominantBaseline="middle" fontSize={node.label.length > 5 ? 9.5 : 14}
                fontWeight="700" fill={ink}>{limitText(node.label, 8)}</text>
              {statusText && <g transform="translate(22 -23)">
                <circle r="9" fill={labelBackground} stroke={color} />
                <text y="0.5" textAnchor="middle" dominantBaseline="middle" fontSize="12" fontWeight="800" fill={color}>{statusText}</text>
              </g>}
            </g>
          })}
        </svg>
      ) : <div className="graph-empty">Add states to draw this automaton.</div>}
      {onExport && <button type="button" className="graph-export" disabled={!nodes.length} onClick={exportSVG}>Export SVG</button>}
    </div>
  )
}


