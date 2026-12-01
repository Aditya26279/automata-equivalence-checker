import { BookOpen, ChevronDown } from 'lucide-react'

export function AlgorithmExplanation() {
  return <details className="panel lesson-panel">
    <summary><BookOpen size={19} /><span>Read the theory and pseudocode</span><ChevronDown className="disclosure" size={18} /></summary>
    <div className="lesson-content">
      <div>
        <h3>Deterministic finite automata</h3>
        <p>A DFA reads one input symbol at a time and follows exactly one transition at each step. It accepts the input if it finishes in an accepting state. A DFA is written as <code>(Q, Σ, δ, q₀, F)</code>.</p>
        <dl>
          <dt>Q</dt><dd>Finite set of states</dd><dt>Σ</dt><dd>Input alphabet</dd>
          <dt>δ</dt><dd>Transition function, mapping a state and symbol to one state</dd>
          <dt>q₀</dt><dd>Initial state, where every run begins</dd>
          <dt>F</dt><dd>Set of accepting states, which can be empty</dd>
        </dl>
        <h3>Equivalence and witnesses</h3>
        <p>Two DFAs are equivalent when they accept exactly the same set of strings. A distinguishing string, or witness, is accepted by exactly one DFA. The empty string ε distinguishes the machines if the initial states disagree.</p>
        <h3>Why breadth-first search works</h3>
        <p>A product state holds one state from each DFA. Reading a symbol advances both states together. A reachable pair with different acceptance gives a witness. BFS checks pairs in increasing distance from the start, so the first such pair yields a shortest witness. A fixed, sorted alphabet gives a consistent choice when several witnesses have the same length.</p>
      </div>
      <div>
        <h3>Product search pseudocode</h3>
        <pre>{`enqueue (startA, startB)
mark the start pair visited

while the queue is not empty:
    pair = dequeue()
    if acceptance differs at pair:
        return path from parent pointers

    for symbol in sorted alphabet:
        next = advance both states on symbol
        if next has not been visited:
            mark next visited
            save (pair, symbol) as its parent
            enqueue next

return equivalent`}</pre>
        <h3>Complexity</h3>
        <p>There are at most |Qₐ| × |Qᵦ| product states. After sorting the alphabet, the search uses <code>O(|Qₐ| × |Qᵦ| × |Σ|)</code> transition work and <code>O(|Qₐ| × |Qᵦ|)</code> auxiliary search space. Only reachable pairs enter the queue.</p>
      </div>
    </div>
  </details>
}
