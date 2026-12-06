// Rubik's Cube solver: enhanced Kociemba two-phase IDA* with 6-way axis search
// and phase-1 queuing. Node 22, TypeScript via type stripping (erasable syntax).
//
// For each cube: search the cube in 3 axis views (U-D, R-L, F-B) and the inverse
// of each, keeping the shortest solution found. Phase 1 collects solutions into
// a queue and phase 2 tries the most promising first. All budgets are node
// counts, never the clock, so two runs output identical bytes.
//
// Local run on the practice set:
//   MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
// Score with the kit scorer:
//   MAKEFUN_OUTPUT_DIR=out MAKEFUN_REFERENCE_DIR=<kit>/practice/reference \
//   MAKEFUN_SCORES_DIR=scores node <kit>/program/scorer/score.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables } from './tables.mjs';
import { searchVariant, phase1LowerBound } from './search.mjs';
import { rotateFacelets, remapMoves, inverseCube, invertMoves } from './rot.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Node budget per cube, split evenly over the 6 axis/inverse variants.
// Tunable via env for benchmarking: NODES_PER_CUBE, QUEUE_MAX, PHASE1_FRAC.
const NODES_PER_CUBE = parseInt(process.env.NODES_PER_CUBE ?? '150000000', 10);
const QUEUE_MAX = parseInt(process.env.QUEUE_MAX ?? '1024', 10);
const PHASE1_FRAC = parseFloat(process.env.PHASE1_FRAC ?? '0.2');
const VARIANTS = ['UD', 'RL', 'FB'];

function solveCube(facelets) {
  const orig = Cube.fromFacelets(facelets);
  if (orig === null) throw new Error('cube.txt names no cube');
  let best = null;
  let bestLen = 23; // only accept strictly shorter solutions
  const perVariant = Math.floor(NODES_PER_CUBE / 6);

  // Build the 6 variants and order them by phase-1 lower bound (tightest first).
  const jobs = [];
  for (const rot of VARIANTS) {
    const rel = rotateFacelets(facelets, rot);
    const base = Cube.fromFacelets(rel);
    if (base === null) throw new Error(`rotation ${rot} produced no cube`);
    jobs.push({ rot, inv: false, cube: base });
    jobs.push({ rot, inv: true, cube: new Cube(inverseCube(base)) });
  }
  jobs.sort((a, b) => phase1LowerBound(a.cube) - phase1LowerBound(b.cube));

  for (const job of jobs) {
    const r = searchVariant(job.cube, { nodes: perVariant, bestLen, queueMax: QUEUE_MAX, phase1Frac: PHASE1_FRAC });
    if (r.moves) {
      let mv = remapMoves(r.moves, job.rot);
      if (job.inv) mv = invertMoves(mv);
      // Safety: never emit a solution that does not solve the original cube.
      if (orig.clone().apply(mv).isSolved() && mv.length < bestLen) {
        best = mv;
        bestLen = mv.length;
      }
    }
    if (bestLen <= 14) break; // cannot do much better than par's floor
  }

  // Fallback: if no variant found anything (should not happen), take a plain
  // two-phase first solution on the UD view with a large budget.
  if (best === null) {
    const r = searchVariant(orig, { nodes: 10_000_000, bestLen: 23, queueMax: 64, phase1Frac: 0.5 });
    if (r.moves && orig.clone().apply(r.moves).isSolved()) best = r.moves;
  }
  if (best === null) throw new Error('no solution found');
  return best;
}

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const moves = solveCube(facelets);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
