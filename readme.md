# DFA Equivalence Checker

Compare two deterministic finite automata (DFAs) over the same alphabet. If they recognize different languages, the checker finds a shortest string that one DFA accepts and the other rejects. Both diagrams highlight their paths through that string.

## Run locally

Open [dfa-equivalence-checker.html](outputs/dfa-equivalence-checker.html) in a modern browser. The app works offline and needs no installation or build step.

## Compare two DFAs

1. Use **Load example** to try a preset, or choose **Edit DFA** on each machine to enter your own.
2. Select **Save and compare** in the editor. Use **Compare DFAs** to rerun the comparison.
3. Select a row in **Path trace** or use the playback controls. The diagrams show the current states and the transitions traversed so far. Open **Transition table** for full state and symbol labels. Dense machines display the table automatically.

The default example compares strings that end in `01` with strings that contain `01`. The shortest distinguishing string is `010`. The checker reports `ε` when the start states already differ in acceptance.

## Input format

Enter alphabet symbols and accepting states separated by spaces or commas. Leave either field blank to specify no symbols or no accepting states. Both machines must use the same set of symbols, and each machine may list them in a different order.

Enter one transition row per state. Start each row with the state name, followed by one destination for each symbol in that machine's alphabet order. Define each destination as a row in the same table.

For a DFA that accepts strings ending in `01`, use alphabet `0 1`, start state `q0`, and accepting state `q2`:

```text
q0 q1 q0
q1 q1 q2
q2 q1 q0
```

Each DFA supports up to 64 states and 32 alphabet symbols. State names and symbols can be up to 48 UTF-16 code units and must be entered as single tokens.

## How the comparison works

The checker runs breadth-first search on pairs of states, starting from the two start states. The first pair with different acceptance yields a shortest distinguishing string. When several shortest strings exist, DFA A's alphabet order breaks ties. If every reachable pair agrees on acceptance, the DFAs are equivalent.
