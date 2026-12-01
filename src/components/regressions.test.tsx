import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { DFA } from '../lib/dfa'
import { examples } from '../lib/examples'
import { validXmlCharacters } from '../lib/download'
import { TransitionTable } from './DFAEditor'
import { highlightPath, makeRun } from './Simulation'

it('paginates large editable transition tables', () => {
  const dfa: DFA = {
    states: Array.from({ length: 100 }, (_, index) => `q${index}`),
    alphabet: Array.from({ length: 100 }, (_, index) => `a${index}`),
    initial: 'q0', accepting: [], transitions: {},
  }
  const html = renderToStaticMarkup(<TransitionTable dfa={dfa} label="DFA A" onChange={() => {}} />)
  expect(html.match(/<select/g)).toHaveLength(80)
  expect(html).toContain('Next transition rows page')
  expect(html).toContain('Next transition symbols page')
  expect(html).not.toContain('transition from q10 on')
})

it('tracks repeated grouped edges while preserving the active symbol and playback step', () => {
  const { a, b } = examples[0]
  const run = makeRun(a, b, ['0', '1', '0', '1', '1'], 'custom')
  const highlight = highlightPath(run, 'a', 5)
  expect(highlight?.current).toBe('q2')
  expect(highlight?.traversed).toHaveLength(3)
  expect(highlight?.active).toEqual({ from: 'q2', to: 'q2', symbols: ['1'] })
  expect(highlight?.step).toBe(5)
  expect(highlightPath(run, 'a', 2)?.traversed).toHaveLength(2)
})

it('replaces characters forbidden by XML without changing escaped text or emoji', () => {
  expect(validXmlCharacters('<title>a\0\u000B\uD800\uFFFE&amp;😀\n</title>'))
    .toBe('<title>a����&amp;😀\n</title>')
})
