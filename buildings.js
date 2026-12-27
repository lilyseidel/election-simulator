// Procedural architecture, in metres. Every shape records its faces, a hatch
// coordinate (which way the engraver's lines run) and its outline edges.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';

export const WALL = 0, ROUND = 1, PANE = 2, LAMP = 3, GROUND = 5;

export class Mason {
  constructor() { this.p = []; this.n = []; this.h = []; this.k = []; this.a = []; this.e = []; this.f = []; this.m = new THREE.Matrix4(); this.stack = []; }
  at(x, y, z, turn, fn) {
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationY(turn));
    fn(); this.m = this.stack.pop();
  }
  put(v) { return v.applyMatrix4(this.m); }
  vert(v, n, h, k, a) { this.p.push(v.x, v.y, v.z); this.n.push(n.x, n.y, n.z); this.h.push(h); this.k.push(k); this.a.push(a); }
  line(a, b, fine = 9) {
    const u = this.put(new THREE.Vector3(...a)), v = this.put(new THREE.Vector3(...b));
    this.e.push(u.x, u.y, u.z, v.x, v.y, v.z); this.f.push(fine, fine);
  }
  poly(pts, k = WALL, a = 1, dir) { // convex, counter-clockwise
    const n = new THREE.Vector3().subVectors(pts[1], pts[0]).cross(new THREE.Vector3().subVectors(pts[2], pts[0])).normalize();
    const flat = Math.abs(n.y) > 0.6;
    const w = pts.map(p => this.put(p.clone())), wn = n.clone().transformDirection(this.m);
    const h = pts.map((p, i) => dir === 'x' ? p.x + p.z : flat ? w[i].z + w[i].x * 0.3 : w[i].y);
    for (let i = 1; i < pts.length - 1; i++) for (const j of [0, i, i + 1]) this.vert(w[j], wn, h[j], k, a);
  }
  box(x, y, z, w, h, d, o = {}) { // centred in x and z, standing on y
    const X = w / 2, Z = d / 2, V = (a, b, c) => new THREE.Vector3(x + a * X, y + b * h, z + c * Z);
    const F = [[[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], [[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], [[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], [[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]];
    for (const f of F) this.poly(f.map(c => V(...c)), o.k ?? WALL, o.a ?? 1, o.dir);
    if (o.edge === 0) return;
    const f = o.fine ?? Math.min(w, h, d) * 2, c = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
    for (let i = 0; i < 4; i++) {
      const [a, b] = c[i], [p, q] = c[(i + 1) % 4];
      this.line([x + a * X, y + h, z + b * Z], [x + p * X, y + h, z + q * Z], f);
      this.line([x + a * X, y, z + b * Z], [x + p * X, y, z + q * Z], f);
      this.line([x + a * X, y, z + b * Z], [x + a * X, y + h, z + b * Z], f);
    }
  }
  gable(x, y, z, w, h, d, over = 0.5) { // pediment facing +z
    const X = w / 2, Z = d / 2, V = (a, b, c) => new THREE.Vector3(x + a, y + b, z + c), t = 0.9;
    this.poly([V(-X, 0, Z - .7), V(X, 0, Z - .7), V(0, h, Z - .7)], WALL, .93);
    for (const s of [1, -1]) {
      const q = [V(s * (X + over), 0, Z), V(s * (X + over), 0, -Z), V(0, h + over * .5, -Z), V(0, h + over * .5, Z)];
      this.poly(s > 0 ? q : q.reverse(), WALL, .82, undefined);
      const r = [V(s * (X + over), -t * .3, Z), V(s * (X + over), 0.02, Z), V(0, h + over * .5, Z), V(0, h - t, Z)];
      this.poly(s > 0 ? r : r.reverse(), WALL, 1);
      this.line([x + s * (X + over), y, z + Z], [x, y + h + over * .5, z + Z]);
      this.line([x + s * (X - 1.2), y + .15, z + Z], [x, y + h - t, z + Z], 2);
      this.line([x + s * (X + over), y, z - Z], [x, y + h + over * .5, z - Z]);
    }
    this.line([x, y + h + over * .5, z - Z], [x, y + h + over * .5, z + Z]);
  }
  lathe(x, y, z, pts, seg = 48, o = {}) { // pts: [radius, height] from the bottom up
    const a0 = o.a0 ?? 0, a1 = o.a1 ?? Math.PI * 2, sn = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const dr = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dr, dy) || 1;
      sn.push([dy / l, -dr / l, l]);
    }
    const mix = (i, j) => (sn[j] && sn[i][0] * sn[j][0] + sn[i][1] * sn[j][1] > .75) ? [(sn[i][0] + sn[j][0]) / 2, (sn[i][1] + sn[j][1]) / 2] : sn[i];
    let arc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const lo = mix(i, i - 1), hi = mix(i, i + 1), next = arc + sn[i][2];
      for (let s = 0; s < seg; s++) {
        const t0 = a0 + (a1 - a0) * s / seg, t1 = a0 + (a1 - a0) * (s + 1) / seg, c = [];
        for (const [t, j, nn, ar] of [[t0, i, lo, arc], [t1, i, lo, arc], [t1, i + 1, hi, next], [t0, i + 1, hi, next]]) {
          const sx = Math.sin(t), cz = Math.cos(t), r = pts[j][0];
          c.push([this.put(new THREE.Vector3(x + sx * r, y + pts[j][1], z + cz * r)), new THREE.Vector3(sx * nn[0], nn[1], cz * nn[0]).normalize().transformDirection(this.m), o.lon ? t * (o.lon === true ? pts[0][0] : o.lon) : y + ar]);
        }
        for (const q of [0, 1, 2, 0, 2, 3]) this.vert(c[q][0], c[q][1], c[q][2], o.k ?? ROUND, o.a ?? 1);
      }
      arc = next;
    }
    for (const i of o.rings || []) this.ring(x, y + pts[i][1], z, pts[i][0], seg, o.fine ?? 6, a0, a1);
  }
  ring(x, y, z, r, seg = 48, fine = 6, a0 = 0, a1 = Math.PI * 2) {
    for (let s = 0; s < seg; s++) {
      const t0 = a0 + (a1 - a0) * s / seg, t1 = a0 + (a1 - a0) * (s + 1) / seg;
      this.line([x + Math.sin(t0) * r, y, z + Math.cos(t0) * r], [x + Math.sin(t1) * r, y, z + Math.cos(t1) * r], fine);
    }
  }
  column(x, y, z, r, h, seg = 14) {
    this.box(x, y, z, r * 2.7, r * .45, r * 2.7, { fine: r * 1.4 });
    this.lathe(x, y, z, [[r * 1.2, r * .45], [r * 1.2, r * .75], [r, r * .8], [r * .98, h * .4], [r * .84, h - r * 1.5]], seg, { lon: true });
    this.lathe(x, y, z, [[r * .84, h - r * 1.5], [r * .95, h - r * 1.3], [r * 1.35, h - r * .4]], seg, { a: .92 });
    this.box(x, y + h - r * .4, z, r * 2.8, r * .4, r * 2.8, { fine: r * 1.4 });
  }
  // Windows sit on the plane z = 0 and face +z.
  window(x, y, w, h, top) {
    const V = (a, b) => new THREE.Vector3(x + a, y + b, .07);
    this.poly([V(-w / 2, 0), V(w / 2, 0), V(w / 2, h), V(-w / 2, h)], PANE, .3);
    for (const s of [-1, 1]) this.box(x + s * (w / 2 + .14), y - .1, .1, .28, h + .2, .36, { fine: .5 });
    this.box(x, y - .4, .2, w + 1, .3, .6, { fine: .8 });
    this.box(x, y + h, .15, w + .7, .4, .46, { fine: .8 });
    this.line([x, y, .1], [x, y + h, .1], .35);
    for (const t of [.33, .66]) this.line([x - w / 2, y + h * t, .1], [x + w / 2, y + h * t, .1], .35);
    if (top === 'tri') this.gable(x, y + h + .62, .3, w + 1.1, .75, .7, .1);
    if (top === 'arc') this.at(x, y + h - .2, .1, 0, () => {
      const R = w * .95, n = 10, q = [];
      for (let i = 0; i <= n; i++) { const t = .62 + (Math.PI - 1.24) * i / n; q.push(new THREE.Vector3(Math.cos(t) * R, Math.sin(t) * R + .1, .5)); }
      this.poly(q, WALL, .95);
      for (let i = 0; i < n; i++) this.line(q[i].toArray(), q[i + 1].toArray(), .9);
      this.line(q[0].toArray(), q[n].toArray(), .9);
    });
    if (top) this.box(x, y + h + .4, .22, w + 1.2, .24, .7, { fine: .8 });
  }
  arch(x, y, w, h) {
    const q = [new THREE.Vector3(x - w / 2, y, .07), new THREE.Vector3(x + w / 2, y, .07)], n = 8;
    for (let i = 0; i <= n; i++) { const t = Math.PI * i / n; q.push(new THREE.Vector3(x + Math.cos(t) * w / 2, y + h - w / 2 + Math.sin(t) * w / 2, .07)); }
    this.poly(q, PANE, .3);
    for (let i = 0; i < q.length; i++) this.line(q[i].toArray(), q[(i + 1) % q.length].toArray(), .9);
  }
  rail(x, y, z, w, h = 1.4, every = 4.5) { // balustrade along x
    this.box(x, y, z, w, h * .2, .6, { fine: .9 });
    this.box(x, y + h * .2, z, w, h * .6, .24, { dir: 'x', a: .55, edge: 0 });
    this.box(x, y + h * .8, z, w, h * .2, .6, { fine: .9 });
    const n = Math.max(1, Math.round(w / every));
    for (let i = 0; i <= n; i++) this.box(x - w / 2 + w * i / n, y, z, .7, h * 1.06, .75, { fine: .9 });
  }
  railRound(x, y, z, w, d, h) {
    this.rail(x, y, z + d / 2, w, h); this.rail(x, y, z - d / 2, w, h);
    for (const s of [-1, 1]) this.at(x + s * w / 2, y, z, Math.PI / 2, () => this.rail(0, 0, 0, d, h));
  }
  steps(x, y, z, w, h, run, n) { // climbs towards -z, foot at z
    for (let i = 0; i < n; i++) this.box(x, y, z - run * (i + .5) / n - (run - run * (i + .5) / n) / 2 + 0, w, h * (i + 1) / n, run - run * i / n, { fine: 1.1 });
  }
  mesh(material, lineMaterial) {
    const g = new THREE.BufferGeometry(), put = (name, arr, s) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(arr), s));
    put('position', this.p, 3); put('normal', this.n, 3); put('aH', this.h, 1); put('aK', this.k, 1); put('aA', this.a, 1);
    const l = new THREE.BufferGeometry();
    l.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.e), 3));
    l.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(this.f), 1));
    const a = new THREE.Mesh(g, material), b = new THREE.LineSegments(l, lineMaterial);
    a.frustumCulled = b.frustumCulled = false;
    return [a, b];
  }
}

/* ---------- The White House: 51 m wide, eleven bays, north portico towards +z ---------- */
export function whiteHouse(m) {
  const W = 51, D = 26, H = 14.2;
  m.box(0, 0, 0, W + 1, 1.3, D + 1);
  m.box(0, 1.3, 0, W, H - 1.3, D, { a: 1 });
  m.box(0, H, 0, W + .5, 1.1, D + .5);            // frieze
  m.box(0, H + 1.1, 0, W + 2.2, .5, D + 2.2);     // cornice
  m.railRound(0, H + 1.6, 0, W + .6, D + .6, 1.6);
  m.box(0, H + 1.6, 0, W - 7, 2.6, D - 7);        // set-back third floor
  for (const s of [1, -1]) m.at(0, H + 2, s * (D - 7) / 2, s > 0 ? 0 : Math.PI, () => { for (let i = -4; i <= 4; i++) m.window(i * 4.5, 0.2, 1.2, 1.5); });
  { // hipped roof
    const a = (W - 6) / 2, b = (D - 6) / 2, y = H + 4.2, t = 2.4, V = (x, h, z) => new THREE.Vector3(x, y + h, z), r = a - b + 3;
    m.poly([V(-a, 0, b), V(a, 0, b), V(r, t, 2), V(-r, t, 2)], WALL, .7); m.poly([V(a, 0, -b), V(-a, 0, -b), V(-r, t, -2), V(r, t, -2)], WALL, .7);
    m.poly([V(a, 0, b), V(a, 0, -b), V(r, t, -2), V(r, t, 2)], WALL, .7); m.poly([V(-a, 0, -b), V(-a, 0, b), V(-r, t, 2), V(-r, t, -2)], WALL, .7);
    m.poly([V(-r, t, 2), V(r, t, 2), V(r, t, -2), V(-r, t, -2)], WALL, .75);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.line([sx * a, y, sz * b], [sx * r, y + t, sz * 2]);
    for (const sz of [-1, 1]) { m.line([-a, y, sz * b], [a, y, sz * b]); m.line([-r, y + t, sz * 2], [r, y + t, sz * 2]); }
  }
  for (const x of [-19, 19]) for (const z of [-5, 5]) { m.box(x, H + 3, z, 3.4, 5.4, 1.6); m.box(x, H + 8.4, z, 3.9, .5, 2.1); }
  m.lathe(0, H + 6.4, 0, [[.16, 0], [.1, 11]], 6, { a: .6 });
  // Fronts
  const front = (skip, bays) => {
    for (let i = -bays; i <= bays; i++) {
      const x = i * 4.5;
      if (!skip(i)) {
        m.window(x, 2.9, 1.5, 3.3, (i + 10) % 2 ? 'arc' : 'tri');
        m.window(x, 9.1, 1.5, 2.9, 'flat');
      }
    }
    for (let i = -bays; i <= bays + 1; i++) {
      const x = (i - .5) * 4.5;
      if (Math.abs(x) < 7 && skip(0)) continue;
      m.box(x, 1.3, .12, 1, H - 2.4, .4, { dir: 'x' }); m.box(x, H - 1.1, .2, 1.4, 1.1, .6, { fine: 1 }); m.box(x, 1.3, .2, 1.3, .6, .6, { fine: 1 });
    }
  };
  m.at(0, 0, D / 2, 0, () => front(i => Math.abs(i) < 2, 5));
  m.at(0, 0, -D / 2, Math.PI, () => front(i => Math.abs(i) < 2, 5));
  m.at(W / 2, 0, 0, Math.PI / 2, () => front(() => false, 2));
  m.at(-W / 2, 0, 0, -Math.PI / 2, () => front(() => false, 2));
  m.at(0, 0, D / 2, 0, () => { // door, side windows and upper windows under the portico
    m.arch(0, 1.6, 3, 5.6); for (const s of [-1, 1]) { m.box(s * 1.9, 1.5, .2, .5, 5, .6, { fine: .8 }); m.window(s * 4.7, 2.9, 1.5, 3.3, 'tri'); }
    for (const i of [-1, 0, 1]) m.window(i * 4.7, 9.1, 1.5, 2.9, 'flat');
  });
  // North portico
  const z0 = D / 2, dep = 10.5, half = 8.4;
  m.box(0, 0, z0 + dep / 2, half * 2 + 2, 1.3, dep + 1.4);
  m.steps(0, 0, z0 + dep + 4.2, 11, 1.3, 3.5, 5);
  for (const s of [-1, 1]) m.box(s * (half + .2), 0, z0 + dep + 2, 1.6, 1.7, 3.6);
  for (const x of [-7.6, -2.55, 2.55, 7.6]) m.column(x, 1.3, z0 + dep - .6, .78, H - 1.3, 18);
  for (const s of [-1, 1]) for (const z of [z0 + 1.1, z0 + 5.5]) m.column(s * 7.6, 1.3, z, .78, H - 1.3, 18);
  m.box(0, H, z0 + dep / 2, half * 2 + .4, 1.1, dep + .6); m.box(0, H + 1.1, z0 + dep / 2, half * 2 + 2, .5, dep + 2);
  m.gable(0, H + 1.6, z0 + dep / 2 - 1.5, half * 2 + 1.4, 3.7, dep + 4.6);
  m.lathe(0, 6.6, z0 + 6, [[.1, 0], [.62, .5], [.7, 2], [.2, 2.7], [.05, 7.4]], 8, { a: .4 }); // lantern
  // South bow, for the side views
  const bow = [Math.PI / 2, Math.PI * 1.5];
  m.lathe(0, 0, -D / 2 + 1, [[8.4, 0], [8.4, H]], 30, { a0: bow[0], a1: bow[1], k: WALL });
  m.lathe(0, H, -D / 2 + 1, [[10.6, 0], [10.6, 1.1], [11.4, 1.1], [11.4, 1.6], [10.6, 1.6], [10.6, 3.2], [0, 3.2]], 30, { a0: bow[0], a1: bow[1], rings: [0, 2, 3, 5] });
  for (let i = 0; i < 6; i++) { const t = bow[0] + .28 + (Math.PI - .56) * i / 5; m.column(Math.sin(t) * 9.9, 1.3, -D / 2 + 1 + Math.cos(t) * 9.9, .7, H - 1.3, 14); }
  // Low colonnades and pavilions, east and west
  for (const s of [-1, 1]) {
    m.box(s * 41, 0, -4, 31, 4.6, 7); m.box(s * 41, 4.6, -4, 31.6, .5, 8);
    m.at(s * 41, 0, -.5, 0, () => { for (let i = -5; i <= 5; i++) m.arch(i * 2.7, .3, 1.7, 3.3); });
    m.box(s * 63, 0, -4, 14, 7.2, 13); m.box(s * 63, 7.2, -4, 15, .6, 14); m.railRound(s * 63, 7.8, -4, 14, 13, 1);
    m.at(s * 63, 0, 2.5, 0, () => { for (const i of [-1, 0, 1]) m.window(i * 4, 1.4, 1.5, 3.2, 'tri'); });
  }
}

/* ---------- The Capitol: 229 m long, 88 m to the top of the statue ---------- */
export function capitol(m) {
  const B = 6, O = 10, T = B + O; // basement, order, entablature line
  const block = (x, z, w, d, bays, back) => {
    m.box(x, 0, z, w + .8, B - .5, d + .8); m.box(x, B - .5, z, w + 1.4, .5, d + 1.4);
    m.box(x, B, z, w, O, d); m.box(x, T, z, w + .8, 1.7, d + .8); m.box(x, T + 1.7, z, w + 3, .7, d + 3);
    m.railRound(x, T + 2.4, z, w + .8, d + .8, 1.9);
    const face = (n, width) => {
      const g = width / n;
      for (let i = 0; i < n; i++) { const u = -width / 2 + g * (i + .5); m.arch(u, .9, 1.6, 3.6); m.window(u, B + 1.3, 1.6, 3.6, i % 2 ? 'arc' : 'tri'); m.window(u, B + 7.1, 1.5, 1.7); }
      for (let i = 0; i <= n; i++) { const u = -width / 2 + g * i; m.box(u, B, .2, 1, O - 1, .5, { dir: 'x' }); m.box(u, T - 1, .3, 1.4, 1, .8, { fine: 1 }); }
    };
    m.at(x, .0, z + d / 2, 0, () => face(bays, w));
    if (back) m.at(x, 0, z - d / 2, Math.PI, () => face(bays, w));
    return face;
  };
  const portico = (x, z, w, n, dep, run) => { // z is the wall line
    m.box(x, 0, z + dep / 2, w + 2, B, dep + 1);
    for (let i = 0; i < n; i++) m.column(x - w / 2 + 1.1 + (w - 2.2) * i / (n - 1), B, z + dep - .6, .72, O, 14);
    for (const s of [-1, 1]) m.column(x + s * (w / 2 - 1.1), B, z + dep / 2 - .4, .72, O, 14);
    m.box(x, T, z + dep / 2, w + .6, 1.7, dep + .6); m.box(x, T + 1.7, z + dep / 2, w + 2.4, .7, dep + 2.4);
    m.gable(x, T + 2.4, z + dep / 2 - 1.4, w + 1.4, w * .17, dep + 5);
    m.steps(x, 0, z + dep + .5 + run, w - 2, B, run, 18);
    for (const s of [-1, 1]) { m.box(x + s * (w / 2 + .6), 0, z + dep + run * .22, 3, B, run * .45); m.box(x + s * (w / 2 + .6), 0, z + dep + run * .62, 3, B * .55, run * .4); }
  };
  block(0, 0, 50, 42, 11, true);                     // centre
  for (const s of [-1, 1]) {
    block(s * 39.5, 0, 29, 34, 6, true);             // old chambers
    m.lathe(s * 39.5, T + 2.4, 0, [[9.6, 0], [9.6, 2.6], [10.2, 2.6], [10.2, 3.2], [9, 3.4], [7.8, 5], [5, 6.7], [2, 7.5], [1.5, 7.6], [1.5, 9], [0, 9.8]], 32, { rings: [1, 3, 4, 7], a: .92 });
    m.box(s * 60, 0, 0, 13, B + O, 17); m.box(s * 60, T, 0, 13, 1.7, 18); m.box(s * 60, T + 1.7, 0, 13, .7, 20); m.rail(s * 60, T + 2.4, 9, 13, 1.7);
    for (let i = 0; i < 4; i++) m.column(s * 60 - 4.8 + i * 3.2, B, 10.4, .6, O, 12);
    m.box(s * 60, 0, 10.4, 13, B, 3); m.box(s * 60, T, 10.4, 13, 1.7, 2.6);
    const face = block(s * 88, 4, 43, 66, 9, true);  // Senate and House wings
    m.at(s * 109.5, 0, 4, s * Math.PI / 2, () => { face(14, 66); for (let i = 0; i < 10; i++) m.column(-18 + i * 4, B, 3.2, .66, O, 12); m.box(0, 0, 2.6, 40, B, 5); m.box(0, T, 2.6, 40, 1.7, 5); m.box(0, T + 1.7, 2.8, 41, .7, 6); });
    m.box(s * 88, T + 2.4, 2, 24, 2.4, 40, { a: .85 });
    portico(s * 88, 37, 30, 8, 8, 13);
  }
  portico(0, 21, 26, 8, 13, 17);
  for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) m.column(s * (15.6 + i * 2.9), B, 24.4, .7, O, 14); m.box(s * 20, 0, 23.6, 13, B, 5); m.box(s * 20, T, 23.6, 13, 1.7, 5); m.box(s * 20, T + 1.7, 23.8, 14, .7, 6); }

  // Dome
  const y = T + 2.4;
  m.box(0, y, 0, 41, 3.4, 41); m.box(0, y + 3.4, 0, 42, .6, 42);
  m.lathe(0, y + 4, 0, [[20.6, 0], [20.6, 3.2], [21.2, 3.2], [21.2, 3.9], [19.8, 3.9], [19.8, 5.2], [15.2, 5.2]], 72, { rings: [1, 3, 5] });
  const d = y + 9.2;
  m.lathe(0, d, 0, [[15.2, 0], [15.2, 9.4]], 72, {});
  for (let i = 0; i < 36; i++) {
    const t = (i + .5) / 36 * Math.PI * 2;
    m.column(Math.sin(t) * 18.6, d, Math.cos(t) * 18.6, .56, 9.4, 10);
    m.at(Math.sin(i / 36 * Math.PI * 2) * 15.22, d, Math.cos(i / 36 * Math.PI * 2) * 15.22, i / 36 * Math.PI * 2, () => m.arch(0, 1, 1.4, 6));
  }
  m.lathe(0, d + 9.4, 0, [[17.4, 0], [19.4, 0], [19.4, 1.6], [20.4, 1.6], [20.4, 2.3], [19.3, 2.3], [19.3, 3.7], [18.8, 3.7], [18.8, 2.4], [15.4, 2.4]], 72, { rings: [1, 3, 4, 6] });
  const u = d + 11.8;
  m.lathe(0, u, 0, [[15.4, 0], [15.4, 8.2], [16.6, 8.6], [16.6, 9.4], [15.6, 9.8]], 72, { rings: [0, 1, 2, 3, 4] });
  for (let i = 0; i < 36; i++) {
    const t = i / 36 * Math.PI * 2;
    m.at(Math.sin(t) * 15.4, u, Math.cos(t) * 15.4, t, () => m.arch(0, 1.4, 1.35, 5));
    const v = (i + .5) / 36 * Math.PI * 2;
    m.at(Math.sin(v) * 15.4, u, Math.cos(v) * 15.4, v, () => { m.box(0, 0, .2, .8, 8.2, .7, { dir: 'x', fine: 1 }); m.box(0, 8.2, .6, .7, 1, 1.2, { fine: 1 }); });
  }
  const c = u + 9.8, shell = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18; shell.push([15.3 * Math.cos(t * 1.27) ** .92, 18.4 * Math.sin(t * 1.27) / Math.sin(1.27)]); }
  m.lathe(0, c, 0, shell, 72, { rings: [0], a: .97 });
  for (let i = 0; i < 36; i++) { // ribs
    const t = (i + .5) / 36 * Math.PI * 2, s = Math.sin(t), k = Math.cos(t), w = .024;
    for (let j = 0; j < 18; j++) {
      const P = (q, o, da) => new THREE.Vector3(Math.sin(t + da) * (q[0] + o), c + q[1] + o * .3, Math.cos(t + da) * (q[0] + o)), a = shell[j], b = shell[j + 1];
      m.poly([P(a, .4, -w), P(a, .4, w), P(b, .4, w), P(b, .4, -w)], WALL, 1);
      m.poly([P(a, 0, w), P(b, 0, w), P(b, .4, w), P(a, .4, w)].reverse(), WALL, .9);
      m.line(P(a, .4, w).toArray(), P(b, .4, w).toArray(), 1.6); m.line(P(a, .4, -w).toArray(), P(b, .4, -w).toArray(), 1.6);
    }
  }
  const l = c + 18.4;
  m.lathe(0, l, 0, [[4.8, -.6], [5.8, 0], [5.8, .8], [5.2, .8], [5.2, 1.8], [3, 1.8]], 36, { rings: [1, 2, 4] });
  m.lathe(0, l + 1.8, 0, [[2.3, 0], [2.3, 5.4]], 24, { k: LAMP });
  for (let i = 0; i < 12; i++) { const t = i / 12 * Math.PI * 2; m.column(Math.sin(t) * 3.2, l + 1.8, Math.cos(t) * 3.2, .3, 5.4, 8); }
  m.lathe(0, l + 7.2, 0, [[3.6, 0], [3.9, .5], [3.6, 1], [2.8, 1.6], [1.8, 2.6], [1.5, 3], [1.5, 4], [1.1, 4.4]], 30, { rings: [1, 2, 4, 6] });
  m.lathe(0, l + 11.6, 0, [[.95, 0], [1.15, .9], [.9, 1.8], [1, 2.6], [.62, 3.2], [.8, 4], [.62, 4.5], [.34, 4.7], [.46, 5.1], [.42, 5.5], [.6, 5.8], [.2, 6.5], [0, 6.7]], 14, { a: .72 });
  return l + 18.3;
}

/* ---------- The rest of the city, drawn lightly ---------- */
export function city(m, from, to, r) {
  const dx = to.x - from.x, dz = to.z - from.z, len = Math.hypot(dx, dz), turn = Math.atan2(dx, dz);
  m.at(from.x, 0, from.z, turn, () => {
    for (const s of [-1, 1]) for (let z = 118; z < len - 190; z += 44) {
      const h = 13 + r() * 8, w = 33 + r() * 4, d = 26, x = s * (44 + d / 2);
      m.box(x, 0, z, d, h, w); m.box(x, h, z, d + 1.6, .8, w + 1.6); m.box(x, h + .8, z, d - 4, 2, w - 4, { a: .85 });
      m.at(x - s * d / 2, 0, z, -s * Math.PI / 2, () => {
        const n = 8, g = w / n, F = Math.floor((h - 5) / 3.6);
        for (let i = 0; i < n; i++) { m.arch((i - 3.5) * g, .3, 2.2, 4); for (let f = 0; f < F; f++) { const X = (i - 3.5) * g, Y = 5.6 + f * 3.6; m.poly([[-.7, 0], [.7, 0], [.7, 2.2], [-.7, 2.2]].map(q => new THREE.Vector3(X + q[0], Y + q[1], .07)), PANE, .35); } }
        m.box(0, 4.8, .2, w, .35, .6, { fine: .8 });
      });
      m.at(x, 0, z - w / 2, Math.PI, () => { for (let i = 0; i < 6; i++) for (let f = 0; f < Math.floor((h - 2) / 3.6); f++) { const X = (i - 2.5) * 4, Y = 2 + f * 3.6; m.poly([[-.7, 0], [.7, 0], [.7, 2.2], [-.7, 2.2]].map(q => new THREE.Vector3(X + q[0], Y + q[1], .07)), PANE, .35); } });
    }
  });
  // Washington Monument: 169 m
  m.at(-215, 0, -330, .4, () => {
    const b = 8.4, t = 5.25, h = 152, V = (x, y, z) => new THREE.Vector3(x, y, z);
    for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * Math.PI / 2, () => {
      m.poly([V(-b, 0, b), V(b, 0, b), V(t, h, t), V(-t, h, t)]); m.poly([V(-t, h, t), V(t, h, t), V(0, h + 17, 0)]);
      m.line([-b, 0, b], [-t, h, t]); m.line([-t, h, t], [t, h, t]); m.line([-t, h, t], [0, h + 17, 0]);
    });
  });
}

export function treeGeometry() { // architect's-model trees: a ball on a stem
  const pos = [], nor = [], hh = [], kk = [], aa = [];
  const add = (g, y, a) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i) + y, p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); hh.push(p.getY(i) + y); kk.push(4); aa.push(a); } };
  const ball = new THREE.IcosahedronGeometry(3.7, 5), n = ball.attributes.position;
  for (let i = 0; i < n.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(n, i).normalize(); ball.attributes.normal.setXYZ(i, v.x, v.y, v.z); }
  add(ball, 6.6, 1); add(new THREE.CylinderGeometry(.22, .3, 3.4, 8).toNonIndexed(), 1.7, .3);
  const g = new THREE.BufferGeometry(), put = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
  put('position', pos, 3); put('normal', nor, 3); put('aH', hh, 1); put('aK', kk, 1); put('aA', aa, 1);
  return g;
}
