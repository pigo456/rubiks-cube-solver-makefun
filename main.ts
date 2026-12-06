// My entry for make.fun's "Build the best Rubik's Cube solver, 6 December 2026".
// Kociemba's two-phase algorithm on typed arrays: phase 1 by iterative deepening into <U, D, R2, F2, L2, B2>, then
// phase 2 inside the moves left, keeping the shortest solution found within a fixed node budget. Deterministic: it
// counts nodes, never the clock.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const IN = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const FACES = 'URFDLB';
// cp, co (corners) and ep, eo (edges) for one clockwise quarter turn of U R F D L B.
const BASIC = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

// The 18 moves: face * 3 + power (0 quarter, 1 half, 2 counter-quarter).
const M18 = [];
for (let f = 0; f < 6; f++) {
  let cp = [0, 1, 2, 3, 4, 5, 6, 7];
  let co = [0, 0, 0, 0, 0, 0, 0, 0];
  let ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  let eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const B = BASIC[f];
  for (let p = 0; p < 3; p++) {
    const ncp = new Array(8); const nco = new Array(8);
    const nep = new Array(12); const neo = new Array(12);
    for (let to = 0; to < 8; to++) { const s = B.cp[to]; ncp[to] = cp[s]; nco[to] = (co[s] + B.co[to]) % 3; }
    for (let to = 0; to < 12; to++) { const s = B.ep[to]; nep[to] = ep[s]; neo[to] = (eo[s] + B.eo[to]) % 2; }
    cp = ncp; co = nco; ep = nep; eo = neo;
    M18.push({ cp, co, ep, eo });
  }
}

const FACE = new Int8Array(18);
for (let m = 0; m < 18; m++) FACE[m] = (m / 3) | 0;
const MOVE_NAME = [];
for (let m = 0; m < 18; m++) MOVE_NAME.push(FACES[FACE[m]] + ['', '2', "'"][m % 3]);

const fct = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [fct('U', 9), fct('R', 1), fct('F', 3)], [fct('U', 7), fct('F', 1), fct('L', 3)],
  [fct('U', 1), fct('L', 1), fct('B', 3)], [fct('U', 3), fct('B', 1), fct('R', 3)],
  [fct('D', 3), fct('F', 9), fct('R', 7)], [fct('D', 1), fct('L', 9), fct('F', 7)],
  [fct('D', 7), fct('B', 9), fct('L', 7)], [fct('D', 9), fct('R', 9), fct('B', 7)],
];
const EDGE_FACELET = [
  [fct('U', 6), fct('R', 2)], [fct('U', 8), fct('F', 2)], [fct('U', 4), fct('L', 2)], [fct('U', 2), fct('B', 2)],
  [fct('D', 6), fct('R', 8)], [fct('D', 2), fct('F', 8)], [fct('D', 4), fct('L', 8)], [fct('D', 8), fct('B', 8)],
  [fct('F', 6), fct('R', 4)], [fct('F', 4), fct('L', 6)], [fct('B', 6), fct('L', 4)], [fct('B', 4), fct('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

/** The cubie state a 54-letter facelet string names, or null. */
function fromFacelets(s) {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const cp = new Array(8); const co = new Array(8); const ep = new Array(12); const eo = new Array(12);
  const seenC = new Set();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const c1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const c2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === c1 && cc[2] === c2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j); cp[i] = j; co[i] = ori;
  }
  const seenE = new Set();
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j); ep[i] = j; eo[i] = o;
  }
  return { cp, co, ep, eo };
}

const Cnk = (n, k) => {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1);
  return Math.round(r);
};
const FACT = [1];
for (let i = 1; i <= 10; i++) FACT[i] = FACT[i - 1] * i;

function permIdx(a) {
  const n = a.length;
  let idx = 0;
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (a[j] < a[i]) c++;
    idx += c * FACT[n - 1 - i];
  }
  return idx;
}
function permUnidx(idx, n) {
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const a = new Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(idx / FACT[n - 1 - i]);
    idx -= k * FACT[n - 1 - i];
    a[i] = avail[k];
    avail.splice(k, 1);
  }
  return a;
}
function combIdx(pos) {
  let r = 0;
  for (let i = 0; i < pos.length; i++) r += Cnk(pos[i], i + 1);
  return r;
}
function combUnidx(rank, k, n) {
  const out = new Array(k);
  let r = rank;
  for (let i = k; i >= 1; i--) {
    let p = n - 1;
    while (Cnk(p, i) > r) p--;
    out[i - 1] = p;
    r -= Cnk(p, i);
  }
  return out;
}

const encTwist = (co) => { let v = 0; for (let i = 0; i < 7; i++) v = v * 3 + co[i]; return v; };
const decTwist = (v) => {
  const co = new Array(8);
  let s = 0;
  for (let i = 6; i >= 0; i--) { co[i] = v % 3; v = (v / 3) | 0; s += co[i]; }
  co[7] = (3 - (s % 3)) % 3;
  return co;
};
const encFlip = (eo) => { let v = 0; for (let i = 0; i < 11; i++) v = v * 2 + eo[i]; return v; };
const decFlip = (v) => {
  const eo = new Array(12);
  let s = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = v % 2; v = (v / 2) | 0; s += eo[i]; }
  eo[11] = s % 2;
  return eo;
};
/** The slots the four slice edges (FR, FL, BL, BR) sit in; 8..11 when solved. */
const encSlice = (ep) => {
  const pos = [];
  for (let j = 0; j < 12; j++) if (ep[j] >= 8) pos.push(j);
  return combIdx(pos);
};
const SLICE_GOAL = combIdx([8, 9, 10, 11]);

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_CP = 40320;
const N_EP = 40320;
const N_SP = 24;

const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN2 = new Uint8Array(18);
for (const m of MOVES2) IN2[m] = 1;

const NEXT1 = [];
for (let last = 0; last < 7; last++) {
  const out = [];
  for (let face = 0; face < 6; face++) {
    if (last === 6 || (face !== last && face !== last - 3)) for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  }
  NEXT1.push(Int8Array.from(out));
}
const NEXT2 = [];
for (let last = 0; last < 7; last++) {
  NEXT2.push(Int8Array.from(MOVES2.filter((m) => last === 6 || (FACE[m] !== last && FACE[m] !== last - 3))));
}

function bfsPair(nA, nB, tA, tB, goal, phase2) {
  const dist = new Uint8Array(nA * nB).fill(255);
  const queue = new Int32Array(nA * nB);
  let head = 0;
  let tail = 0;
  dist[goal] = 0;
  queue[tail++] = goal;
  const count = phase2 ? MOVES2.length : 18;
  while (head < tail) {
    const cur = queue[head++];
    const a = (cur / nB) | 0;
    const b = cur - a * nB;
    const d = dist[cur] + 1;
    for (let k = 0; k < count; k++) {
      const m = phase2 ? MOVES2[k] : k;
      const ni = tA[a * 18 + m] * nB + tB[b * 18 + m];
      if (dist[ni] === 255) { dist[ni] = d; queue[tail++] = ni; }
    }
  }
  return dist;
}

let T = null;

export function initTables() {
  if (T !== null) return;
  const twist = new Uint16Array(N_TWIST * 18);
  for (let i = 0; i < N_TWIST; i++) {
    const co = decTwist(i);
    for (let m = 0; m < 18; m++) {
      const mm = M18[m];
      const nco = new Array(8);
      for (let to = 0; to < 8; to++) { const s = mm.cp[to]; nco[to] = (co[s] + mm.co[to]) % 3; }
      twist[i * 18 + m] = encTwist(nco);
    }
  }
  const flip = new Uint16Array(N_FLIP * 18);
  for (let i = 0; i < N_FLIP; i++) {
    const eo = decFlip(i);
    for (let m = 0; m < 18; m++) {
      const mm = M18[m];
      const neo = new Array(12);
      for (let to = 0; to < 12; to++) { const s = mm.ep[to]; neo[to] = (eo[s] + mm.eo[to]) % 2; }
      flip[i * 18 + m] = encFlip(neo);
    }
  }
  const slice = new Uint16Array(N_SLICE * 18);
  for (let i = 0; i < N_SLICE; i++) {
    const pos = combUnidx(i, 4, 12);
    const inSet = new Uint8Array(12);
    for (const p of pos) inSet[p] = 1;
    for (let m = 0; m < 18; m++) {
      const mm = M18[m];
      const np = [];
      for (let to = 0; to < 12; to++) if (inSet[mm.ep[to]]) np.push(to);
      slice[i * 18 + m] = combIdx(np);
    }
  }
  const cp = new Uint16Array(N_CP * 18);
  for (let i = 0; i < N_CP; i++) {
    const a = permUnidx(i, 8);
    for (let m = 0; m < 18; m++) {
      const mm = M18[m];
      const na = new Array(8);
      for (let to = 0; to < 8; to++) na[to] = a[mm.cp[to]];
      cp[i * 18 + m] = permIdx(na);
    }
  }
  // Inside <U, D, R2, F2, L2, B2> the UD edges keep slots 0..7 and the slice edges slots 8..11.
  const ep = new Uint16Array(N_EP * 18);
  for (let i = 0; i < N_EP; i++) {
    const a = permUnidx(i, 8);
    for (const m of MOVES2) {
      const mm = M18[m];
      const na = new Array(8);
      for (let to = 0; to < 8; to++) na[to] = a[mm.ep[to]];
      ep[i * 18 + m] = permIdx(na);
    }
  }
  const sp = new Uint16Array(N_SP * 18);
  for (let i = 0; i < N_SP; i++) {
    const a = permUnidx(i, 4);
    for (const m of MOVES2) {
      const mm = M18[m];
      const na = new Array(4);
      for (let k = 0; k < 4; k++) na[k] = a[mm.ep[8 + k] - 8];
      sp[i * 18 + m] = permIdx(na);
    }
  }
  const p1a = bfsPair(N_TWIST, N_SLICE, twist, slice, 0 * N_SLICE + SLICE_GOAL, false);
  const p1b = bfsPair(N_FLIP, N_SLICE, flip, slice, 0 * N_SLICE + SLICE_GOAL, false);
  const p2a = bfsPair(N_CP, N_SP, cp, sp, 0, true);
  const p2b = bfsPair(N_EP, N_SP, ep, sp, 0, true);
  T = { twist, flip, slice, cp, ep, sp, p1a, p1b, p2a, p2b };
}

// ---------------------------------------------------------------- the search

/**
 * The shortest solution of `cube` the search finds: phase 1 by iterative deepening into <U, D, R2, F2, L2, B2>, then
 * for each phase-1 path phase 2 inside the moves left. With `first` it stops at its first solution; otherwise it
 * keeps tightening the bound until `nodes` search nodes are spent. {moves, nodes}.
 */
export function solve(cube, maxLength, nodes, first) {
  initTables();
  const { twist, flip, slice, cp, ep, sp, p1a, p1b, p2a, p2b } = T;

  const flip0 = encFlip(cube.eo);
  const twist0 = encTwist(cube.co);
  const slice0 = encSlice(cube.ep);
  // The cubie state along the phase-1 path, one slot per depth, so that a phase-1 leaf has its corners and edges to
  // index phase 2 with (a quarter turn of R, F, L or B leaves <U, D, R2, F2, L2, B2>, so the phase-2 coordinates
  // are only meaningful once phase 1 is over).
  const cpS = new Int8Array(64 * 8);
  const coS = new Int8Array(64 * 8);
  const epS = new Int8Array(64 * 12);
  const eoS = new Int8Array(64 * 12);
  for (let i = 0; i < 8; i++) { cpS[i] = cube.cp[i]; coS[i] = cube.co[i]; }
  for (let i = 0; i < 12; i++) { epS[i] = cube.ep[i]; eoS[i] = cube.eo[i]; }

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const h1 = (fl, tw, sl) => Math.max(p1a[tw * N_SLICE + sl], p1b[fl * N_SLICE + sl]);
  const h2 = (a, b, s) => Math.max(p2a[a * N_SP + s], p2b[b * N_SP + s]);

  function phase2(depth, togo, c, e, s, last) {
    if (++spent > nodes) { stop = true; return false; }
    if (togo === 0) return c === 0 && e === 0 && s === 0;
    if (h2(c, e, s) > togo) return false;
    const nxt = NEXT2[last];
    for (let k = 0; k < nxt.length; k++) {
      const m = nxt[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, cp[c * 18 + m], ep[e * 18 + m], sp[s * 18 + m], FACE[m])) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(depth) {
    const b = depth * 8;
    const e12 = depth * 12;
    const c = permIdx([cpS[b], cpS[b + 1], cpS[b + 2], cpS[b + 3], cpS[b + 4], cpS[b + 5], cpS[b + 6], cpS[b + 7]]);
    const e = permIdx([epS[e12], epS[e12 + 1], epS[e12 + 2], epS[e12 + 3], epS[e12 + 4], epS[e12 + 5], epS[e12 + 6], epS[e12 + 7]]);
    const s = permIdx([epS[e12 + 8] - 8, epS[e12 + 9] - 8, epS[e12 + 10] - 8, epS[e12 + 11] - 8]);
    const last = depth === 0 ? 6 : FACE[path[depth - 1]];
    const floor = h2(c, e, s);
    for (let t = floor; depth + t < bestLen; t++) {
      if (phase2(depth, t, c, e, s, last)) {
        best = Array.from(path.subarray(0, depth + t));
        bestLen = depth + t;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, fl, tw, sl, last) {
    if (++spent > nodes) { stop = true; return; }
    if (togo === 0) {
      if (p1a[tw * N_SLICE + sl] === 0 && p1b[fl * N_SLICE + sl] === 0 && (depth === 0 || IN2[path[depth - 1]] === 0)) startPhase2(depth);
      return;
    }
    if (h1(fl, tw, sl) > togo) return;
    const nxt = NEXT1[last];
    const pb = depth * 8;
    const nb = (depth + 1) * 8;
    const pe = depth * 12;
    const ne = (depth + 1) * 12;
    for (let k = 0; k < nxt.length; k++) {
      const m = nxt[k];
      const mm = M18[m];
      for (let to = 0; to < 8; to++) {
        const src = mm.cp[to];
        cpS[nb + to] = cpS[pb + src];
        coS[nb + to] = (coS[pb + src] + mm.co[to]) % 3;
      }
      for (let to = 0; to < 12; to++) {
        const src = mm.ep[to];
        epS[ne + to] = epS[pe + src];
        eoS[ne + to] = (eoS[pe + src] + mm.eo[to]) % 2;
      }
      path[depth] = m;
      phase1(depth + 1, togo - 1, flip[fl * 18 + m], twist[tw * 18 + m], slice[sl * 18 + m], FACE[m]);
      if (stop) return;
    }
  }

  let tightening = true;
  while (tightening && !stop) {
    const before = bestLen;
    for (let k = 0; k < bestLen && !stop; k++) phase1(0, k, flip0, twist0, slice0, 6);
    tightening = bestLen < before;
  }
  return { moves: best, nodes: Math.min(spent, nodes) };
}

// ---------------------------------------------------------------- the run

const FIRST_NODES = 3000000;
const IMPROVE_NODES = 14000000;
const FALLBACK_NODES = 60000000;

initTables();
for (const id of readdirSync(IN).sort()) {
  const cube = fromFacelets(readFileSync(join(IN, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  let r = solve(cube, 22, FIRST_NODES, true);
  let moves = r.moves;
  if (moves === null) moves = solve(cube, 22, FALLBACK_NODES, true).moves;
  if (moves !== null) {
    const better = solve(cube, moves.length - 1, IMPROVE_NODES, false);
    if (better.moves !== null && better.moves.length < moves.length) moves = better.moves;
  }
  mkdirSync(join(OUT, id), { recursive: true });
  writeFileSync(join(OUT, id, 'solution.txt'), (moves ?? []).map((m) => MOVE_NAME[m]).join(' ') + '\n');
}
