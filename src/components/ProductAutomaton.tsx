import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Network, Pause, Play, RotateCcw } from 'lucide-react'
import { cellKey, transition } from '../lib/dfa'
import type { Comparison, DFA, Pair } from '../lib/dfa'
import { AutomataGraph } from './AutomataGraph'
import type { GraphEdge, GraphNode } from './AutomataGraph'

const NODE_LIMIT = 25
const EDGE_LIMIT = 80
const SYMBOL_LIMIT = 24
const PAGE_SIZE = 20
const pairId = (pair: Pair) => cellKey(...pair)
const pairLabel = (pair: Pair) => `(${pair.join(', ')})`

export function ProductAutomaton({ a, b, result, dark }: { a: DFA; b: DFA; result: Comparison; dark: boolean }) {
  const [open, setOpen] = useState(false)
  return <details className="panel product-panel" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><Network size={19} /><span>Product automaton</span><ChevronDown className="disclosure" size={18} /></summary>
    {open && <ProductSearch a={a} b={b} result={result} dark={dark} />}
  </details>
}

function ProductSearch({ a, b, result, dark }: { a: DFA; b: DFA; result: Comparison; dark: boolean }) {
  const [cursor, setCursor] = useState(result.explored)
  const [playing, setPlaying] = useState(false)
  const [manualPage, setManualPage] = useState<number>()
  const pageCount = Math.ceil(result.explored / PAGE_SIZE)
  const page = manualPage ?? Math.floor(Math.max(0, cursor - 1) / PAGE_SIZE)
  const visibleEntries = result.entries.slice(page * PAGE_SIZE, Math.min((page + 1) * PAGE_SIZE, result.explored))
  const graph = useMemo(() => {
    const selected = new Map<string, Pair>()
    const select = (pair: Pair) => { if (selected.size < NODE_LIMIT) selected.set(pairId(pair), pair) }
    select(result.entries[0].pair)
    for (const index of result.witnessIndices.slice(1, NODE_LIMIT)) select(result.entries[index].pair)
    for (let index = 1; index < result.entries.length && selected.size < NODE_LIMIT; index++) {
      select(result.entries[index].pair)
    }
    for (const stateA of a.states) {
      if (selected.size >= NODE_LIMIT) break
      for (const stateB of b.states) {
        if (selected.size >= NODE_LIMIT) break
        select([stateA, stateB])
      }
    }
    const selectedIndices = new Map<string, number>()
    for (const [index, entry] of result.entries.entries()) {
      const id = pairId(entry.pair)
      if (selected.has(id)) selectedIndices.set(id, index)
      if (selectedIndices.size === selected.size) break
    }
    const acceptingA = new Set(a.accepting)
    const acceptingB = new Set(b.accepting)
    const alphabet = [...a.alphabet].sort().slice(0, SYMBOL_LIMIT)
    const edges = new Map<string, GraphEdge>()
    function addEdge(from: string, to: string, symbol: string) {
      if (!selected.has(from) || !selected.has(to)) return
      const key = cellKey(from, to)
      const saved = edges.get(key)
      if (saved) {
        if (!saved.symbols.includes(symbol)) saved.symbols.push(symbol)
      } else if (edges.size < EDGE_LIMIT) edges.set(key, { from, to, symbols: [symbol] })
    }
    for (const index of result.witnessIndices.slice(1, NODE_LIMIT)) {
      const entry = result.entries[index]
      addEdge(pairId(result.entries[entry.parent].pair), pairId(entry.pair), entry.symbol!)
    }
    for (const [from, pair] of selected) {
      for (const symbol of alphabet) {
        const next: Pair = [transition(a, pair[0], symbol)!, transition(b, pair[1], symbol)!]
        addEdge(from, pairId(next), symbol)
      }
    }
    return {
      nodes: [...selected].map(([id, pair]) => ({
        id, label: pairLabel(pair), initial: id === pairId(result.entries[0].pair),
        index: selectedIndices.get(id), mismatch: acceptingA.has(pair[0]) !== acceptingB.has(pair[1]),
      })), edges: [...edges.values()],
    }
  }, [a, b, result])

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      setCursor(cursor + 1)
      if (cursor + 1 >= result.explored) setPlaying(false)
    }, 460)
    return () => window.clearTimeout(timer)
  }, [cursor, playing, result.explored])

  const nodes: GraphNode[] = graph.nodes.map(({ index, mismatch, ...node }) => ({
    ...node, status: mismatch ? 'mismatch' : 'visited', unexplored: index === undefined || index >= cursor,
  }))
  const current = cursor > 0 ? result.entries[cursor - 1] : undefined
  const traversed: GraphEdge[] = cursor === result.explored
    ? result.witnessIndices.slice(1, NODE_LIMIT).map(index => {
      const entry = result.entries[index]
      return { from: pairId(result.entries[entry.parent].pair), to: pairId(entry.pair), symbols: [entry.symbol!] }
    }) : []
  const active = current && current.parent >= 0
    ? { from: pairId(result.entries[current.parent].pair), to: pairId(current.pair), symbols: [current.symbol!] }
    : undefined
  const total = a.states.length * b.states.length
  const limited = total > NODE_LIMIT || a.alphabet.length > SYMBOL_LIMIT || graph.edges.length >= EDGE_LIMIT

  return <div className="product-content">
    <div className="product-controls">
      <div className="transport">
        <button type="button" className="small-btn" onClick={() => {
          setManualPage(undefined)
          if (!playing && cursor === result.explored) setCursor(0)
          setPlaying(!playing)
        }}>{playing ? <Pause size={15} /> : <Play size={15} />}{playing ? 'Pause search' : 'Animate search'}</button>
        <button type="button" className="icon-btn" title="Reset search" aria-label="Reset BFS playback" onClick={() => {
          setCursor(0); setPlaying(false); setManualPage(undefined)
        }}><RotateCcw size={16} /></button>
      </div>
      <span className="subtle">{cursor} / {result.explored} pairs checked</span>
    </div>
    <input type="range" min={0} max={result.explored} value={cursor} aria-label="BFS exploration position" onChange={event => {
      setCursor(event.target.valueAsNumber); setPlaying(false); setManualPage(undefined)
    }} />
    <AutomataGraph label="Product automaton" nodes={nodes} edges={graph.edges} dark={dark}
      highlight={{ current: current && pairId(current.pair), active, traversed, step: cursor }} />
    <ul className="graph-legend product-legend">
      <li><span>→</span> Initial pair</li><li><span>=</span> Acceptance matches</li><li><span>≠</span> Acceptance differs</li>
      <li><span className="legend-dashed" /> Unexplored</li><li><span className="legend-route" /> Witness path</li>
    </ul>
    {limited && <p className="subtle">The diagram shows a subset of the product graph. The BFS result and exploration log cover the complete search.</p>}
    <div className="log-header"><h4>BFS exploration log</h4>
      {pageCount > 1 && <div className="transport">
        <button type="button" className="icon-btn" disabled={!page} aria-label="Previous BFS log page" onClick={() => setManualPage(page - 1)}><ChevronLeft size={17} /></button>
        <span className="subtle">{page + 1} / {pageCount}</span>
        <button type="button" className="icon-btn" disabled={page + 1 === pageCount} aria-label="Next BFS log page" onClick={() => setManualPage(page + 1)}><ChevronRight size={17} /></button>
      </div>}
    </div>
    <div className="table-scroll"><table aria-label="BFS exploration log">
      <thead><tr><th scope="col">Order</th><th scope="col">State pair</th><th scope="col">From</th><th scope="col">Symbol</th><th scope="col">Acceptance</th></tr></thead>
      <tbody>{visibleEntries.map((entry, index) => {
        const order = page * PAGE_SIZE + index + 1
        return <tr key={order} className={order === cursor ? 'current-row' : undefined}>
          <td><button type="button" className="trace-step" aria-label={`Seek to BFS pair ${order}`} onClick={() => {
            setCursor(order); setPlaying(false)
          }}>{order}</button></td>
          <td><code>{pairLabel(entry.pair)}</code></td>
          <td><code>{entry.parent < 0 ? 'Initial' : pairLabel(result.entries[entry.parent].pair)}</code></td>
          <td><code>{entry.symbol ?? 'ε'}</code></td>
          <td>{order <= cursor ? (entry.mismatch ? 'Different' : 'Matches') : 'Pending'}</td>
        </tr>
      })}</tbody>
    </table></div>
  </div>
}
