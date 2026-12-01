import { useEffect, useMemo, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, Clock3, Download, FlaskConical, GitCompareArrows, Pause, Play, RotateCcw, X } from 'lucide-react'
import { cellKey, formatWord, traceString } from '../lib/dfa'
import type { Comparison, DFA } from '../lib/dfa'
import type { GraphEdge } from './AutomataGraph'
import { downloadText } from '../lib/download'
import { PageControls } from './PageControls'

const TRACE_PAGE_SIZE = 50

function prepareTrace(dfa: DFA, symbols: string[]) {
  const trace = traceString(dfa, symbols)
  const earliest = new Map<string, { step: number; edge: GraphEdge }>()
  for (const [index, symbol] of symbols.entries()) {
    const from = trace.path[index]
    const to = trace.path[index + 1]
    const key = cellKey(from, to)
    if (!earliest.has(key)) earliest.set(key, { step: index + 1, edge: { from, to, symbols: [symbol] } })
  }
  return { ...trace, earliest }
}

export interface SimulationRun {
  kind: 'witness' | 'custom'
  symbols: string[]
  a: ReturnType<typeof prepareTrace>
  b: ReturnType<typeof prepareTrace>
}

export function makeRun(a: DFA, b: DFA, symbols: string[], kind: SimulationRun['kind']): SimulationRun {
  return { kind, symbols, a: prepareTrace(a, symbols), b: prepareTrace(b, symbols) }
}

export function usePlayback(length: number) {
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const reducedMotion = useReducedMotion()
  useEffect(() => {
    if (!playing || step >= length) return
    const timer = window.setTimeout(() => {
      setStep(step + 1)
      if (step + 1 === length) setPlaying(false)
    }, (reducedMotion ? 1050 : 850) / speed)
    return () => window.clearTimeout(timer)
  }, [length, playing, reducedMotion, speed, step])

  return {
    step, playing, speed, setSpeed,
    reset: () => { setPlaying(false); setStep(0) },
    seek: (next: number) => { setPlaying(false); setStep(Math.min(length, Math.max(0, next))) },
    toggle: () => {
      if (!length) return
      if (!playing && step === length) setStep(0)
      setPlaying(!playing)
    },
  }
}

type Playback = ReturnType<typeof usePlayback>

export function highlightPath(run: SimulationRun | null, side: 'a' | 'b', step: number) {
  if (!run) return undefined
  const { path, earliest } = run[side]
  const traversed: GraphEdge[] = []
  for (const entry of earliest.values()) {
    if (entry.step > step) break
    traversed.push(entry.edge)
  }
  const active = step > 0 ? { from: path[step - 1], to: path[step], symbols: [run.symbols[step - 1]] } : undefined
  return { current: path[step], active, traversed, step }
}

export function Outcome({ accepted }: { accepted: boolean }) {
  return <span className={`outcome ${accepted ? 'accept' : 'reject'}`}>
    {accepted ? <Check size={14} /> : <X size={14} />}{accepted ? 'Accepted' : 'Rejected'}
  </span>
}

export function ResultPanel({ result, alphabet, witnessRun, notify }: {
  result: Comparison | null
  alphabet: string[]
  witnessRun: SimulationRun | null
  notify: (message: string) => void
}) {
  const reduce = useReducedMotion()
  if (!result) return <div className="panel blank-panel">
    <span className="blank-icon"><GitCompareArrows size={23} /></span>
    <div><h3>Ready to compare</h3><p>Run the equivalence check to see the result and any distinguishing string.</p></div>
  </div>
  const word = result.witness === null ? null : formatWord(result.witness, alphabet)
  const time = `${result.duration.toFixed(3)} ms`
  const heading = result.equivalent ? 'Both DFAs are equivalent.' : 'The DFAs are not equivalent.'
  function report() {
    const lines = [
      'Automata Equivalence Checker', '', heading,
      `Reachable state pairs explored: ${result!.explored}`, `BFS execution time: ${time}`,
    ]
    if (witnessRun) {
      lines.push(`Shortest distinguishing string: ${word}`, `Length in symbols: ${witnessRun.symbols.length}`)
      for (const side of ['a', 'b'] as const) {
        const { accepted, path } = witnessRun[side]
        lines.push(`DFA ${side.toUpperCase()}: ${accepted ? 'Accepted' : 'Rejected'}`, `Path: ${path.join(' → ')}`)
      }
    }
    downloadText('equivalence-report.txt', lines.join('\n') + '\n')
    notify('Comparison report downloaded.')
  }
  return <motion.div initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
    className={`panel result-panel ${result.equivalent ? 'positive' : 'different'}`} aria-live="polite">
    <div className="result-top">
      <div className="result-title"><span className="blank-icon">{result.equivalent ? <Check size={22} /> : <GitCompareArrows size={22} />}</span>
        <div><h3>{heading}</h3>
          <p>{result.equivalent ? 'Both automata recognize the same language.' : 'The shortest witness is accepted by one DFA and rejected by the other.'}</p></div>
      </div>
      <button type="button" className="small-btn" onClick={report}><Download size={15} /> Export report</button>
    </div>
    {witnessRun && <div className="result-witness">
      <div><span className="data-label">Shortest distinguishing string</span><code className="witness-word">{word}</code>
        <span className="subtle">{witnessRun.symbols.length} {witnessRun.symbols.length === 1 ? 'symbol' : 'symbols'}{!witnessRun.symbols.length && ' · Empty string'}</span></div>
      <div><span className="data-label">DFA A</span><Outcome accepted={witnessRun.a.accepted} /></div>
      <div><span className="data-label">DFA B</span><Outcome accepted={witnessRun.b.accepted} /></div>
    </div>}
    <div className="result-metrics"><span><GitCompareArrows size={15} /> {result.explored} state {result.explored === 1 ? 'pair' : 'pairs'} explored</span><span><Clock3 size={15} /> {time}</span></div>
  </motion.div>
}

export function SimulationControls({ playback, length }: { playback: Playback; length: number }) {
  const { step, playing, speed, seek, setSpeed, toggle, reset } = playback
  return <div className="simulation-controls">
    <div className="transport">
      <button type="button" className="icon-btn" title="Restart" aria-label="Restart simulation" disabled={step === 0 && !playing} onClick={reset}><RotateCcw size={17} /></button>
      <button type="button" className="icon-btn" title="Previous step" aria-label="Previous simulation step" disabled={step === 0} onClick={() => seek(step - 1)}><ChevronLeft size={20} /></button>
      <button type="button" className="primary play" disabled={!length} onClick={toggle}>
        {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? 'Pause' : 'Play'}
      </button>
      <button type="button" className="icon-btn" title="Next step" aria-label="Next simulation step" disabled={step >= length} onClick={() => seek(step + 1)}><ChevronRight size={20} /></button>
    </div>
    <div className="step-slider">
      <label htmlFor="step-progress">Step {step} / {length}</label>
      <input id="step-progress" type="range" min={0} max={Math.max(1, length)} value={step}
        disabled={!length} onChange={event => seek(event.target.valueAsNumber)} />
    </div>
    <div className="speed-slider">
      <label htmlFor="simulation-speed">Speed {speed}×</label>
      <input id="simulation-speed" type="range" min={0.25} max={3} step={0.25} value={speed}
        onChange={event => setSpeed(event.target.valueAsNumber)} />
    </div>
  </div>
}

export function SimulationTimeline({ run, playback, a, b, onGraph }: {
  run: SimulationRun | null; playback: Playback; a: DFA; b: DFA; onGraph: () => void
}) {
  const { step, seek } = playback
  const acceptingA = useMemo(() => new Set(a.accepting), [a.accepting])
  const acceptingB = useMemo(() => new Set(b.accepting), [b.accepting])
  if (!run) return <div className="panel blank-panel">
    <span className="blank-icon"><FlaskConical size={22} /></span>
    <div><h3>No active trace</h3><p>Compare the DFAs or test an input to prepare a synchronized simulation.</p></div>
  </div>
  const length = run.symbols.length
  const finished = step === length
  const pageCount = Math.ceil((length + 1) / TRACE_PAGE_SIZE)
  const page = Math.floor(step / TRACE_PAGE_SIZE)
  const firstRow = page * TRACE_PAGE_SIZE
  const endRow = Math.min(length + 1, firstRow + TRACE_PAGE_SIZE)
  const firstToken = Math.max(0, firstRow - 1)
  return <div className="panel trace-panel">
    <div className="panel-header">
      <div><h3>{run.kind === 'witness' ? 'Shortest witness trace' : 'Custom input trace'}</h3>
        <p>{run.a.accepted !== run.b.accepted ? 'This input distinguishes the two DFAs.' : 'Both DFAs have the same outcome on this input.'}</p></div>
      <button type="button" className="small-btn" onClick={onGraph}>View diagrams</button>
    </div>
    <div className="trace-body">
      <div className="timeline-tokens" aria-label="Input tokens">
        {!length && <code className="timeline-token current" title="Empty string">ε</code>}
        {run.symbols.slice(firstToken, endRow - 1).map((symbol, index) => {
          const tokenStep = firstToken + index + 1
          return <button type="button" key={tokenStep}
            className={`timeline-token ${tokenStep === step ? 'current' : tokenStep < step ? 'processed' : ''}`}
            aria-current={tokenStep === step ? 'step' : undefined} aria-label={`Step ${tokenStep}, symbol ${symbol}`}
            onClick={() => seek(tokenStep)}>{symbol}</button>
        })}
      </div>
      <SimulationControls playback={playback} length={length} />
      <div className="trace-readout" aria-live="polite">
        <span>Current pair <code>({run.a.path[step]}, {run.b.path[step]})</code></span>
        <span>Processed <code>{formatWord(run.symbols.slice(0, step), a.alphabet)}</code></span>
        {finished && <span className="subtle">Final outcome</span>}
      </div>
      <div className="traversal-grid">
        {(['a', 'b'] as const).map(side => <div className="traversal" key={side}>
          <div><strong>DFA {side.toUpperCase()}</strong><Outcome accepted={run[side].accepted} /></div>
          <code>{firstRow > 0 && '… → '}{run[side].path.slice(firstRow, endRow).join(' → ')}{endRow <= length && ' → …'}</code>
        </div>)}
      </div>
      <div className="table-scroll trace-table"><table aria-label="Simulation trace">
        <thead><tr><th scope="col">Step</th><th scope="col">Symbol</th><th scope="col">DFA A state</th><th scope="col">DFA B state</th><th scope="col">A accepting?</th><th scope="col">B accepting?</th></tr></thead>
        <tbody>{run.a.path.slice(firstRow, endRow).map((state, offset) => {
          const index = firstRow + offset
          return <tr key={index} className={step === index ? 'current-row' : undefined}>
            <td><button type="button" className="trace-step" aria-label={`Go to step ${index}`} aria-current={step === index ? 'step' : undefined} onClick={() => seek(index)}>{index}</button></td>
            <td><code>{index ? run.symbols[index - 1] : 'ε'}</code></td><td><code>{state}</code></td><td><code>{run.b.path[index]}</code></td>
            <td>{acceptingA.has(state) ? 'Yes' : 'No'}</td><td>{acceptingB.has(run.b.path[index]) ? 'Yes' : 'No'}</td>
          </tr>
        })}</tbody>
      </table></div>
      <PageControls label="Trace" page={page} pageCount={pageCount} onChange={next => seek(next * TRACE_PAGE_SIZE)} />
    </div>
  </div>
}
