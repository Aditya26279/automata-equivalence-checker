import { describe, expect, it } from 'vitest'
import { checkEquivalence, decodeDFA, formatWord, parseSymbols, traceString, validate, validationMessages } from './dfa'
import type { DFA } from './dfa'
import { examples } from './examples'

describe('DFA equivalence', () => {
  it('explores equivalent machines with different reachable state structures', () => {
    const { a, b } = examples[1]
    const result = checkEquivalence(a, { ...b, alphabet: ['1', '0'] })
    expect(result).toMatchObject({ equivalent: true, witness: null, explored: 4 })
  })

  it('compares cyclic DFAs and reconstructs the distinguishing path', () => {
    const { a, b } = examples[0]
    const result = checkEquivalence(a, b)
    expect(result.equivalent).toBe(false)
    expect(result.witness).toEqual(['0', '1'])
    expect(result.witnessIndices.map(index => result.entries[index].pair)).toEqual([
      ['q0', 'p0'], ['q1', 'p0'], ['q2', 'p1'],
    ])
    expect(traceString(a, result.witness!)).toEqual({ accepted: true, path: ['q0', 'q1', 'q2'] })
    expect(traceString(b, result.witness!)).toEqual({ accepted: false, path: ['p0', 'p0', 'p1'] })
  })

  it('finds epsilon when acceptance differs at the initial pair', () => {
    const { a, b } = examples[4]
    const result = checkEquivalence(a, b)
    expect(result).toMatchObject({ equivalent: false, witness: [], witnessIndices: [0], explored: 1 })
    expect(formatWord(result.witness!, a.alphabet)).toBe('ε')
    expect(traceString(a, [])).toEqual({ path: ['q0'], accepted: true })
  })

  it('supports an empty alphabet', () => {
    const a: DFA = { states: ['q'], initial: 'q', accepting: ['q'], alphabet: [], transitions: {} }
    expect(checkEquivalence(a, a)).toMatchObject({ equivalent: true, explored: 1 })
    expect(checkEquivalence(a, { ...a, accepting: [] }).witness).toEqual([])
  })

  it('finds a shortest word after exhausting every shorter length', () => {
    const a: DFA = {
      states: ['0', '1', '2', '3'], alphabet: ['b', 'a'], initial: '0', accepting: ['3'],
      transitions: {
        '0': { a: '1', b: '0' }, '1': { a: '2', b: '0' },
        '2': { a: '3', b: '0' }, '3': { a: '3', b: '3' },
      },
    }
    const b = { ...a, accepting: [] }
    let words: string[][] = [[]]
    for (let length = 0; length < 3; length++) {
      for (const word of words) expect(traceString(a, word).accepted).toBe(traceString(b, word).accepted)
      words = words.flatMap(word => a.alphabet.map(symbol => [...word, symbol]))
    }
    expect(checkEquivalence(a, b).witness).toEqual(['a', 'a', 'a'])
  })

  it('chooses a deterministic witness when two shortest words tie', () => {
    const { a, b } = examples[2]
    expect(checkEquivalence({ ...a, alphabet: ['1', '0'] }, b).witness).toEqual(['0'])
    expect(checkEquivalence(b, a).witness).toEqual(['0'])
  })

  it('ignores unreachable states while preserving equivalence', () => {
    const { a, b } = examples[5]
    const result = checkEquivalence(a, b)
    expect(result.equivalent).toBe(true)
    expect(result.entries.map(entry => entry.pair[1])).toEqual(['p0', 'p1'])
  })

  it('handles different state counts even when all states are reachable', () => {
    const { a, b } = examples[6]
    expect(checkEquivalence(a, b)).toMatchObject({ equivalent: true, explored: 3 })
  })

  it('rejects missing or invalid transition destinations', () => {
    const { a, b } = examples[2]
    const invalid: DFA = { ...a, transitions: { ...a.transitions, q0: { '0': 'missing' } } }
    expect(validate(invalid).invalidCellCount).toBe(2)
    expect(() => checkEquivalence(invalid, b)).toThrow('valid')
  })

  it('counts missing transitions on sparse input and excludes unknown rows and symbols', () => {
    const states = Array.from({ length: 5_000 }, (_, index) => `q${index}`)
    const alphabet = Array.from({ length: 2_000 }, (_, index) => `a${index}`)
    const result = validate({
      states, alphabet, initial: 'q0', accepting: [],
      transitions: { q0: { a0: 'q0', a1: 'missing', extra: 'q0' }, extra: { a0: 'q0' } },
    })
    expect(result).toEqual({
      invalidCellCount: 9_999_999,
      transitions: 'Transitions must use listed states and symbols.',
    })
  })

  it('rejects different alphabets after validating each machine', () => {
    const { a } = examples[2]
    const b: DFA = {
      states: ['p'], initial: 'p', accepting: [], alphabet: ['a'], transitions: { p: { a: 'p' } },
    }
    expect(() => checkEquivalence(a, b)).toThrow('same alphabet')
  })

  it('treats multi-character symbols as indivisible tokens', () => {
    const a: DFA = {
      states: ['start', 'done'], initial: 'start', accepting: ['done'], alphabet: ['no', 'yes'],
      transitions: { start: { no: 'start', yes: 'done' }, done: { no: 'done', yes: 'done' } },
    }
    const result = checkEquivalence(a, { ...a, accepting: [] })
    expect(result.witness).toEqual(['yes'])
    expect(formatWord(['yes', 'no'], a.alphabet)).toBe('yes no')
    expect(parseSymbols('yes, no', a.alphabet)).toEqual(['yes', 'no'])
    expect(() => parseSymbols('yes unknown', a.alphabet)).toThrow('outside')
  })

  it('handles names such as constructor and symbols such as __proto__', () => {
    const dfa = decodeDFA(JSON.parse('{"states":["constructor","__proto__"],"alphabet":["__proto__"],"initial":"constructor","accepting":["__proto__"],"transitions":{"constructor":{"__proto__":"__proto__"},"__proto__":{"__proto__":"__proto__"}}}'))
    expect(validationMessages(validate(dfa))).toEqual([])
    expect(checkEquivalence(dfa, { ...dfa, accepting: [] }).witness).toEqual(['__proto__'])
  })
})

describe('custom strings', () => {
  it('reads contiguous single-character strings and explicit token lists', () => {
    expect(parseSymbols('01', ['0', '1'])).toEqual(['0', '1'])
    expect(parseSymbols('["a,b","a b"]', ['a,b', 'a b'])).toEqual(['a,b', 'a b'])
    expect(parseSymbols('[]', ['0'])).toEqual([])
    expect(parseSymbols('', ['0'])).toEqual([])
    expect(() => parseSymbols('[0]', ['0'])).toThrow('must be a string')
    expect(() => parseSymbols('[{"toString":null}]', ['0'])).toThrow('must be a string')
  })

  it('preserves exported witnesses when pasted back, including punctuation and overlapping symbols', () => {
    const cases = [
      { alphabet: ['a', 'b', 'a b'], witness: ['a', 'b'] },
      { alphabet: ['a', ','], witness: ['a', ','] },
      { alphabet: ['[', ']'], witness: ['[', ']'] },
      { alphabet: ['ε'], witness: ['ε'] },
      { alphabet: ['ε'], witness: [] },
      { alphabet: ['\uD83D', '\uDE00'], witness: ['\uD83D', '\uDE00'] },
    ]
    for (const { alphabet, witness } of cases) {
      expect(parseSymbols(formatWord(witness, alphabet), alphabet)).toEqual(witness)
    }
    expect(parseSymbols('[', ['['])).toEqual(['['])
    expect(parseSymbols('a,b', ['a', 'b'])).toEqual(['a', 'b'])
  })
})
