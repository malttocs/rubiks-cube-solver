[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/malttocs/rubiks-cube-solver/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/malttocs/rubiks-cube-solver/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

# Rubik's Cube solver (make.fun bounty)

Enhanced Kociemba two-phase IDA* with 6-way axis/inverse search and phase-1 queuing.
Node 22, erasable TypeScript (`main.ts` at repo root). Node budgets only, never the
clock, so two runs output identical bytes.

- `main.ts` — entry point. 6 variants per cube (3 axes U-D/R-L/F-B x normal/inverse),
  ordered by phase-1 lower bound, each with an equal share of the node budget;
  only strictly shorter solutions replace the best; every solution is verified
  to solve the original cube before acceptance.
- `cube.mjs` — cubie model (cubejs 1.3.2, MIT; see NOTICE).
- `tables.mjs` — Kociemba two-phase coordinates + pruning tables, generated at
  runtime in memory (MIT; see NOTICE).
- `search.mjs` — two-phase search with phase-1 queuing (collects the best
  phase-1 prefixes, then runs phase 2 on the most promising first).
- `rot.mjs` — whole-cube rotations (geometric facelet permutation + color
  relabel) and inverse-cube handling for the 6-way search.

## Final result (practice set, official scorer)
- **Score: 700,906** (passed=1, answered 10/10, all solutions valid)
- House baseline (first solution <=22, one axis): 585,405 — **beaten by 115,501**
- Per-cube lengths: i001 19, i002 20, i003 20, i004 19, i005 19, i006 19,
  i007 20, i008 19, i009 20, i010 16 (avg 19.1; pars 14-16)
- Per-cube scores: i001 767,313; i002 592,000; i003 650,000; i004 634,349;
  i005 767,313; i006 634,349; i007 712,000; i008 698,615; i009 650,000;
  i010 903,125
- Wall time: ~15.3s locally for all 10 cubes (limit 60s; 4x margin)
- Determinism: two runs produce byte-identical outputs (diff -r clean)
- Repo size: 31,177 bytes (limit 1 MiB)

Config (defaults in main.ts): 150M nodes/cube (25M/variant), queue 1024,
phase1Frac 0.2. Tunable via env: NODES_PER_CUBE, QUEUE_MAX, PHASE1_FRAC.

## Why not higher (what was tried)
- Two-phase plateaus at ~19-20 moves even at 200M nodes/cube: the axis is not
  the limit, the two-phase structure is. v1 (30M nodes) scored 692,437; v2
  (150M, 5x nodes) only +8,469 to 700,906.
- A true optimal IDA* (pattern databases) was built and debugged: the first
  attempt's subset-orientation tables were wrong (a move can import orientation
  from outside a tracked subset, so subset orient-by-position is not closed),
  and a second bug returned false when the PDB heuristic hit 0 on an unsolved
  cube. After fixing both, the solver is correct on trivial scrambles (1, 2, 3,
  5, 8 moves all optimal), but the correct PDBs (corner/edge perm + full
  twist/flip) have max distances of only 6-7 — far too weak to prune a
  depth-17 search in JS within 60s (the 8-move case alone took 282k nodes).
  Optimal search is infeasible here; the two-phase v2 above is the entry.

## Reproduce
From `~/workspace/goals/make-fun-arcade-game-bounty/rubiks/`:
```
MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node build/main.ts
MAKEFUN_OUTPUT_DIR=out MAKEFUN_REFERENCE_DIR=<kit>/practice/reference MAKEFUN_SCORES_DIR=scores node <kit>/program/scorer/score.ts
```
where `<kit>` is `rubiks-cube-solver-01-run-20261206-kit`. Then read
`scores/scores.json` (total under `score`).
