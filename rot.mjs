// Whole-cube rotations, for the 6-way axis search.
// A facelet is a position (x,y,z) plus an outward normal; a rotation moves both.
// rotateFacelets permutes the facelets AND relabels their colours, so the result
// is a valid Kociemba facelet string for the same cube seen from a new axis:
//   RL: old R face becomes the new U face (rotation about the F axis)
//   FB: old F face becomes the new U face (rotation about the R axis)
// remapMoves maps a solution found on the rotated cube back to the original faces.
// inverseCube / invertMoves handle the inverse-cube search: a solution M of the
// inverse cube gives M^-1 as a solution of the original cube.

export const FACES = 'URFDLB';
const NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
function posOf(f, n) {
  const row = ((n - 1) / 3) | 0, col = (n - 1) % 3;
  switch (f) {
    case 0: return [col - 1, 1, row - 1];       // U
    case 1: return [1, 1 - row, 1 - col];      // R
    case 2: return [col - 1, 1 - row, 1];      // F
    case 3: return [col - 1, -1, 1 - row];     // D
    case 4: return [-1, 1 - row, col - 1];     // L
    case 5: return [1 - col, 1 - row, -1];     // B
  }
}
function indexOf(p, nrm) {
  const [x, y, z] = p;
  const [nx, ny, nz] = nrm;
  if (ny === 1) return 0 * 9 + (z + 1) * 3 + (x + 1);
  if (nx === 1) return 1 * 9 + (1 - y) * 3 + (1 - z);
  if (nz === 1) return 2 * 9 + (1 - y) * 3 + (x + 1);
  if (ny === -1) return 3 * 9 + (1 - z) * 3 + (x + 1);
  if (nx === -1) return 4 * 9 + (1 - y) * 3 + (z + 1);
  return 5 * 9 + (1 - y) * 3 + (1 - x);
}
const ROTS = {
  UD: (x, y, z) => [x, y, z],
  RL: (x, y, z) => [-y, x, z],
  FB: (x, y, z) => [x, z, -y],
};
// old face -> new face under each rotation
const FACE_MAP = {
  UD: { U: 'U', R: 'R', F: 'F', D: 'D', L: 'L', B: 'B' },
  RL: { R: 'U', U: 'L', L: 'D', D: 'R', F: 'F', B: 'B' },
  FB: { F: 'U', U: 'B', B: 'D', D: 'F', R: 'R', L: 'L' },
};
const PERMS = {};
function permFor(rot) {
  if (PERMS[rot]) return PERMS[rot];
  const R = ROTS[rot];
  const p = new Array(54);
  for (let i = 0; i < 54; i++) {
    const f = (i / 9) | 0;
    p[i] = indexOf(R(...posOf(f, (i % 9) + 1)), R(...NORMALS[f]));
  }
  PERMS[rot] = p;
  return p;
}
export function rotateFacelets(s, rot) {
  const p = permFor(rot);
  const map = FACE_MAP[rot];
  const out = new Array(54);
  for (let i = 0; i < 54; i++) out[p[i]] = map[s[i]];
  return out.join('');
}
export function remapMoves(moves, rot) {
  const inv = {};
  for (const k in FACE_MAP[rot]) inv[FACE_MAP[rot][k]] = k;
  return moves.map((m) => {
    const f = (m / 3) | 0, pw = m % 3;
    return FACES.indexOf(inv[FACES[f]]) * 3 + pw;
  });
}
export function inverseCube(c) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[c.cp[i]] = i; co[c.cp[i]] = (3 - c.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[c.ep[i]] = i; eo[c.ep[i]] = c.eo[i]; }
  return { cp, co, ep, eo };
}
export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => {
    const f = (m / 3) | 0, p = m % 3;
    return f * 3 + (p === 0 ? 2 : p === 2 ? 0 : 1);
  });
}
