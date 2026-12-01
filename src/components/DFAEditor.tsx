import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { CircleAlert, Download, Plus, RotateCcw, Trash2, Upload, X } from 'lucide-react'
import { decodeDFA, emptyDFA, transition, validationMessages } from '../lib/dfa'
import type { DFA, Validation } from '../lib/dfa'
import { downloadText } from '../lib/download'
import { PageControls } from './PageControls'

const STATES_PER_PAGE = 25
const TRANSITION_OPTION_BUDGET = 8000

function updateState(dfa: DFA, original: string, replacement: string | null): DFA {
  const states = dfa.states.flatMap(state => state !== original ? [state] : replacement === null ? [] : [replacement])
  const transitions = Object.fromEntries(Object.entries(dfa.transitions).flatMap(([state, cells]) => {
    if (state === original && replacement === null) return []
    const row = Object.entries(cells).flatMap(([symbol, destination]) => {
      if (destination === original && replacement === null) return []
      return [[symbol, destination === original ? replacement : destination]]
    })
    return [[state === original ? replacement : state, Object.fromEntries(row)]]
  }))
  return {
    ...dfa, states, transitions, initial: dfa.initial === original ? replacement : dfa.initial,
    accepting: dfa.accepting.flatMap(state => state !== original ? [state] : replacement === null ? [] : [replacement]),
  }
}

interface TableProps {
  dfa: DFA
  onChange: (dfa: DFA) => void
  label: string
}

export function TransitionTable({ dfa, onChange, label }: TableProps) {
  const [requestedStatePage, setStatePage] = useState(0)
  const [requestedSymbolPage, setSymbolPage] = useState(0)
  if (!dfa.states.length || !dfa.alphabet.length) return (
    <p className="empty-inline">Add states and alphabet symbols to define transitions.</p>
  )
  const cellBudget = Math.max(1, Math.floor(TRANSITION_OPTION_BUDGET / dfa.states.length))
  const symbolPageSize = Math.min(8, dfa.alphabet.length, cellBudget)
  const statePageSize = Math.min(12, Math.floor(cellBudget / symbolPageSize))
  const statePageCount = Math.ceil(dfa.states.length / statePageSize)
  const symbolPageCount = Math.ceil(dfa.alphabet.length / symbolPageSize)
  const statePage = Math.min(requestedStatePage, statePageCount - 1)
  const symbolPage = Math.min(requestedSymbolPage, symbolPageCount - 1)
  const states = dfa.states.slice(statePage * statePageSize, (statePage + 1) * statePageSize)
  const symbols = dfa.alphabet.slice(symbolPage * symbolPageSize, (symbolPage + 1) * symbolPageSize)
  const destinations = new Set(dfa.states)
  return <>
    <div className="table-scroll">
    <table aria-label={`${label} transition table`}>
      <thead><tr><th scope="col">State</th>{symbols.map(symbol => <th scope="col" key={symbol}><code>{symbol}</code></th>)}</tr></thead>
      <tbody>{states.map(state => <tr key={state}>
        <th scope="row"><code>{state}</code></th>
        {symbols.map(symbol => {
          const destination = transition(dfa, state, symbol)
          const error = destination === undefined ? 'Select a destination state.'
            : !destinations.has(destination) ? 'This destination is not a state in the DFA.' : undefined
          return <td key={symbol}>
            <select aria-label={`${label} transition from ${state} on ${symbol}`}
              value={destination ?? ''} aria-invalid={!!error} title={error}
              onChange={event => {
                const row = Object.hasOwn(dfa.transitions, state) ? dfa.transitions[state] : {}
                const cells = { ...row, [symbol]: event.target.value }
                if (!event.target.value) delete cells[symbol]
                onChange({ ...dfa, transitions: { ...dfa.transitions, [state]: cells } })
              }}>
              <option value="">Select state</option>
              {error && destination &&
                <option value={destination}>Invalid: {destination}</option>}
              {dfa.states.map(target => <option key={target} value={target}>{target}</option>)}
            </select>
          </td>
        })}
      </tr>)}</tbody>
    </table>
    </div>
    {(statePageCount > 1 || symbolPageCount > 1) && <div className="table-pages">
      <PageControls label="Transition rows" page={statePage} pageCount={statePageCount} onChange={setStatePage} />
      <PageControls label="Transition symbols" page={symbolPage} pageCount={symbolPageCount} onChange={setSymbolPage} />
    </div>}
  </>
}

interface Props extends TableProps {
  errors: Validation
  tone: 'purple' | 'teal'
  mismatch: boolean
  onReset: () => void
  notify: (message: string) => void
}

export function DFAEditor({ dfa, errors, onChange, label, tone, mismatch, onReset, notify }: Props) {
  const id = useId()
  const file = useRef<HTMLInputElement>(null)
  const importRevision = useRef(0)
  const [stateInput, setStateInput] = useState('')
  const [requestedPage, setPage] = useState(0)
  const [symbolInput, setSymbolInput] = useState('')
  const [stateError, setStateError] = useState('')
  const [symbolError, setSymbolError] = useState('')
  const [importError, setImportError] = useState('')
  const [rename, setRename] = useState<{ original: string; value: string } | null>(null)
  const messages = validationMessages({ ...errors, states: undefined, alphabet: undefined, initial: undefined })
  const pageCount = Math.max(1, Math.ceil(dfa.states.length / STATES_PER_PAGE))
  const page = Math.min(requestedPage, pageCount - 1)
  const states = dfa.states.slice(page * STATES_PER_PAGE, (page + 1) * STATES_PER_PAGE)

  useLayoutEffect(() => () => { importRevision.current++ }, [])

  function commit(next: DFA) {
    importRevision.current++
    onChange(next)
  }

  function clearDraft() {
    setRename(null)
    setStateInput('')
    setSymbolInput('')
    setStateError('')
    setSymbolError('')
    setImportError('')
    setPage(0)
  }

  function addState(event: FormEvent) {
    event.preventDefault()
    const name = stateInput.trim()
    if (!name || dfa.states.includes(name)) {
      setStateError(name ? 'That state name already exists.' : 'Enter a state name.')
      return
    }
    commit({ ...dfa, states: [...dfa.states, name], initial: dfa.initial ?? name })
    setPage(Math.floor(dfa.states.length / STATES_PER_PAGE))
    setStateInput('')
    setStateError('')
  }

  function renameState(event: FormEvent) {
    event.preventDefault()
    if (!rename) return
    const name = rename.value.trim()
    if (name === rename.original) { setRename(null); return }
    if (!name || dfa.states.includes(name)) {
      setStateError('Enter a unique, nonempty state name.')
      return
    }
    commit(updateState(dfa, rename.original, name))
    setRename(null)
    setStateError('')
  }

  function addSymbol(event: FormEvent) {
    event.preventDefault()
    const symbol = symbolInput.trim()
    if (!symbol || dfa.alphabet.includes(symbol)) {
      setSymbolError(symbol ? 'That symbol already exists.' : 'Enter an alphabet symbol.')
      return
    }
    commit({ ...dfa, alphabet: [...dfa.alphabet, symbol] })
    setSymbolInput('')
    setSymbolError('')
  }

  function removeSymbol(symbol: string) {
    const transitions = Object.fromEntries(Object.entries(dfa.transitions).map(([state, row]) => [
      state, Object.fromEntries(Object.entries(row).filter(([token]) => token !== symbol)),
    ]))
    commit({ ...dfa, alphabet: dfa.alphabet.filter(token => token !== symbol), transitions })
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0]
    event.target.value = ''
    if (!selected) return
    const revision = ++importRevision.current
    setImportError('')
    try {
      const text = await selected.text()
      if (revision !== importRevision.current) return
      const imported = decodeDFA(JSON.parse(text))
      const issues = validateImport(imported)
      if (issues) throw new Error(issues)
      clearDraft()
      commit(imported)
      notify(`${label} imported.`)
    } catch (error) {
      if (revision !== importRevision.current) return
      setImportError(error instanceof SyntaxError ? 'The selected file is not valid JSON.' : (error as Error).message)
    }
  }

  function clear() {
    clearDraft()
    commit(emptyDFA())
    notify(`${label} cleared.`)
  }

  return <article className="panel editor">
    <div className="panel-header">
      <div className="machine-heading"><span className={`machine-letter ${tone}`}>{label.slice(-1)}</span><h3>{label}</h3></div>
      <div className="machine-actions">
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={event => void readFile(event)} />
        <button type="button" className="icon-btn" title="Import JSON" aria-label={`Import ${label} JSON`}
          onClick={() => file.current?.click()}><Upload size={16} /></button>
        <button type="button" className="icon-btn" title="Download JSON" aria-label={`Download ${label} JSON`} onClick={() => {
          downloadText(`${label.toLowerCase().replace(' ', '-')}.json`, JSON.stringify(dfa, null, 2), 'application/json')
          notify(`${label} downloaded.`)
        }}><Download size={16} /></button>
        <button type="button" className="icon-btn" title="Reset DFA" aria-label={`Reset ${label}`} onClick={() => {
          importRevision.current++
          clearDraft()
          onReset()
        }}><RotateCcw size={16} /></button>
        <button type="button" className="icon-btn danger" title="Clear DFA" aria-label={`Clear ${label}`} onClick={clear}><Trash2 size={16} /></button>
      </div>
    </div>
    <div className="editor-content">
      {importError && <p className="field-error" role="alert">{importError}</p>}
      <div className="editor-field">
        <h4>States</h4>
        {dfa.states.length > 0 && <div className="table-scroll"><table aria-label={`${label} states`}>
          <thead><tr><th scope="col">Name</th><th scope="col">Initial</th><th scope="col">Accepting</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{states.map(state => <tr key={state}>
            <th scope="row">
              {rename?.original === state ? <form className="inline-form" onSubmit={renameState}>
                <input autoFocus value={rename.value} aria-label={`Rename ${label} state ${state}`}
                  onChange={event => setRename({ original: state, value: event.target.value })}
                  onKeyDown={event => { if (event.key === 'Escape') { setRename(null); setStateError('') } }} />
                <button className="small-btn" type="submit">Save</button>
              </form> : <button type="button" className="rename-button" title="Rename state" aria-label={`Rename ${label} state ${state}`}
                onClick={() => setRename({ original: state, value: state })}><code>{state}</code></button>}
            </th>
            <td><input type="radio" name={`${id}-initial`} checked={dfa.initial === state}
              aria-label={`Set ${label} state ${state} as initial`} onChange={() => commit({ ...dfa, initial: state })} /></td>
            <td><input type="checkbox" checked={dfa.accepting.includes(state)}
              aria-label={`Set ${label} state ${state} as accepting`} onChange={event => commit({
                ...dfa, accepting: event.target.checked ? [...dfa.accepting, state] : dfa.accepting.filter(item => item !== state),
              })} /></td>
            <td><button type="button" className="icon-btn danger" title="Delete state" aria-label={`Delete ${label} state ${state}`}
              onClick={() => { setRename(null); commit(updateState(dfa, state, null)) }}><X size={15} /></button></td>
          </tr>)}</tbody>
        </table></div>}
        {pageCount > 1 && <div className="table-pages"><PageControls label="States" page={page} pageCount={pageCount}
          onChange={next => { setRename(null); setStateError(''); setPage(next) }} /></div>}
        <form className="inline-form" onSubmit={addState}>
          <input value={stateInput} placeholder="New state name" aria-label={`${label} new state name`}
            onChange={event => { setStateInput(event.target.value); setStateError('') }} />
          <button className="small-btn" type="submit"><Plus size={15} /> Add state</button>
        </form>
        {(stateError || errors.states || errors.initial) && <p className="field-error" role="alert">{stateError || errors.states || errors.initial}</p>}
      </div>
      <div className="editor-field">
        <h4>Input alphabet</h4>
        {dfa.alphabet.length > 0 && <div className="token-row">{dfa.alphabet.map(symbol => (
          <span className="token-pill" key={symbol}><code>{symbol}</code><button type="button" className="icon-btn"
            aria-label={`Remove ${label} symbol ${symbol}`} onClick={() => removeSymbol(symbol)}><X size={13} /></button></span>
        ))}</div>}
        <form className="inline-form" onSubmit={addSymbol}>
          <input value={symbolInput} placeholder="New symbol" aria-label={`${label} new symbol`}
            onChange={event => { setSymbolInput(event.target.value); setSymbolError('') }} />
          <button className="small-btn" type="submit"><Plus size={15} /> Add symbol</button>
        </form>
        {(symbolError || errors.alphabet || mismatch) && <p className="field-error" role="alert">
          {symbolError || errors.alphabet || 'DFA A and DFA B must use the same alphabet.'}</p>}
      </div>
      <div className="editor-field">
        <h4>Transition table</h4>
        <TransitionTable dfa={dfa} label={label} onChange={commit} />
        {messages.map(message => <p className="field-error" key={message}><CircleAlert size={14} />{message}</p>)}
      </div>
    </div>
  </article>
}

function validateImport(dfa: DFA) {
  const states = new Set(dfa.states)
  const alphabet = new Set(dfa.alphabet)
  if (states.size !== dfa.states.length || dfa.states.some(state => !state || state !== state.trim())) {
    return 'State names in the file must be nonempty, trimmed, and unique.'
  }
  if (alphabet.size !== dfa.alphabet.length || dfa.alphabet.some(symbol => !symbol || symbol !== symbol.trim())) {
    return 'Alphabet symbols in the file must be nonempty, trimmed, and unique.'
  }
  if (new Set(dfa.accepting).size !== dfa.accepting.length || dfa.accepting.some(state => !states.has(state))) {
    return 'Accepting states in the file must be unique and belong to the DFA.'
  }
  if (Object.entries(dfa.transitions).some(([state, row]) => !states.has(state)
    || Object.keys(row).some(symbol => !alphabet.has(symbol)))) {
    return 'Transition rows and symbols in the file must belong to the DFA.'
  }
  return ''
}
