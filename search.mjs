// Original two-phase search: phase-1 queuing + multi-axis driver support.
// Compared with the kit baseline (which stops at the first solution <= 22 moves,
// one axis, phase 2 run immediately for each phase-1 solution in lexicographic
// order), this search:
//  - collects phase-1 solutions into a queue and tries phase 2 on the most
//    promising first (smallest d1 + d2min), because the shortest phase 1 does
//    not always give the shortest total;
//  - keeps searching for shorter solutions until a deterministic node budget
//    is spent (never the clock), so two runs output identical bytes;
//  - is run once per axis/inverse variant by the driver, which passes the
//    global best length so a variant only searches for strictly shorter ones.
import {
  COORD, T, PARITY_MOVE, IN_MOVES2, MOVES2,
  N_SLICE1, N_SLICE2, cornerParity, NEXT1, NEXT2,
} from './tables.mjs';

const dist1 = (flip, twist, slice) =>
  Math.max(T.sliceFlip[N_SLICE1 * flip + slice], T.sliceTwist[N_SLICE1 * twist + slice]);
const dist2 = (urtodf, urftodlf, frtobr, parity) =>
  Math.max(
    T.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity],
    T.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity],
  );

/**
 * Search one cube (in one axis/inverse view) for a solution shorter than
 * `bestLen`, spending at most `nodes` search nodes.
 * Returns { moves: number[] | null, nodes: number }.
 * `queueMax` caps the phase-1 queue; `phase1Frac` is the share of the node
 * budget spent enumerating phase-1 solutions (the rest goes to phase 2).
 */
export function searchVariant(cube, { nodes, bestLen = 23, queueMax = 256, phase1Frac = 0.3 } = {}) {
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const frtobr0 = COORD.FRtoBR.get(cube);
  const slice0 = (frtobr0 / 24) | 0;
  const parity0 = cornerParity(cube);
  const urftodlf0 = COORD.URFtoDLF.get(cube);
  const urtoul0 = COORD.URtoUL.get(cube);
  const ubtodf0 = COORD.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let spent = 0;
  let stop = false;
  const phase1Budget = Math.floor(nodes * phase1Frac);

  // ---- phase 2: IDA* inside the subgroup, for one phase-1 prefix ----
  // coords after the phase-1 prefix are passed in; tries d2 from d2min upward.
  function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
    if (++spent > nodes) { stop = true; return false; }
    if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
    if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, T.URtoDF[urtodf * 18 + m], T.URFtoDLF[urftodlf * 18 + m], T.FRtoBR[frtobr * 18 + m], PARITY_MOVE[parity][m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  // Replay a phase-1 prefix (path[0..d1)) to its phase-2 coordinates.
  function phase2Coords(d1) {
    let urftodlf = urftodlf0, frtobr = frtobr0, parity = parity0;
    let urtoul = urtoul0, ubtodf = ubtodf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urftodlf = T.URFtoDLF[urftodlf * 18 + m];
      frtobr = T.FRtoBR[frtobr * 18 + m];
      parity = PARITY_MOVE[parity][m];
      urtoul = T.URtoUL[urtoul * 18 + m];
      ubtodf = T.UBtoDF[ubtodf * 18 + m];
    }
    return { urtodf: T.merge[urtoul * 336 + ubtodf], urftodlf, frtobr, parity, last: d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0 };
  }

  // ---- phase 1: collect solutions into the queue ----
  const queue = []; // { moves: Int8Array, d1, d2min, bound }
  function collect(togo, flip, twist, slice, last, depth) {
    if (++spent > phase1Budget) { stop = true; return; }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) {
        const c = phase2Coords(depth);
        const d2min = dist2(c.urtodf, c.urftodlf, c.frtobr, c.parity);
        if (depth + d2min < bestLen) {
          queue.push({ moves: Int8Array.from(path.subarray(0, depth)), d1: depth, d2min, bound: depth + d2min });
        }
      }
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      collect(togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0, depth + 1);
      if (stop || queue.length >= queueMax) return;
    }
  }

  // Enumerate phase-1 depths from the lower bound upward, collecting the queue.
  const d1min = dist1(flip0, twist0, slice0);
  for (let d1 = d1min; d1 < bestLen && !stop && queue.length < queueMax; d1++) {
    collect(d1, flip0, twist0, slice0, 6, 0);
  }
  stop = false;

  // ---- phase 2: try the queued prefixes, most promising first ----
  queue.sort((a, b) => a.bound - b.bound || a.d1 - b.d1);
  for (const q of queue) {
    if (stop) break;
    if (q.bound >= bestLen) continue; // cannot beat the current best
    // restore the phase-1 prefix into path[]
    for (let i = 0; i < q.d1; i++) path[i] = q.moves[i];
    const c = phase2Coords(q.d1);
    for (let d2 = q.d2min; q.d1 + d2 < bestLen; d2++) {
      if (phase2(q.d1, d2, c.urtodf, c.urftodlf, c.frtobr, c.parity, c.last)) {
        best = Array.from(path.subarray(0, q.d1 + d2));
        bestLen = q.d1 + d2;
        break;
      }
      if (stop) break;
    }
  }

  return { moves: best, nodes: Math.min(spent, nodes), bestLen };
}

/** Lower bound on the phase-1 depth of a cube (for ordering the axes). */
export function phase1LowerBound(cube) {
  const flip = COORD.flip.get(cube);
  const twist = COORD.twist.get(cube);
  const slice = (COORD.FRtoBR.get(cube) / 24) | 0;
  return Math.max(T.sliceFlip[N_SLICE1 * flip + slice], T.sliceTwist[N_SLICE1 * twist + slice]);
}
