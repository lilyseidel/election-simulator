// Counting engine: no drawing code here. Every rule reads the same sincere rankings.
export const SEATS = 435, PER = 41, N = SEATS * PER;
export const TREES = ['Cherry', 'Oak', 'Spruce', 'Plum', 'Willow'];

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Position along a space-filling curve, so voters close in opinion get close numbers.
function hilbert(x, y) {
  const n = 256;
  let px = Math.min(n - 1, Math.max(0, ((x + 1.6) / 3.2 * n) | 0));
  let py = Math.min(n - 1, Math.max(0, ((y + 1.6) / 3.2 * n) | 0));
  let d = 0;
  for (let s = n / 2; s > 0; s = s >> 1) {
    const rx = (px & s) > 0 ? 1 : 0, ry = (py & s) > 0 ? 1 : 0;
    d += s * s * ((3 * rx) ^ ry);
    if (ry === 0) {
      if (rx === 1) { px = n - 1 - px; py = n - 1 - py; }
      const t = px; px = py; py = t;
    }
  }
  return d / (n * n);
}

// crowds: [{x, y, s, w}] centre, spread and share of the electorate.
export function makeVoters(crowds, seed = 7, divide = 1) {
  const r = rng(seed), x = new Float32Array(N), y = new Float32Array(N);
  const home = new Float32Array(N), luck = new Float32Array(N);
  const total = crowds.reduce((a, c) => a + c.w, 0);
  const mx = crowds.reduce((a, c) => a + c.x * c.w, 0) / total;
  const my = crowds.reduce((a, c) => a + c.y * c.w, 0) / total;
  for (let i = 0; i < N; i++) {
    let pick = r() * total, c = crowds[0];
    for (const k of crowds) { c = k; pick -= k.w; if (pick <= 0) break; }
    const m = Math.sqrt(-2 * Math.log(1 - r())), a = 6.283185307 * r();
    x[i] = mx + (c.x - mx) * divide + m * Math.cos(a) * c.s;
    y[i] = my + (c.y - my) * divide + m * Math.sin(a) * c.s;
    luck[i] = r();
  }
  // Rank of each voter along the curve, scaled 0..1.
  const key = new Float32Array(N), order = new Uint32Array(N);
  for (let i = 0; i < N; i++) { key[i] = hilbert(x[i], y[i]) + luck[i] * 1e-5; order[i] = i; }
  order.sort((p, q) => key[p] - key[q]);
  for (let i = 0; i < N; i++) home[order[i]] = i / N;
  return { n: N, x, y, home, luck };
}

// Nearest candidate first. Returns n*k candidate indexes and distances.
export function rankAll(v, cands) {
  const n = v.n, k = cands.length, rank = new Uint8Array(n * k), dist = new Float32Array(n * k);
  const d = new Float64Array(k), o = new Uint8Array(k);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < k; c++) {
      const dx = v.x[i] - cands[c].x, dy = v.y[i] - cands[c].y;
      d[c] = dx * dx + dy * dy;
      let j = c;
      while (j > 0 && d[o[j - 1]] > d[c]) { o[j] = o[j - 1]; j--; }
      o[j] = c;
    }
    for (let c = 0; c < k; c++) { rank[i * k + c] = o[c]; dist[i * k + c] = Math.sqrt(d[c]); }
  }
  return { n, k, rank, dist };
}

const top = (counts, alive) => {
  let b = -1;
  counts.forEach((c, i) => { if ((!alive || alive[i]) && (b < 0 || c > counts[b])) b = i; });
  return b;
};
const zeros = k => Array(k).fill(0);

function countAmong(b, alive) {
  const counts = zeros(b.k), assign = new Uint8Array(b.n);
  for (let i = 0; i < b.n; i++)
    for (let r = 0; r < b.k; r++) {
      const c = b.rank[i * b.k + r];
      if (alive[c]) { counts[c]++; assign[i] = c; break; }
    }
  return { counts, assign };
}

export function plurality(b) {
  const { counts, assign } = countAmong(b, zeros(b.k).map(() => true));
  return { winner: top(counts), steps: [{ kind: 'all', counts, assign, out: [] }] };
}

export function runoff(b) {
  const first = plurality(b), s = first.steps[0];
  if (s.counts[first.winner] * 2 > b.n || b.k < 3) return first;
  const order = s.counts.map((_, i) => i).sort((p, q) => s.counts[q] - s.counts[p] || p - q);
  const alive = s.counts.map((_, i) => i === order[0] || i === order[1]);
  const { counts, assign } = countAmong(b, alive);
  return { winner: top(counts, alive), steps: [s, { kind: 'final', counts, assign, out: order.slice(2), cut: order.slice(2) }] };
}

export function ranked(b) {
  const alive = zeros(b.k).map(() => true), steps = [], out = [];
  let cut = [];
  for (;;) {
    const { counts, assign } = countAmong(b, alive), w = top(counts, alive);
    steps.push({ kind: 'round', counts, assign, out: out.slice(), cut });
    if (counts[w] * 2 > b.n || alive.filter(Boolean).length <= 2) return { winner: w, steps };
    let low = -1;
    counts.forEach((c, i) => { if (alive[i] && (low < 0 || c <= counts[low])) low = i; });
    alive[low] = false; out.push(low); cut = [low];
  }
}

export function pairs(b) {
  const m = Array.from({ length: b.k }, () => zeros(b.k));
  for (let i = 0; i < b.n; i++)
    for (let p = 0; p < b.k; p++) {
      const a = b.rank[i * b.k + p];
      for (let q = p + 1; q < b.k; q++) m[a][b.rank[i * b.k + q]]++;
    }
  return m;
}

export function headToHead(b) {
  const m = pairs(b), steps = [];
  let winner = -1;
  for (let a = 0; a < b.k; a++) if (m[a].every((v, c) => c === a || v > m[c][a])) winner = a;
  for (let p = 0; p < b.k; p++) for (let q = p + 1; q < b.k; q++) {
    const alive = zeros(b.k).map((_, i) => i === p || i === q);
    const { counts, assign } = countAmong(b, alive);
    steps.push({ kind: 'pair', pair: [p, q], counts, assign, out: zeros(b.k).map((_, i) => i).filter(i => !alive[i]) });
  }
  return { winner, steps, matrix: m };
}

export function approval(b, reach, luck) {
  const counts = zeros(b.k), assign = new Uint8Array(b.n);
  let marks = 0;
  for (let i = 0; i < b.n; i++) {
    let yes = 1;
    while (yes < b.k && b.dist[i * b.k + yes] <= reach) yes++;
    for (let r = 0; r < yes; r++) counts[b.rank[i * b.k + r]]++;
    marks += yes;
    assign[i] = b.rank[i * b.k + Math.min(yes - 1, (luck ? luck[i] : 0) * yes | 0)];
  }
  return { winner: top(counts), steps: [{ kind: 'marks', counts, assign, out: [], marks: marks / b.n }] };
}

export function borda(b, luck) {
  const counts = zeros(b.k), assign = new Uint8Array(b.n), all = b.k * (b.k - 1) / 2;
  for (let i = 0; i < b.n; i++) {
    let pick = (luck ? luck[i] : 0) * all, put = -1;
    for (let r = 0; r < b.k; r++) {
      const c = b.rank[i * b.k + r], p = b.k - 1 - r;
      counts[c] += p; pick -= p;
      if (put < 0 && pick < 0) put = c;
    }
    assign[i] = put < 0 ? b.rank[i * b.k] : put;
  }
  return { winner: top(counts), steps: [{ kind: 'points', counts, assign, out: [], max: b.n * (b.k - 1) }] };
}

/* ---------- Many seats ---------- */

// Sainte-Laguë: each seat goes to the largest votes / (2 * seats so far + 1).
export function sainteLague(votes, seats, start) {
  const s = start ? start.slice() : zeros(votes.length);
  for (let i = 0; i < seats; i++) {
    let b = -1, q = -1;
    votes.forEach((v, p) => { const x = v / (2 * s[p] + 1); if (v > 0 && x > q) { q = x; b = p; } });
    if (b < 0) break;
    s[b]++;
  }
  return s;
}

// Slice voters into equal districts. sort 0 = scattered at random, 1 = like lives with like.
export function districts(v, sort) {
  const key = new Float32Array(v.n), o = new Uint32Array(v.n);
  for (let i = 0; i < v.n; i++) { key[i] = sort * v.home[i] + (1 - sort) * v.luck[i]; o[i] = i; }
  return o.sort((p, q) => key[p] - key[q]);
}

function sub(b, ids) {
  const rank = new Uint8Array(ids.length * b.k);
  ids.forEach((id, j) => { for (let r = 0; r < b.k; r++) rank[j * b.k + r] = b.rank[id * b.k + r]; });
  return { n: ids.length, k: b.k, rank };
}

function finish(b, seatParty, voterSeat, heard) {
  const seats = zeros(b.k), votes = zeros(b.k);
  let h = 0;
  seatParty.forEach(p => seats[p]++);
  for (let i = 0; i < b.n; i++) { votes[b.rank[i * b.k]]++; h += heard[i]; }
  const gap = Math.sqrt(0.5 * seats.reduce((a, s, p) => a + (100 * s / seatParty.length - 100 * votes[p] / b.n) ** 2, 0));
  return { seats, votes, seatParty, voterSeat, heard, heardShare: h / b.n, gap };
}

export function districtSeats(b, order, how) {
  const seatParty = [], voterSeat = new Int16Array(b.n), heard = new Uint8Array(b.n);
  for (let d = 0; d < SEATS; d++) {
    const ids = order.subarray(d * PER, d * PER + PER), s = sub(b, ids);
    const res = how === 'ranked' ? ranked(s) : plurality(s), last = res.steps[res.steps.length - 1];
    seatParty.push(res.winner);
    ids.forEach((id, j) => { voterSeat[id] = d; heard[id] = last.assign[j] === res.winner ? 1 : 0; });
  }
  return finish(b, seatParty, voterSeat, heard);
}

export function fiveSeat(b, order) {
  const seatParty = [], voterSeat = new Int16Array(b.n), heard = new Uint8Array(b.n);
  for (let d = 0; d < SEATS / 5; d++) {
    const ids = order.subarray(d * PER * 5, (d + 1) * PER * 5), votes = zeros(b.k);
    ids.forEach(id => votes[b.rank[id * b.k]]++);
    const won = sainteLague(votes, 5), mine = zeros(b.k).map(() => []);
    won.forEach((s, p) => { for (let j = 0; j < s; j++) { mine[p].push(seatParty.length); seatParty.push(p); } });
    const turn = zeros(b.k); let lost = 0;
    ids.forEach(id => {
      const p = b.rank[id * b.k];
      if (won[p]) { voterSeat[id] = mine[p][turn[p]++ % won[p]]; heard[id] = 1; }
      else voterSeat[id] = d * 5 + (lost++ % 5);
    });
  }
  return finish(b, seatParty, voterSeat, heard);
}

function spread(b, seats) {
  const seatParty = [], start = [];
  seats.forEach((s, p) => { start[p] = seatParty.length; for (let j = 0; j < s; j++) seatParty.push(p); });
  const voterSeat = new Int16Array(b.n), heard = new Uint8Array(b.n), turn = zeros(b.k);
  for (let i = 0; i < b.n; i++) {
    const p = b.rank[i * b.k];
    if (seats[p]) { voterSeat[i] = start[p] + turn[p]++ % seats[p]; heard[i] = 1; } else voterSeat[i] = -1;
  }
  return finish(b, seatParty, voterSeat, heard);
}

const overBar = (votes, n, bar) => {
  const ok = votes.map(v => (v / n >= bar ? v : 0));
  return ok.some(Boolean) ? ok : votes;
};

export function proportional(b, bar = 0) {
  return spread(b, sainteLague(overBar(plurality(b).steps[0].counts, b.n, bar), SEATS));
}

// 217 district winners first, then 218 list seats that pull the total back towards the vote.
export function mixed(b, order, bar = 0) {
  const local = 217, size = b.n / local, won = zeros(b.k);
  for (let d = 0; d < local; d++) {
    const c = zeros(b.k);
    for (let i = Math.floor(d * size); i < Math.floor((d + 1) * size); i++) c[b.rank[order[i] * b.k]]++;
    won[top(c)]++;
  }
  const votes = plurality(b).steps[0].counts;
  return Object.assign(spread(b, sainteLague(overBar(votes, b.n, bar), SEATS - local, won)), { local: won });
}

export const ONE = [
  { id: 'plurality', name: 'Most votes', run: w => plurality(w.b) },
  { id: 'runoff', name: 'Two-round runoff', run: w => runoff(w.b) },
  { id: 'ranked', name: 'Ranked choice', run: w => ranked(w.b) },
  { id: 'pairs', name: 'Head to head', run: w => headToHead(w.b) },
  { id: 'approval', name: 'Approval', run: w => approval(w.b, w.reach, w.v.luck) },
  { id: 'borda', name: 'Points by rank', run: w => borda(w.b, w.v.luck) }
];
export const MANY = [
  { id: 'districts', name: 'Districts, most votes', run: w => districtSeats(w.b, w.order, 'plurality') },
  { id: 'districts-ranked', name: 'Districts, ranked choice', run: w => districtSeats(w.b, w.order, 'ranked') },
  { id: 'five', name: 'Five-seat districts', run: w => fiveSeat(w.b, w.order) },
  { id: 'mixed', name: 'Mixed member', run: w => mixed(w.b, w.order, w.bar) },
  { id: 'proportional', name: 'Proportional', run: w => proportional(w.b, w.bar) }
];
