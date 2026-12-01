# Automata Equivalence Checker

A client-side React and TypeScript workspace for comparing deterministic finite automata (DFAs). It finds a shortest distinguishing string and animates both state diagrams on the same input.

## Features

- Edit two DFAs side by side or load one of seven built-in examples.
- Compare languages with breadth-first search and inspect the product automaton.
- Play through a shortest witness or test your own input.
- Save configurations in the browser, import and export JSON, and download diagrams as SVG or results as text.

## Run locally

Use Node.js 22.12 or newer and npm.

```sh
npm install
npm run dev
```

Open the local URL Vite prints. The app loads an editable example on the first visit and saves both DFA configurations and the selected theme in your browser.

## Use the workspace

1. Choose an example or configure DFA A and DFA B. Each DFA needs one initial state and exactly one destination for each state and alphabet symbol. The two alphabets must match.
2. Select **Check equivalence** to see the outcome, search metrics, and shortest witness if one exists. Expand **Product automaton** to inspect the BFS log and replay the search.
3. Select **Trace witness on diagrams** or use **Step-by-step simulation** to play, pause, seek, and change speed. Drag states to adjust the layout and drag the canvas to pan. When the canvas or a state has focus, use the arrow keys to move it.
4. To test a custom input, enter contiguous single-character symbols (such as `010`), a list separated by spaces or commas (such as `yes,no,yes`), or a JSON array for ambiguous symbols (such as `["a b","x,y"]`). Enter `ε` or select **Test ε** to run the empty string. Use `["ε"]` for a literal epsilon token. The app formats an ambiguous witness as a JSON array so you can paste it into this field.
5. Import or download each DFA as JSON from its editor. Export diagrams as SVG and comparison results as a text report.

JSON uses the following shape. A partially completed configuration can also be saved and reimported for further editing.

```json
{
  "states": ["q0", "q1"],
  "alphabet": ["0", "1"],
  "initial": "q0",
  "accepting": ["q1"],
  "transitions": {
    "q0": { "0": "q1", "1": "q0" },
    "q1": { "0": "q1", "1": "q0" }
  }
}
```

## Algorithm

The checker starts a breadth-first search at the pair of initial states. For each reached pair, it checks whether exactly one of the states accepts. On a mismatch it follows parent pointers back to the initial pair to reconstruct the witness. Otherwise, it advances both machines on each symbol and enqueues previously unseen pairs. If the queue empties, every reachable pair agrees on acceptance and the automata are equivalent.

BFS visits pairs in order of increasing distance, so the first mismatch has a shortest witness. Alphabet tokens are sorted by JavaScript's lexicographic string order to break ties consistently. The initial pair has distance zero, so a mismatch there yields ε. An alphabet entry is one token regardless of how many characters it contains.

After validation and alphabet sorting, BFS uses worst-case `O(|Q_A| × |Q_B| × |Σ|)` transition work and `O(|Q_A| × |Q_B|)` search space. An empty alphabet requires only checking the initial pair. The product diagram caps rendered nodes, edges, and symbols. The paginated log retains every explored pair and the search itself is exhaustive until a witness is found.

## Project structure

- `src/lib/dfa.ts` contains the DFA types, validation, BFS, token parsing, and trace generation.
- `src/lib/dfa.test.ts` tests the checker and token handling with Vitest.
- `src/lib/examples.ts` defines seven editable presets.
- `src/components/` contains the editors, SVG graph, result, playback controls, product explorer, and educational material.
- `src/components/regressions.test.tsx` covers transition table pagination, repeated transitions, and XML-safe SVG text.
- `src/styles.css` contains the Tailwind setup, themes, and responsive styles.

## Test and deploy

```sh
npm test
npm run build
npm run preview
```

Run the tests and production build before deployment. Publish the generated `dist/` directory to any static host. Vite uses relative asset URLs for subdirectory hosting. For a static host that builds from a Git repository, set the build command to `npm run build` and the output directory to `dist`. The app runs in the browser and requires no server API or credentials.
