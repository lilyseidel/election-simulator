// Everything three-dimensional: the scene, the camera walk and the 17,835 dots.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { Mason, whiteHouse, capitol, city, treeGeometry, PANE, LAMP, GROUND } from './buildings.js';
import { U, solid, outline, dots } from './ink.js';
import { createPerson } from './person.js';
import { N, SEATS, rng } from './engine.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HILL = V(345, 0, -430), TURN = Math.atan2(-HILL.x, -HILL.z);       // the Capitol looks back down the avenue
const hill = (x, y, z) => V(x, y, z).applyAxisAngle(V(0, 1, 0), TURN).add(HILL);
const LAWN = V(0, 0, 112), SCALE = 37, TALL = 40, ROW = 45;
export const place = c => V(LAWN.x + c.x * SCALE, 0, LAWN.z - c.y * SCALE);
export const FIGURE = hill(0, 330, 40);

const STAND = hill(0, 640, 40);
export function createStage(canvas, { still = false, words = [] } = {}) {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  gl.setClearColor(0, 0); gl.outputColorSpace = THREE.LinearSRGBColorSpace;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 2, 4200), r = rng(11);
  scene.matrixWorldAutoUpdate = true;
  const lines = outline(), casters = [];
  const add = (mason, mat, at, turn = 0, cast = true) => {
    const pair = mason.mesh(mat, lines);
    pair.forEach(o => { if (at) o.position.copy(at); o.rotation.y = turn; scene.add(o); });
    if (cast) casters.push(pair[0]);
    pair[1].userData.skip = true;
    return pair;
  };
  // Buildings
  const mHouse = new Mason(), mCap = new Mason(), mCity = new Mason();
  whiteHouse(mHouse); capitol(mCap);
  const sHouse = solid(), sCap = solid(), sCity = solid();
  sCap.uniforms.uTintKind.value = LAMP; sCity.uniforms.uTintKind.value = 9;
  add(mHouse, sHouse); add(mCap, sCap, HILL, TURN);
  const start = V(70, 0, 40), stop = hill(0, 0, 60);
  city(mCity, start, stop, r);
  // Ground, drives and the avenue
  const g = mCity, flat = (x, z, w, d, a, y = .03) => g.box(x, y, z, w, .02, d, { a, fine: 5, k: GROUND, edge: 0 });
  g.poly([V(-2600, 0, 1500), V(2600, 0, 1500), V(2600, 0, -2600), V(-2600, 0, -2600)], GROUND, .86);
  const disc = (x, z, r0, r1, y, a, a0, a1) => g.lathe(x, y, z, [[r1, 0], [r0, .01]], 90, { k: GROUND, a, a0, a1 });
  g.at(start.x, 0, start.z, Math.atan2(stop.x - start.x, stop.z - start.z), () => {
    const L = stop.distanceTo(start), b = 43; g.box(0, .05, (L - b) / 2, 34, .02, L + b, { a: 1.3, edge: 0, k: GROUND });
    for (const s of [-1, 1]) flat(s * 21.5, L / 2 + 12, 5, L - 50, 1.12, .05);
  });
  disc(0, 22, 21, 26.5, .12, 1.3, -Math.PI / 2, Math.PI / 2);                 // the curved front drive
  disc(LAWN.x, LAWN.z, 54, 62, .14, 1.3); disc(LAWN.x, LAWN.z, 0, 54, .16, 1.15);
  g.at(HILL.x, 0, HILL.z, TURN, () => { flat(0, 74, 236, 44, 1.2, .1); flat(0, 118, 60, 50, 1.2, .1); });
  add(mCity, sCity);

  // Trees
  const spots = [], tree = treeGeometry(), dir = stop.clone().sub(start), L = dir.length(); dir.normalize();
  const side = V(-dir.z, 0, dir.x);
  for (let d = 52; d < L - 74; d += 13) for (const s of [-1, 1]) for (const o of [24, 32]) if (o === 24 || r() < .4) spots.push(start.clone().addScaledVector(dir, d + r() * 3).addScaledVector(side, s * (o + r() * 2)));
  for (let i = 0; i < 150; i++) {
    const p = V((r() - .5) * 330, 0, -26 - r() * 120);
    if (Math.abs(p.x) < 76 && p.z > -34) continue;
    if (p.clone().sub(start).cross(dir).length() > 30) spots.push(p);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 26; i++) { const p = V(s * (82 + r() * 70), 0, 4 + r() * 60); if (s < 0 || p.clone().sub(start).cross(dir).length() > 32) spots.push(p); }
  for (let i = 0; i < 60; i++) { const s = i % 2 ? 1 : -1; spots.push(hill(s * (46 + r() * 90), 0, 108 + r() * 60)); }
  for (let i = 0; i < 60; i++) spots.push(hill((r() - .5) * 380, 0, -66 - r() * 60));
  const sTree = solid(), trees = new THREE.InstancedMesh(tree, sTree, spots.length), q = new THREE.Object3D(); sTree.uniforms.uTintKind.value = 9;
  spots.forEach((p, i) => { q.position.copy(p); q.rotation.y = r() * 6.28; const s = .95 + r() * .75; q.scale.set(s, s * (.9 + r() * .3), s); q.updateMatrix(); trees.setMatrixAt(i, q.matrix); });
  trees.frustumCulled = false; scene.add(trees); casters.push(trees);

  // Candidate markers: small obelisks on the lawn, plinths before the house
  const marks = [], plinths = [], caps = [];
  for (let i = 0; i < 5; i++) {
    const a = new Mason(), b = 1.75, t = 1.05, h = 11;
    a.box(0, 0, 0, 5.4, .8, 5.4); a.box(0, .8, 0, 4.4, .7, 4.4);
    for (let j = 0; j < 4; j++) a.at(0, 1.5, 0, j * Math.PI / 2, () => { a.poly([V(-b, 0, b), V(b, 0, b), V(t, h, t), V(-t, h, t)], PANE); a.poly([V(-t, h, t), V(t, h, t), V(0, h + 2, 0)], PANE); a.line([-b, 0, b], [-t, h, t]); a.line([-t, h, t], [t, h, t]); a.line([-t, h, t], [0, h + 2, 0]); });
    const m = solid(); m.uniforms.uTintOn.value = 1; const pair = add(a, m, V(0, 0, 0), 0, false); marks.push({ pair, m });
    const c = new Mason(); c.lathe(0, 0, 0, [[5, 0], [5, .8], [4.4, .8], [4.4, 1.5], [0, 1.5]], 30, { rings: [0, 1, 2, 3] });
    plinths.push(add(c, solid(), V(0, 0, ROW), 0, false));
    const e = new Mason(); e.lathe(0, 0, 0, [[3.4, 0], [3.4, .3], [3.7, .4], [4.5, 1.3]], 30, { rings: [0, 1, 3] }); e.box(0, 1.3, 0, 9.6, .8, 9.6);
    caps.push({ pair: add(e, solid(), V(0, 0, ROW), 0, false), y: 1.5, to: 1.5 });
  }
  const show = (pair, on) => pair.forEach(o => { o.visible = on; });

  // The bar: half of all voters is exactly as high as the roof line
  const beam = new Mason(), HALF = TALL / 2 + 1.6; beam.box(0, -.08, 0, 92, .16, .16, { k: PANE, fine: 20 }); for (const s of [-1, 1]) beam.box(s * 46, -HALF, 0, .5, HALF + .6, .5, { a: .5, k: PANE });
  const sBeam = solid({ uTint: U.uInk }); sBeam.uniforms.uTintOn.value = 1; const bar = add(beam, sBeam, V(0, HALF, ROW), 0, false);

  // Words set on the lawn itself
  const sheet = document.createElement('canvas'); sheet.width = sheet.height = 2048;
  const print = new THREE.CanvasTexture(sheet); print.anisotropy = 8;
  const lawnType = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), new THREE.MeshBasicMaterial({ map: print, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  lawnType.rotation.x = -Math.PI / 2; lawnType.position.set(LAWN.x, .3, LAWN.z); lawnType.renderOrder = 2; scene.add(lawnType);
  function printLawn() {
    const x = sheet.getContext('2d'), k = 2048 / 150; x.clearRect(0, 0, 2048, 2048); x.fillStyle = '#101315'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '800 92px Anybody, "Arial Black", sans-serif'; if ('fontStretch' in x) x.fontStretch = 'expanded';
    for (const [t, u, v, a] of [['Local control', 0, -58, 0], ['National control', 0, 58, 0], ['Spend less', -58, 0, -Math.PI / 2], ['Spend more', 58, 0, Math.PI / 2]]) { x.save(); x.translate(1024 + u * k, 1024 + v * k); x.rotate(a); x.fillText(t, 0, 0); x.restore(); }
    print.needsUpdate = true;
  }
  printLawn();

  // Flag
  const flagGeo = new THREE.PlaneGeometry(4.6, 2.7, 14, 6), fn = flagGeo.attributes.position.count;
  flagGeo.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(fn).fill(PANE), 1)); flagGeo.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(fn).fill(1), 1));
  flagGeo.setAttribute('aH', new THREE.BufferAttribute(Float32Array.from({ length: fn }, (_, i) => flagGeo.attributes.position.getY(i)), 1));
  const flagRest = flagGeo.attributes.position.array.slice(), sFlag = solid(), flag = new THREE.Mesh(flagGeo, sFlag); flag.position.set(2.4, 30, 0); flag.frustumCulled = false; scene.add(flag);

  // Shadows: drawn once per building, because the sun does not move
  const shadowRT = new THREE.WebGLRenderTarget(2048, 2048, { depthTexture: new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType) });
  const sun = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 900), depth = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  U.uShadow.value = shadowRT.depthTexture; let shadowAt = -1;
  function shade(which) {
    if (which === shadowAt) return; shadowAt = which;
    const c = which ? hill(0, 20, 24) : V(8, 0, 30), R = which ? 172 : 118;
    sun.left = sun.bottom = -R; sun.right = sun.top = R; sun.updateProjectionMatrix();
    sun.position.copy(U.uSun.value).multiplyScalar(450).add(c); sun.lookAt(c); sun.updateMatrixWorld();
    const seen = scene.children.map(o => o.visible); scene.children.forEach(o => { o.visible = casters.includes(o); });
    scene.overrideMaterial = depth; U.uShadow.value = null; gl.setRenderTarget(shadowRT); gl.clear(); gl.render(scene, sun); gl.setRenderTarget(null); scene.overrideMaterial = null; U.uShadow.value = shadowRT.depthTexture;
    scene.children.forEach((o, i) => { o.visible = seen[i]; });
    U.uShadowM.value.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
  }

  /* ---------- Dots ---------- */
  const pg = new THREE.BufferGeometry(), sDots = dots();
  const at = new Float32Array(N * 3), from = new Float32Array(N * 3), inkA = new Uint8Array(N * 4), inkB = new Uint8Array(N * 4), rnd = Float32Array.from({ length: N }, () => r());
  pg.setAttribute('position', new THREE.BufferAttribute(at, 3)); pg.setAttribute('aFrom', new THREE.BufferAttribute(from, 3));
  pg.setAttribute('aInkA', new THREE.BufferAttribute(inkA, 4, true)); pg.setAttribute('aInkB', new THREE.BufferAttribute(inkB, 4, true)); pg.setAttribute('aR', new THREE.BufferAttribute(rnd, 1));
  const cloud = new THREE.Points(pg, sDots); cloud.frustumCulled = false; cloud.userData.skip = true; cloud.renderOrder = 5; scene.add(cloud);
  let mix = 1, speed = 1, first = true;
  function moveDots(write, opt = {}) { // write(i, set(x,y,z), ink(index | -1))
    const m = Math.min(1, mix);
    for (let i = 0; i < N; i++) { // freeze where each dot is right now
      let t = Math.max(0, Math.min(1, m * 1.5 - rnd[i] * .5)); t = t * t * (3 - 2 * t);
      for (let j = i * 3; j < i * 3 + 3; j++) from[j] = first ? at[j] : from[j] + (at[j] - from[j]) * t;
      for (let j = i * 4; j < i * 4 + 4; j++) inkA[j] = inkA[j] + (inkB[j] - inkA[j]) * t;
    }
    const put = (i, x, y, z, c) => { at[i * 3] = x; at[i * 3 + 1] = y; at[i * 3 + 2] = z; const k = c >= 0 ? inks[c] : null; inkB[i * 4] = k ? k[0] : 0; inkB[i * 4 + 1] = k ? k[1] : 0; inkB[i * 4 + 2] = k ? k[2] : 0; inkB[i * 4 + 3] = k ? 255 : 0; };
    write(put);
    if (first) { from.set(at); inkA.set(inkB); }
    first = false; mix = opt.instant || still ? 1 : 0; speed = 1 / (opt.time || 1.5);
    sDots.uniforms.uSwirl.value = opt.swirl ?? 6; size.to = opt.size || .5; sway.to = still ? 0 : opt.sway || 0; sDots.uniforms.uNone.value.set(opt.none || '#aeb6bc');
    for (const k of ['position', 'aFrom', 'aInkA', 'aInkB']) pg.attributes[k].needsUpdate = true;
  }
  const size = { now: .5, to: .5 }, sway = { now: 0, to: 0 };
  let inks = [], fanNow = [], yaw = 0, yawTo = 0, pulseAge = 99, lensTo = 0;

  const layouts = {
    walk() { // the opening: a crowd strolling the lawn and the avenue
      const rr = rng(21);
      moveDots(put => { for (let i = 0; i < N; i++) {
        const u = rr(), w = rr(), k = rr();
        if (i % 5 < 0) { const a = w * 6.283, R = 60 * Math.sqrt(k); put(i, LAWN.x + Math.cos(a) * R, .7, LAWN.z + Math.sin(a) * R, -1); }
        else { const p = start.clone().addScaledVector(dir, 6 + u * (L - 26)).addScaledVector(side, (w - .5) * 31); put(i, p.x, .7, p.z, -1); }
      } }, { instant: first, size: .42, sway: .5, swirl: 4, none: '#15191c' });
    },
    lawn(v, b, instant) { moveDots(put => { for (let i = 0; i < N; i++) put(i, LAWN.x + v.x[i] * SCALE, .45, LAWN.z - v.y[i] * SCALE, b.rank[i * b.k]); }, { size: .52, swirl: 5, instant, time: 1.3 }); },
    columns(b, step) {
      const k = b.k, j = Array(k).fill(0), n = Array(k).fill(0); step.assign.forEach(c => n[c]++);
      const share = step.counts.map(c => c / (step.max || b.n)); share.forEach((v, c) => { caps[c].to = 1.6 + v * TALL; });
      moveDots(put => { for (let i = 0; i < N; i++) {
        const c = step.assign[i], u = (j[c]++ + .5) / n[c], a = (i % 18) / 18 * 6.283185 + .17;
        put(i, columnX(c, k) + Math.sin(a) * 3.5, 1.6 + u * share[c] * TALL, ROW + Math.cos(a) * 3.5, c);
      } }, { size: .5, swirl: 5, time: 1.5 });
    },
    fan(res, order) {
      const seats = fanNow = fanSeats(order.flatMap(p => Array(res.seats[p]).fill(p))), who = res.seatParty.map((p, i) => i).sort((a, b) => order.indexOf(res.seatParty[a]) - order.indexOf(res.seatParty[b]) || a - b);
      const slot = []; who.forEach((s, i) => { slot[s] = i; });
      const heard = Array(SEATS).fill(0), all = Array(SEATS).fill(0), seen = Array(SEATS).fill(0), dim = Array(SEATS).fill(0);
      for (let i = 0; i < N; i++) { const s = res.voterSeat[i]; if (s >= 0) { all[s]++; heard[s] += res.heard[i]; } }
      seats.forEach((o, i) => { const id = who[i]; Object.assign(o, { p: hill(o.x, o.y, -34), id, party: res.seatParty[id], heard: heard[id], all: all[id] }); });
      moveDots(put => { for (let i = 0; i < N; i++) {
        const s = res.voterSeat[i];
        if (s < 0) { const p = hill((rnd[i] - .5) * 210, .6, 74 + ((i * .618) % 1) * 38); put(i, p.x, p.y, p.z, -1); continue; }
        const k = res.heard[i] ? seen[s]++ : heard[s] + dim[s]++, o = seats[slot[s]], n = Math.max(41, all[s]), wide = Math.ceil(Math.sqrt(n * 1.15)), pitch = 3.7 / wide, high = Math.ceil(n / wide);
        // Each seat is a block of its own voters: ballots that counted fill it from the inside out, the rest stay grey on top.
        const u = (k % wide - (wide - 1) / 2) * pitch, w = (Math.floor(k / wide) - (high - 1) / 2) * pitch, c = Math.cos(o.a), q = Math.sin(o.a);
        const p = hill(o.x + c * w - q * u, o.y + q * w + c * u, -34); put(i, p.x, p.y, p.z, res.heard[i] ? res.seatParty[s] : -1);
      } }, { size: .56, swirl: 22, time: 1.9 });
    },
    gather(b) { // everyone comes to stand around one person
      const rr = rng(5); moveDots(put => { for (let i = 0; i < N; i++) { const a = rr() * 6.283, R = 30 + 62 * Math.sqrt(rr()); put(i, STAND.x + Math.sin(a) * R, STAND.y + .4, STAND.z + Math.cos(a) * R, b.rank[i * b.k]); } }, { size: .62, swirl: 30, time: 2, sway: .35 });
    },
    figure(kind, shares) { // buildings drawn by voters; colour bands show who holds the power
      const f = figures[kind], order = shares.map(s => s.c); let sum = 0; const cut = shares.map(s => (sum += s.v));
      moveDots(put => { for (let i = 0; i < N; i++) {
        const j = i * 3, u = (f.rank[i] + .5) / N; let c = 0; while (c < cut.length - 1 && u > cut[c]) c++;
        const p = hill(f.p[j], f.p[j + 1], f.p[j + 2]); put(i, p.x, p.y, p.z, order[c]);
      } }, { size: .56, swirl: 26, time: 2, sway: .12 });
    }
  };
  const gapFor = k => Math.min(20, 74 / Math.max(1, k - 1));
  const columnX = (c, k) => (c - (k - 1) / 2) * gapFor(k);
  function fanSeats() { // half rings behind the dome, filled from left to right
    const rows = 9, r0 = 55, gap = 4.75, rad = Array.from({ length: rows }, (_, i) => r0 + i * gap), tot = rad.reduce((a, b) => a + b, 0);
    let left = SEATS; const out = [];
    rad.forEach((R, i) => { const n = i === rows - 1 ? left : Math.round(SEATS * R / tot); left -= n; for (let s = 0; s < n; s++) { const a = Math.PI - .02 - (Math.PI - .04) * s / (n - 1); out.push({ a, x: Math.cos(a) * R, y: 33 + Math.sin(a) * R, R }); } });
    return out.sort((p, q) => q.a - p.a || p.R - q.R);
  }
  // Points along the outlines and faces of each building, for the closing figure
  function sample(m, scale, lift, keep, face) {
    const rr = rng(3), E = [], cum = []; let sum = 0;
    for (let i = 0; i < m.e.length; i += 6) { const w = keep(m.e, i) * Math.hypot(m.e[i] - m.e[i + 3], m.e[i + 1] - m.e[i + 4], m.e[i + 2] - m.e[i + 5]) * Math.min(1, .25 + m.f[i / 3] / 9); if (w > 0) { sum += w; E.push(i); cum.push(sum); } }
    for (let i = 0; i < m.p.length; i += 9) {
      const f = face(m.p, i); if (!f) continue;
      const a = V(...m.p.slice(i, i + 3)), w = f * V(...m.p.slice(i + 3, i + 6)).sub(a).cross(V(...m.p.slice(i + 6, i + 9)).sub(a)).length(); if (w > 0) { sum += w; E.push(-i - 1); cum.push(sum); }
    }
    const p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const x = rr() * sum; let lo = 0, hi = cum.length - 1; while (lo < hi) { const k = (lo + hi) >> 1; if (cum[k] < x) lo = k + 1; else hi = k; }
      const e = E[lo], t = rr();
      if (e < 0) { const T = -e - 1; let u = rr(), v = rr(); if (u + v > 1) { u = 1 - u; v = 1 - v; } for (let j = 0; j < 3; j++) p[i * 3 + j] = (m.p[T + j] + (m.p[T + 3 + j] - m.p[T + j]) * u + (m.p[T + 6 + j] - m.p[T + j]) * v) * scale + [0, 330 + lift, 40][j]; continue; }
      p[i * 3] = (m.e[e] + (m.e[e + 3] - m.e[e]) * t) * scale + (rr() - .5) * .25; p[i * 3 + 1] = (m.e[e + 1] + (m.e[e + 4] - m.e[e + 1]) * t) * scale + 330 + lift; p[i * 3 + 2] = (m.e[e + 2] + (m.e[e + 5] - m.e[e + 2]) * t) * scale + 40;
    }
    const o = Array.from({ length: N }, (_, i) => i).sort((a, b) => p[a * 3] - p[b * 3]), rank = new Uint32Array(N); o.forEach((v, i) => { rank[v] = i; });
    return { p, rank };
  }
  const figures = { house: sample(mHouse, 2.35, -30, (e, i) => (Math.abs(e[i]) > 30 ? 0 : e[i + 2] > 14.5 ? 1.8 : e[i + 2] > 8 ? (e[i + 1] > 15.5 && e[i + 1] < 17.6 ? .3 : 1) : e[i + 1] > 17.5 ? .5 : 0), (p, i) => (p[i + 2] > 21 && p[i + 1] > 1.4 && p[i + 1] < 14.5 && Math.abs(p[i]) < 9 ? 1.3 : p[i + 2] > 22 && p[i + 1] > 14.5 ? .35 : 0)), capitol: sample(mCap, .72, -34, (e, i) => (e[i + 2] > 4 ? (e[i + 1] > 20 ? 1.5 : .8) : 0), (p, i) => (p[i + 2] > 30 && p[i + 1] > 6 && p[i + 1] < 16 ? .12 : p[i + 2] > 2 && p[i + 1] > 50 ? .05 : 0)) };
  delete mCity.p;

  /* ---------- Camera walk ---------- */
  let rects = { full: null, side: null }, W = 1, H = 1;
  const keys = [
    { t: V(48, 14, 0), az: -.2, el: .075, w: 176, h: 52, rect: 'hero', hold: 1 },
    { t: V(0, 2, 113), az: 0, el: .86, w: 128, h: 108, rect: 'side', hold: 1 },
    { t: V(0, 21, 30), az: -.05, el: .045, w: 92, h: 54, rect: 'side', hold: 1 },
    { eye: start.clone().addScaledVector(dir, 40).add(V(-4, 30, 20)), t: hill(0, 40, 0), rect: 'full' },
    { eye: start.clone().addScaledVector(dir, L * .42).add(V(0, 25, 0)), t: hill(0, 46, 0), rect: 'full' },
    { t: hill(0, 64, 0), az: TURN - .06, el: .02, w: 238, h: 140, rect: 'side', hold: 1 },
    { t: FIGURE.clone().add(V(0, 2, 0)), az: TURN + .1, el: .03, w: 176, h: 84, rect: 'top', hold: 1 },
    { t: STAND.clone().add(V(0, 53, 0)), az: TURN, el: .1, w: 122, h: 128, rect: 'person', hold: 1 }
  ];
  const wideHero = { ...keys[0] }, tall = on => { // portrait screens look down the avenue from further round
    Object.assign(keys[0], on ? { t: V(34, 24, 0), az: -.47, el: .15, w: 88, h: 92 } : wideHero); keys[5].w = on ? 192 : 238;
  };
  const TAN = Math.tan(Math.PI / 12);
  function solve() {
    keys.forEach(k => {
      k.r = rects[k.rect] || { x: 0, y: 0, w: W, h: H };
      if (k.az === undefined) { k.e = k.eye; return; }
      const d = Math.max(k.h / (2 * TAN * k.r.h / H), k.w / (2 * TAN * (W / H) * k.r.w / W));
      k.e = k.t.clone().add(V(Math.sin(k.az) * Math.cos(k.el), Math.sin(k.el), Math.cos(k.az) * Math.cos(k.el)).multiplyScalar(d));
    });
  }
  const herm = (a, b, c, d, f, ha, hb) => { const m0 = ha ? 0 : (c - a) / 2, m1 = hb ? 0 : (d - b) / 2, f2 = f * f, f3 = f2 * f; return (2 * f3 - 3 * f2 + 1) * b + (f3 - 2 * f2 + f) * m0 + (-2 * f3 + 3 * f2) * c + (f3 - f2) * m1; };
  let walk = 0, look = { x: 0, y: 0 }, lean = { x: 0, y: 0 };
  function aim(s) {
    const i = Math.min(keys.length - 2, Math.floor(s)), f = s - i, a = keys[Math.max(0, i - 1)], b = keys[i], c = keys[i + 1], d = keys[Math.min(keys.length - 1, i + 2)];
    const g = (p, x) => herm(a[p][x], b[p][x], c[p][x], d[p][x], f, b.hold, c.hold), e = f * f * (3 - 2 * f);
    cam.position.set(g('e', 'x'), Math.max(1.6, g('e', 'y')), g('e', 'z'));
    const t = V(g('t', 'x'), g('t', 'y'), g('t', 'z')), D = cam.position.distanceTo(t);
    cam.position.addScaledVector(V(1, 0, 0).applyQuaternion(cam.quaternion), lean.x * D * .035); cam.position.y += lean.y * D * .012;
    if (yaw) { cam.position.sub(t).applyAxisAngle(V(0, 1, 0), yaw).add(t); }
    cam.lookAt(t);
    const mid = k => [k.r.x + k.r.w / 2, k.r.y + k.r.h / 2], m0 = mid(b), m1 = mid(c);
    cam.setViewOffset(W, H, W / 2 - (m0[0] + (m1[0] - m0[0]) * e), H / 2 - (m0[1] + (m1[1] - m0[1]) * e), W, H);
    cam.updateMatrixWorld();
  }

  let one = null; // built the first time the walk gets close
  const person = () => one ||= createPerson(scene, STAND, words, still);
  const ray = new THREE.Raycaster(), ground = new THREE.Plane(V(0, 1, 0), 0), tmp = V(0, 0, 0);
  const api = {
    N, layouts, keys, cam, U, info: gl.info,
    resize(w, h, dpr, r) { W = w; H = h; rects = r; gl.setPixelRatio(dpr); gl.setSize(w, h, false); cam.aspect = w / h; tall(w < h * .8); if (r.side.w < r.side.h) keys[5].w = 196; U.uDpr.value = dpr; U.uRes.value.set(w * dpr, h * dpr); solve(); },
    setInks(list) { inks = list.map(c => [c >> 16 & 255, c >> 8 & 255, c & 255]); },
    setWalk(s) { walk = s; },
    lean(x, y) { look = { x, y }; },
    hand(x, y) { // where the pointer touches the closing figure
      if (x === null) { sDots.uniforms.uHand.value.set(1e6, 0, 0); return; }
      tmp.set(x / W * 2 - 1, 1 - y / H * 2, .5); ray.setFromCamera(tmp, cam);
      const n = V(Math.sin(TURN), 0, Math.cos(TURN)), pl = new THREE.Plane().setFromNormalAndCoplanarPoint(n, hill(0, 330, 46));
      if (!ray.ray.intersectPlane(pl, sDots.uniforms.uHand.value)) sDots.uniforms.uHand.value.set(1e6, 0, 0);
    },
    markers(list) { marks.forEach(({ pair, m }, i) => { const c = list[i]; show(pair, !!c); if (c) { const p = place(c); pair.forEach(o => o.position.copy(p)); m.uniforms.uTint.value.setHex(c.hex); } }); },
    plinths(k) { plinths.forEach((p, i) => { show(p, i < k); if (i < k) p.forEach(o => { o.position.x = columnX(i, k); }); }); caps.forEach((c, i) => { show(c.pair, i < k); c.pair.forEach(o => { o.position.x = columnX(i, k); }); }); show(bar, k > 0); },
    printLawn, person, horizon: () => { const f = V(0, 0, 0); cam.getWorldDirection(f); f.y = 0; f.normalize(); return api.screen(cam.position.clone().addScaledVector(f, 1800).setY(0)).y; },
    orbit(v) { yawTo = Math.max(-.75, Math.min(.75, v)); }, get yaw() { return yawTo; },
    lens(x, y, on) { U.uLens.value.x = x; U.uLens.value.y = H - y; lensTo = on ? 1 : 0; },
    pulse(x, y) { tmp.set(x / W * 2 - 1, 1 - y / H * 2, .5); ray.setFromCamera(tmp, cam); const p = V(0, 0, 0); if (!ray.ray.intersectPlane(ground, p) || p.distanceTo(cam.position) > 900) ray.ray.at(cam.position.distanceTo(keys[Math.min(7, Math.round(walk))].t), p); U.uPulse.value.set(p.x, p.y, p.z, 0); pulseAge = 0; },
    only(hex) { const o = sDots.uniforms.uOnly.value; if (hex == null) o.w = 0; else o.set((hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255, 1); },
    seatAt(x, y) { let best = null, d = 15; for (const s of fanNow) { const q = api.screen(s.p), e = Math.hypot(q.x - x, q.y - y); if (e < d) { d = e; best = s; } } return best; },
    winner(hex) { [sHouse, sFlag].forEach(m => { m.uniforms.uTintOn.value = hex == null ? 0 : 1; if (hex != null) m.uniforms.uTint.value.setHex(hex); }); },
    lamp(hex) { sCap.uniforms.uTintOn.value = hex == null ? 0 : 1; if (hex != null) sCap.uniforms.uTint.value.setHex(hex); },
    opinion(x, y) { tmp.set(x / W * 2 - 1, 1 - y / H * 2, .5); ray.setFromCamera(tmp, cam); const p = V(0, 0, 0); return ray.ray.intersectPlane(ground, p) ? { x: (p.x - LAWN.x) / SCALE, y: (LAWN.z - p.z) / SCALE } : null; },
    screen(p) { tmp.copy(p).project(cam); return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H, front: tmp.z < 1 }; },
    columnTop: (c, k, share) => V(columnX(c, k), 1.6 + share * TALL, ROW), columnFoot: (c, k) => V(columnX(c, k), 0, ROW + 6),
    ground: (x, y) => place({ x, y }), barAt: k => V(k % 2 ? gapFor(k) / 2 : 0, HALF + 1.7, ROW), majority: hill(0, 33 + 94, -34),
    frame(dt, time) {
      U.uTime.value = still ? 0 : time; pulseAge += dt; U.uPulse.value.w = still ? 99 : pulseAge; U.uLens.value.z += (lensTo - U.uLens.value.z) * (1 - Math.exp(-dt * 9)); yaw += (yawTo - yaw) * (still ? 1 : 1 - Math.exp(-dt * 7));
      lawnType.material.opacity = Math.max(0, 1 - Math.abs(walk - 1) * 2.2); lawnType.visible = lawnType.material.opacity > 0; mix = Math.min(1, mix + dt * speed); sDots.uniforms.uMix.value = mix;
      const e = 1 - Math.exp(-dt * 4); size.now += (size.to - size.now) * e; sway.now += (sway.to - sway.now) * e; sDots.uniforms.uSize.value = size.now; sDots.uniforms.uSway.value = sway.now;
      caps.forEach(c => { c.y = still ? c.to : c.y + (c.to - c.y) * (1 - Math.exp(-dt * 3.2)); c.pair.forEach(o => { o.position.y = c.y; }); });
      lean.x += (look.x - lean.x) * e * .6; lean.y += (look.y - lean.y) * e * .6;
      if (!still) { const p = flagGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = flagRest[i * 3], a = (x + 2.3) / 4.6; p.setZ(i, Math.sin(x * 2.1 - time * 4) * .42 * a); p.setY(i, flagRest[i * 3 + 1] - a * .25 + Math.sin(x * 1.6 - time * 3.2) * .12 * a); } p.needsUpdate = true; }
      if (walk > 5.6) person(); if (one) { one.root.visible = walk > 6.35; one.frame(dt); }
      shade(walk > 3.4 ? 1 : 0); aim(walk); gl.render(scene, cam);
    }
  };
  api.plinths(0); api.markers([]);
  return api;
}
