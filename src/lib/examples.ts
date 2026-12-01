import type { DFA } from './dfa'

function binary(states: string[], accepting: string[], targets: [string, string][]): DFA {
  return {
    states, alphabet: ['0', '1'], initial: states[0], accepting,
    transitions: Object.fromEntries(states.map((state, index) => [
      state, { '0': targets[index][0], '1': targets[index][1] },
    ])),
  }
}

const endingZero = binary(['q0', 'q1'], ['q1'], [['q1', 'q0'], ['q1', 'q0']])
const endingOne = binary(['p0', 'p1'], ['p1'], [['p0', 'p1'], ['p0', 'p1']])
const even = binary(['q0', 'q1'], ['q0'], [['q0', 'q1'], ['q1', 'q0']])
const odd = binary(['p0', 'p1'], ['p1'], [['p0', 'p1'], ['p1', 'p0']])
const contains01 = binary(['q0', 'q1', 'q2'], ['q2'], [['q1', 'q0'], ['q1', 'q2'], ['q2', 'q2']])
const contains10 = binary(['p0', 'p1', 'p2'], ['p2'], [['p0', 'p1'], ['p2', 'p1'], ['p2', 'p2']])
const alternateZero = binary(['p0', 'p1', 'p2'], ['p1'], [['p1', 'p2'], ['p1', 'p2'], ['p1', 'p2']])

export const examples: { name: string; a: DFA; b: DFA }[] = [
  { name: 'Contains 01 vs. contains 10', a: contains01, b: contains10 },
  {
    name: 'Equivalent, different structures', a: even,
    b: binary(['p0', 'p1', 'p2', 'p3'], ['p0', 'p2'], [['p2', 'p1'], ['p3', 'p0'], ['p0', 'p3'], ['p1', 'p2']]),
  },
  { name: 'Ends in 0 vs. ends in 1', a: endingZero, b: endingOne },
  { name: 'Even vs. odd number of 1s', a: even, b: odd },
  {
    name: 'Distinguished by ε',
    a: binary(['q0', 'q1'], ['q0'], [['q1', 'q1'], ['q1', 'q1']]),
    b: binary(['p0'], [], [['p0', 'p0']]),
  },
  {
    name: 'Equivalent with unreachable states', a: endingZero,
    b: binary(['p0', 'p1', 'p2'], ['p1', 'p2'], [['p1', 'p0'], ['p1', 'p0'], ['p2', 'p2']]),
  },
  { name: 'Equivalent, different state counts', a: endingZero, b: alternateZero },
]
