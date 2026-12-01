export interface DFA {
  states: string[]
  alphabet: string[]
  initial: string | null
  accepting: string[]
  transitions: Record<string, Record<string, string>>
}

export interface Validation {
  states?: string
  alphabet?: string
  initial?: string
  accepting?: string
  transitions?: string
  invalidCellCount: number
}

export type Pair = readonly [string, string]
export interface SearchEntry {
  pair: Pair
  parent: number
  symbol: string | null
  mismatch: boolean
}

export interface Comparison {
  equivalent: boolean
  witness: string[] | null
  witnessIndices: number[]
  entries: SearchEntry[]
  explored: number
  duration: number
}

export const emptyDFA = (): DFA => ({
  states: [], alphabet: [], initial: null, accepting: [], transitions: {},
})

const unique = (items: string[]) => new Set(items).size === items.length
const clean = (item: string) => item.length > 0 && item.trim() === item
export const cellKey = (state: string, symbol: string) => JSON.stringify([state, symbol])
export const transition = (dfa: DFA, state: string, symbol: string): string | undefined => {
  if (!Object.hasOwn(dfa.transitions, state)) return undefined
  const row = dfa.transitions[state]
  return Object.hasOwn(row, symbol) ? row[symbol] : undefined
}

export function validate(dfa: DFA): Validation {
  const states = new Set(dfa.states)
  const alphabet = new Set(dfa.alphabet)
  const errors: Validation = { invalidCellCount: states.size * alphabet.size }
  if (!dfa.states.length) errors.states = 'Add at least one state.'
  else if (!unique(dfa.states) || !dfa.states.every(clean)) {
    errors.states = 'State names must be nonempty and unique.'
  }
  if (!unique(dfa.alphabet) || !dfa.alphabet.every(clean)) {
    errors.alphabet = 'Alphabet symbols must be nonempty and unique.'
  }
  if (dfa.initial === null || !states.has(dfa.initial)) {
    errors.initial = 'Select exactly one initial state.'
  }
  if (!unique(dfa.accepting) || dfa.accepting.some(state => !states.has(state))) {
    errors.accepting = 'Accepting states must be unique and belong to this DFA.'
  }
  for (const [state, row] of Object.entries(dfa.transitions)) {
    if (!states.has(state)) {
      errors.transitions = 'Transitions must use listed states and symbols.'
      continue
    }
    for (const [symbol, destination] of Object.entries(row)) {
      if (!alphabet.has(symbol)) errors.transitions = 'Transitions must use listed states and symbols.'
      else if (states.has(destination)) errors.invalidCellCount--
    }
  }
  return errors
}

export function validationMessages(errors: Validation): string[] {
  const { invalidCellCount: missing, ...fields } = errors
  const messages = Object.values(fields).filter((message): message is string => Boolean(message))
  if (missing) messages.push(`Complete or fix ${missing} transition ${missing === 1 ? 'cell' : 'cells'}.`)
  return messages
}

export function sameAlphabet(a: DFA, b: DFA): boolean {
  const symbols = new Set(a.alphabet)
  return a.alphabet.length === b.alphabet.length && b.alphabet.every(symbol => symbols.has(symbol))
}

export function checkEquivalence(a: DFA, b: DFA): Comparison {
  if (validationMessages(validate(a)).length || validationMessages(validate(b)).length) {
    throw new Error('Both DFAs must be valid before comparison.')
  }
  if (!sameAlphabet(a, b)) throw new Error('Both DFAs must use the same alphabet.')

  const start = performance.now()
  const alphabet = [...a.alphabet].sort()
  const acceptingA = new Set(a.accepting)
  const acceptingB = new Set(b.accepting)
  const stateIndexesA = new Map(a.states.map((state, index) => [state, index]))
  const stateIndexesB = new Map(b.states.map((state, index) => [state, index]))
  const entries: SearchEntry[] = []
  const seen = new Set<number>()
  const enqueue = (pair: Pair, parent: number, symbol: string | null) => {
    const key = stateIndexesA.get(pair[0])! * b.states.length + stateIndexesB.get(pair[1])!
    if (seen.has(key)) return
    seen.add(key)
    entries.push({
      pair, parent, symbol,
      mismatch: acceptingA.has(pair[0]) !== acceptingB.has(pair[1]),
    })
  }

  enqueue([a.initial!, b.initial!], -1, null)
  for (let cursor = 0; cursor < entries.length; cursor++) {
    const { pair, mismatch } = entries[cursor]
    if (mismatch) {
      const witness: string[] = []
      const witnessIndices: number[] = []
      for (let index = cursor; index >= 0; index = entries[index].parent) {
        const { symbol } = entries[index]
        witnessIndices.push(index)
        if (symbol !== null) witness.push(symbol)
      }
      return {
        equivalent: false, witness: witness.reverse(), witnessIndices: witnessIndices.reverse(),
        entries, explored: cursor + 1, duration: performance.now() - start,
      }
    }
    for (const symbol of alphabet) {
      enqueue([transition(a, pair[0], symbol)!, transition(b, pair[1], symbol)!], cursor, symbol)
    }
  }

  return {
    equivalent: true, witness: null, witnessIndices: [], entries,
    explored: entries.length, duration: performance.now() - start,
  }
}

export function traceString(dfa: DFA, symbols: string[]) {
  if (dfa.initial === null) throw new Error('Select an initial state first.')
  const path = [dfa.initial]
  for (const symbol of symbols) {
    const next = transition(dfa, path[path.length - 1], symbol)
    if (next === undefined) throw new Error(`Missing transition for "${symbol}".`)
    path.push(next)
  }
  return { path, accepted: dfa.accepting.includes(path[path.length - 1]) }
}

const isSingleCharacter = (symbol: string) =>
  symbol.length === 1 || (symbol.length === 2 && (symbol.codePointAt(0) ?? 0) > 0xFFFF)

export function parseSymbols(input: string, alphabet: string[]): string[] {
  const text = input.trim()
  if (!text || text === 'ε') return []
  const allowed = new Set(alphabet)
  const characters = alphabet.every(isSingleCharacter) ? Array.from(text) : null
  const plain = allowed.has(text) ? [text]
    : characters && (!/[\s,]/u.test(text) || characters.every(symbol => allowed.has(symbol))) ? characters
    : text.split(/[,\s]+/u)
  let tokens: unknown[] = plain
  if (text.startsWith('[')) {
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      if (!plain.every(symbol => allowed.has(symbol))) throw new Error('Enter a valid JSON array of symbols.')
    }
    if (Array.isArray(parsed)) tokens = parsed
  }
  for (const token of tokens) {
    if (typeof token !== 'string') throw new Error('Every input token must be a string from the alphabet.')
    if (!allowed.has(token)) throw new Error(`"${token}" is outside the input alphabet.`)
  }
  return tokens as string[]
}

export function formatWord(symbols: string[], alphabet: string[]) {
  if (!symbols.length) return 'ε'
  const compact = alphabet.every(isSingleCharacter)
  const word = symbols.join(compact ? '' : ' ')
  if (word === 'ε' || word.startsWith('[') || symbols.some(symbol => /[\s,]/u.test(symbol))
    || (symbols.length > 1 && alphabet.includes(word))
    || (compact && alphabet.some(symbol => /^[\uD800-\uDFFF]$/u.test(symbol))
      && Array.from(word).length !== symbols.length)) return JSON.stringify(symbols)
  return word
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(item => typeof item === 'string')

export function decodeDFA(value: unknown): DFA {
  if (!isObject(value) || !isStringList(value.states) || !isStringList(value.alphabet)
    || !isStringList(value.accepting) || !(value.initial === null || typeof value.initial === 'string')
    || !isObject(value.transitions)) {
    throw new Error('Expected states, alphabet, initial, accepting, and transitions in the JSON file.')
  }
  const rows: [string, Record<string, string>][] = []
  for (const [state, row] of Object.entries(value.transitions)) {
    if (!isObject(row) || !Object.values(row).every(destination => typeof destination === 'string')) {
      throw new Error('Each transition row must map symbols to destination state names.')
    }
    rows.push([state, row as Record<string, string>])
  }
  return {
    states: value.states, alphabet: value.alphabet, initial: value.initial,
    accepting: value.accepting, transitions: Object.fromEntries(rows),
  }
}

