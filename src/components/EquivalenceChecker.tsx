import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import {
  BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, FlaskConical, GitCompareArrows,
  Moon, Network, Pause, Play, SlidersHorizontal, Sun, Workflow, X, Zap,
} from 'lucide-react'
import { AutomataGraph, dfaGraph } from './AutomataGraph'
import type { Highlight } from './AutomataGraph'
import { DFAEditor } from './DFAEditor'
import { ProductAutomaton } from './ProductAutomaton'
import { highlightPath, makeRun, Outcome, ResultPanel, SimulationTimeline, usePlayback } from './Simulation'
import type { SimulationRun } from './Simulation'
import { AlgorithmExplanation } from './AlgorithmExplanation'
import { checkEquivalence, decodeDFA, formatWord, parseSymbols, sameAlphabet, validate, validationMessages } from '../lib/dfa'
import type { Comparison, DFA } from '../lib/dfa'
import { examples } from '../lib/examples'

const STORAGE = 'automata-equivalence-workspace-v1'
const sections = [
  { id: 'visualization', text: 'Visualization', icon: Network },
  { id: 'configuration', text: 'Configuration', icon: SlidersHorizontal },
  { id: 'analysis', text: 'Analysis', icon: GitCompareArrows },
  { id: 'simulation', text: 'Simulation', icon: Play },
] as const

function load() {
  const fallback = { a: examples[0].a, b: examples[0].b, preset: 0, edited: false, dark: false }
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE) ?? 'null')
    if (stored) return {
      a: decodeDFA(stored.a), b: decodeDFA(stored.b),
      preset: Number.isInteger(stored.preset) && examples[stored.preset] ? stored.preset as number : 0,
      edited: Boolean(stored.edited), dark: Boolean(stored.dark),
    }
  } catch { /* Recover from unavailable storage or invalid saved data. */ }
  return fallback
}

function scrollTo(id: string, focus = false) {
  const target = document.getElementById(id)
  if (focus) target?.focus({ preventScroll: true })
  target?.scrollIntoView({ block: 'start' })
}

function SectionHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="section-heading">
    <div><h2>{title}</h2><p>{description}</p></div>
    {action}
  </div>
}

function HeroArt() {
  return <svg className="hero-art" viewBox="0 0 480 258" aria-hidden="true">
    <defs>
      <linearGradient id="hero-line" x2="1" y2="1"><stop stopColor="#a286ff" /><stop offset="1" stopColor="#52d9cf" /></linearGradient>
      <radialGradient id="hero-glow"><stop stopColor="#8d63ff" stopOpacity=".37" /><stop offset="1" stopColor="#8d63ff" stopOpacity="0" /></radialGradient>
      <marker id="hero-arrow" markerWidth="8" markerHeight="8" refX="6.5" refY="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#b7a2ff" /></marker>
    </defs>
    <ellipse cx="275" cy="130" rx="192" ry="127" fill="url(#hero-glow)" />
    <g fill="none" stroke="#a88cff" strokeOpacity=".21">
      <ellipse cx="280" cy="130" rx="163" ry="97" transform="rotate(-17 280 130)" />
      <ellipse cx="280" cy="130" rx="193" ry="119" transform="rotate(-17 280 130)" strokeDasharray="3 7" />
      <path d="M76 131h360M283 19v221M116 42l308 162" strokeDasharray="3 7" />
    </g>
    <g fill="#b9a6ff"><circle cx="160" cy="61" r="3" /><circle cx="405" cy="54" r="3" /><circle cx="402" cy="184" r="3" /><circle cx="156" cy="206" r="2.5" /></g>
    <g fill="none" strokeWidth="2" stroke="url(#hero-line)" markerEnd="url(#hero-arrow)">
      <path d="M82 129h36" /><path d="M183 109Q209 69 240 75" /><path d="M185 147Q226 193 283 173" />
      <path d="M290 105Q310 124 315 131" /><path d="M329 126C388 107 392 166 351 170" />
    </g>
    <g fill="#29204d" stroke="#b099ff" strokeWidth="2">
      <circle cx="155" cy="130" r="33" /><circle cx="267" cy="83" r="26" /><circle cx="320" cy="160" r="32" stroke="#72dfd0" />
      <circle cx="320" cy="160" r="25" stroke="#72dfd0" />
    </g>
    <g fill="#f2ebff" fontFamily="Consolas, monospace" fontSize="16" textAnchor="middle" fontWeight="700">
      <text x="155" y="135">q₀</text><text x="267" y="89">q₁</text><text x="320" y="165">q₂</text>
    </g>
    <g fill="#c8b8fb" fontFamily="Consolas, monospace" fontSize="13" textAnchor="middle">
      <text x="213" y="83">0</text><text x="218" y="176">1</text><text x="310" y="111">1</text><text x="390" y="141">0, 1</text>
    </g>
  </svg>
}

function ExampleSelector({ value, onChange }: { value: number; onChange: (index: number) => void }) {
  return <label className="example-select">
    <BookOpen size={17} aria-hidden="true" />
    <span className="sr-only">Load an example</span>
    <select value={value} onChange={event => onChange(Number(event.target.value))}>
      <option value={-1} disabled>Load an example</option>
      {examples.map((example, index) => <option value={index} key={example.name}>{example.name}</option>)}
    </select>
    <ChevronDown size={16} aria-hidden="true" />
  </label>
}

function HelpDialog({ dialog }: { dialog: React.RefObject<HTMLDialogElement | null> }) {
  return <dialog ref={dialog} className="help-dialog" aria-labelledby="help-title"
    onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close() }}>
    <div className="help-content">
      <div className="result-top"><h2 id="help-title">Using the checker</h2>
        <button type="button" aria-label="Close help" className="icon-btn" onClick={() => dialog.current?.close()}><X size={20} /></button>
      </div>
      <ol>
        <li>Load an example or edit both DFAs in Configuration. Use the same alphabet and fill each transition cell.</li>
        <li>Select Check equivalence. Analysis shows the result, the shortest witness if one exists, and the product search.</li>
        <li>Play or step through the result in Visualization or Simulation. Drag the background to pan and drag states to move them. Arrow keys work when the diagram or a state has focus.</li>
        <li>Use the custom input under Simulation to try your own symbols. Enter ε for the empty string. Use a JSON array for tokens that include commas or spaces, or for a literal ε token.</li>
      </ol>
      <button type="button" className="primary" onClick={() => { dialog.current?.close(); scrollTo('algorithm', true) }}><BookOpen size={17} /> Read the algorithm</button>
    </div>
  </dialog>
}

function GraphCard({ label, dfa, dark, tone, highlight, accepted, notify }: {
  label: string; dfa: DFA; dark: boolean; tone: 'purple' | 'teal'; highlight?: Highlight
  accepted?: boolean; notify: (message: string) => void
}) {
  const graph = useMemo(() => dfaGraph(dfa), [dfa])
  const current = highlight?.current
  const nodes = accepted === undefined ? graph.nodes : graph.nodes.map(node =>
    node.id === current ? { ...node, status: accepted ? 'accept' as const : 'reject' as const } : node,
  )
  return <article className="panel graph-card">
    <div className="panel-header">
      <div className="machine-heading"><span className={`machine-letter ${tone}`}>{label.slice(-1)}</span>
        <div><h3>{label}</h3><p>{dfa.states.length} {dfa.states.length === 1 ? 'state' : 'states'} · {dfa.alphabet.length} {dfa.alphabet.length === 1 ? 'symbol' : 'symbols'}</p></div>
      </div>
      {accepted !== undefined && <Outcome accepted={accepted} />}
    </div>
    <AutomataGraph key={JSON.stringify(dfa.states)} label={label} nodes={nodes} edges={graph.edges}
      dark={dark} tone={tone} highlight={highlight} onExport={notify} />
  </article>
}

export function EquivalenceChecker() {
  const [saved] = useState(load)
  const [a, setA] = useState(saved.a)
  const [b, setB] = useState(saved.b)
  const [preset, setPreset] = useState(saved.preset)
  const [exampleRevision, setExampleRevision] = useState(0)
  const [comparisonRevision, setComparisonRevision] = useState(0)
  const [edited, setEdited] = useState(saved.edited)
  const [dark, setDark] = useState(saved.dark)
  const [result, setResult] = useState<Comparison | null>(null)
  const [witnessRun, setWitnessRun] = useState<SimulationRun | null>(null)
  const [run, setRun] = useState<SimulationRun | null>(null)
  const [validationError, setValidationError] = useState('')
  const [custom, setCustom] = useState('')
  const [customError, setCustomError] = useState('')
  const [tab, setTab] = useState<string>('visualization')
  const [toast, setToast] = useState<{ message: string }>()
  const [storageError, setStorageError] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const playback = usePlayback(run?.symbols.length ?? 0)
  const errorsA = useMemo(() => validate(a), [a])
  const errorsB = useMemo(() => validate(b), [b])
  const mismatch = !sameAlphabet(a, b)
  const length = run?.symbols.length ?? 0
  const finished = !!run && length === playback.step
  const highlightA = useMemo(() => highlightPath(run, 'a', playback.step), [run, playback.step])
  const highlightB = useMemo(() => highlightPath(run, 'b', playback.step), [run, playback.step])

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE, JSON.stringify({ a, b, preset, edited, dark }))
      setStorageError(false)
    } catch { setStorageError(true) }
  }, [a, b, preset, edited, dark])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#141322' : '#f7f7fc')
  }, [dark])

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(undefined), 3500)
    return () => window.clearTimeout(timeout)
  }, [toast])

  function notify(message: string) { setToast({ message }) }
  function navigate(id: string, focus = true) { setTab(id); scrollTo(id, focus) }
  function invalidate() {
    setResult(null); setWitnessRun(null); setRun(null)
    setValidationError(''); setCustomError(''); playback.reset()
  }

  function update(side: 'a' | 'b', dfa: DFA) {
    if (side === 'a') setA(dfa)
    else setB(dfa)
    setEdited(true)
    invalidate()
  }

  function chooseExample(index: number) {
    const example = examples[index]
    if (!example) return
    setExampleRevision(revision => revision + 1)
    setPreset(index); setEdited(false); setA(example.a); setB(example.b); setCustom('')
    invalidate()
    notify('Example loaded.')
  }

  function configurationIssue() {
    if (validationMessages(errorsA).length || validationMessages(errorsB).length) return 'Fix the highlighted fields before running either DFA.'
    if (mismatch) return 'Use the same input alphabet for both DFAs.'
    return ''
  }

  function compare() {
    const issue = configurationIssue()
    if (issue) {
      setValidationError(issue)
      navigate('configuration')
      return
    }
    const next = checkEquivalence(a, b)
    const nextRun = next.witness === null ? null : makeRun(a, b, next.witness, 'witness')
    setComparisonRevision(revision => revision + 1)
    setResult(next); setWitnessRun(nextRun); setRun(nextRun)
    setValidationError(''); setCustomError(''); playback.reset()
    navigate('analysis')
  }

  function testInput(event?: FormEvent) {
    event?.preventDefault()
    const issue = configurationIssue()
    if (issue) { setCustomError(issue); return }
    try {
      const symbols = event ? parseSymbols(custom, a.alphabet) : []
      setRun(makeRun(a, b, symbols, 'custom'))
      setCustomError('')
      playback.reset()
      if (!event) setCustom('')
      notify('Custom trace ready.')
    } catch (error) { setCustomError((error as Error).message) }
  }

  return <>
    <a className="skip-link" href="#visualization">Skip to workspace</a>
    <header className="topbar"><div className="topbar-inner">
      <a className="brand" href="#top" onClick={() => setTab('visualization')}>
        <span className="brand-icon"><Workflow size={22} /></span><span>Automata <strong>Equivalence Checker</strong></span>
      </a>
      <div className="top-actions">
        <a className="header-link" href="#algorithm" onClick={() => setTab('algorithm')}><BookOpen size={17} /> Algorithm</a>
        <span className="header-divider" />
        <button type="button" className="icon-btn header-icon" title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setDark(!dark)}>{dark ? <Sun size={19} /> : <Moon size={19} />}</button>
        <button type="button" className="icon-btn header-icon" aria-label="Help" title="Help" onClick={() => dialog.current?.showModal()}><CircleHelp size={20} /></button>
      </div>
    </div></header>
    <main id="top" className="workspace">
      <section className="hero" aria-labelledby="page-title">
        <HeroArt />
        <div className="hero-content">
          <h1 id="page-title">Automata Equivalence<br /><span>Checker</span></h1>
          <p>Compare two deterministic finite automata and trace the shortest input that tells their languages apart.</p>
          <div className="hero-actions">
            <button type="button" className="primary hero-primary" onClick={compare}><Zap size={18} /> Check equivalence</button>
            <ExampleSelector value={edited ? -1 : preset} onChange={chooseExample} />
          </div>
        </div>
      </section>
      <nav className="workspace-nav" aria-label="Workspace">
        {sections.map(({ id, text, icon: Icon }) => <a href={`#${id}`} className={tab === id ? 'selected' : undefined}
          aria-current={tab === id ? 'location' : undefined} key={id} onClick={event => { event.preventDefault(); navigate(id) }}>
          <Icon size={17} />{text}
        </a>)}
        <span className="save-status" title={storageError ? 'Browser storage is unavailable' : 'Your DFA configurations are saved in this browser'}>
          {storageError ? <X size={15} /> : <Check size={15} />} {storageError ? 'Storage unavailable' : 'Saved locally'}</span>
      </nav>

      <section className="workspace-section" id="visualization" tabIndex={-1}>
        <SectionHeading title="Automata visualization" description="Drag states to rearrange the diagrams, or drag the canvas to pan." />
        {run && <div className="panel graph-playback">
          <div className="transport">
            <button type="button" className="small-btn" disabled={!length} onClick={playback.toggle}>
              {playback.playing ? <Pause size={15} /> : <Play size={15} />}{playback.playing ? 'Pause' : 'Play'} trace
            </button>
            <button type="button" className="icon-btn" aria-label="Previous diagram step" disabled={!playback.step}
              onClick={() => playback.seek(playback.step - 1)}><ChevronLeft size={18} /></button>
            <button type="button" className="icon-btn" aria-label="Next diagram step" disabled={finished}
              onClick={() => playback.seek(playback.step + 1)}><ChevronRight size={18} /></button>
          </div>
          <span aria-live="polite">Step {playback.step} / {length} · Processed <code>{formatWord(run.symbols.slice(0, playback.step), a.alphabet)}</code>
            {playback.step > 0 && <> · Symbol <code>{run.symbols[playback.step - 1]}</code></>}</span>
        </div>}
        <div className="columns">
          <GraphCard label="DFA A" dfa={a} tone="purple" dark={dark} highlight={highlightA} accepted={finished ? run?.a.accepted : undefined} notify={notify} />
          <GraphCard label="DFA B" dfa={b} tone="teal" dark={dark} highlight={highlightB} accepted={finished ? run?.b.accepted : undefined} notify={notify} />
        </div>
        <ul className="graph-legend">
          <li><span>→</span> Initial state</li><li><span className="legend-ring" /> Accepting state</li>
          <li><span className="legend-dashed" /> Current state</li><li><span className="legend-route" /> Traversed transition</li>
        </ul>
      </section>

      <section className="workspace-section" id="configuration" tabIndex={-1}>
        <SectionHeading title="DFA configuration" description="Set the alphabet, states, and transitions for each automaton." />
        {validationError && <p className="validation-banner" role="alert">{validationError}</p>}
        <div className="columns">
          <DFAEditor key={`a-${exampleRevision}`} label="DFA A" tone="purple" dfa={a} errors={errorsA} mismatch={mismatch}
            onChange={next => update('a', next)} onReset={() => { update('a', examples[preset].a); notify('DFA A reset.') }} notify={notify} />
          <DFAEditor key={`b-${exampleRevision}`} label="DFA B" tone="teal" dfa={b} errors={errorsB} mismatch={mismatch}
            onChange={next => update('b', next)} onReset={() => { update('b', examples[preset].b); notify('DFA B reset.') }} notify={notify} />
        </div>
      </section>

      <section className="workspace-section" id="analysis" tabIndex={-1}>
        <SectionHeading title="Equivalence analysis" description="Explore the reachable state pairs using breadth-first search."
          action={<button type="button" className="small-btn" onClick={compare}><Zap size={16} /> Check equivalence</button>} />
        <ResultPanel result={result} alphabet={a.alphabet} witnessRun={witnessRun} notify={notify} />
        {witnessRun && <div className="after-result">
          <button type="button" className="primary" onClick={() => { setRun(witnessRun); playback.reset(); navigate('visualization') }}>
            <Play size={16} /> Trace witness on diagrams
          </button>
        </div>}
        {result && <ProductAutomaton key={comparisonRevision} a={a} b={b} result={result} dark={dark} />}
      </section>

      <section className="workspace-section" id="simulation" tabIndex={-1}>
        <SectionHeading title="Step-by-step simulation" description="Follow both DFAs on the same input, one symbol at a time." />
        <div className="panel custom-panel">
          <div className="machine-heading"><span className="blank-icon"><FlaskConical size={20} /></span>
            <div><h3>Test a custom string</h3><p>Use contiguous characters for a single-character alphabet. Separate longer symbols with spaces or commas.</p></div>
          </div>
          <form className="inline-form custom-form" onSubmit={testInput}>
            <label className="sr-only" htmlFor="custom-input">Custom input string</label>
            <input id="custom-input" value={custom} onChange={event => { setCustom(event.target.value); setCustomError('') }}
              placeholder="Enter a string or token list" aria-invalid={!!customError} aria-describedby={customError ? 'custom-error' : undefined} />
            <button type="submit" className="small-btn">Test input</button>
            <button type="button" className="small-btn" onClick={() => testInput()}>Test ε</button>
          </form>
          {customError && <p className="field-error" id="custom-error" role="alert">{customError}</p>}
        </div>
        <SimulationTimeline run={run} playback={playback} a={a} b={b} onGraph={() => navigate('visualization')} />
      </section>

      <section className="workspace-section" id="algorithm" tabIndex={-1}>
        <SectionHeading title="Algorithm explanation" description="How the product automaton turns language equivalence into a graph search." />
        <AlgorithmExplanation />
      </section>
      <footer><Workflow size={17} /> Automata Equivalence Checker</footer>
    </main>
    <HelpDialog dialog={dialog} />
    <div className={toast ? 'toast' : 'sr-only'} role="status">
      {toast && <><Check size={17} />{toast.message}<button type="button" className="icon-btn" aria-label="Dismiss notification" onClick={() => setToast(undefined)}><X size={16} /></button></>}
    </div>
  </>
}
