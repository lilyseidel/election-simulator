// One faceless figure and the wheel of words above it. The body is grown from a smooth
// distance field, then moved by a small skeleton whose hands and feet are aimed at targets.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
import { U, common } from './ink.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const SIZE = 40, RING = 2.42, R = 1.24, BAND = .4; // 40 scene units to a metre

/* ---------- Body shape, in metres, arms held slightly out ---------- */
const J = { hip: [.085, .92, 0], knee: [.098, .5, .012], ankle: [.104, .085, -.02], sh: [.168, 1.392, -.005], el: [.36, 1.2, -.01], wr: [.545, 1.012, .01], tip: [.628, .925, .02] };
const cone = (p, a, b, r0, r1) => { const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], px = p[0] - a[0], py = p[1] - a[1], pz = p[2] - a[2], t = Math.max(0, Math.min(1, (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az))); return Math.hypot(px - ax * t, py - ay * t, pz - az * t) - (r0 + (r1 - r0) * t); };
const egg = (p, c, r) => { const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = Math.hypot(x, y, z); return (k - 1) * Math.min(r[0], r[1], r[2]) * (k < 1 ? 1 : .5 + .5 * Math.min(1, k)); };
const melt = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
function body(x, y, z) {
  const p = [Math.abs(x), y, z];
  let t = egg(p, [0, .955, -.005], [.152, .125, .108]);
  t = melt(t, egg(p, [0, 1.11, 0], [.128, .17, .092]), .09);
  t = melt(t, egg(p, [0, 1.275, 0], [.158, .17, .108]), .08);
  t = melt(t, cone(p, [0, 1.405, -.008], [.158, 1.385, -.008], .066, .06), .07);
  t = melt(t, cone(p, [0, 1.4, -.012], [0, 1.52, .008], .062, .05), .07);
  let h = egg(p, [0, 1.608, .004], [.079, .1, .095]);
  h = melt(h, egg(p, [0, 1.553, .028], [.055, .06, .063]), .05);
  t = melt(t, h, .03);
  let a = cone(p, J.sh, J.el, .06, .04); a = melt(a, cone(p, J.el, J.wr, .039, .026), .02);
  a = melt(a, cone(p, [.556, 1, .012], J.tip, .031, .02), .03); a = melt(a, cone(p, [.553, .996, .018], [.575, .95, .055], .014, .011), .02);
  t = melt(t, a, .055);
  let l = cone(p, J.hip, J.knee, .084, .054); l = melt(l, cone(p, J.knee, J.ankle, .054, .036), .03); l = melt(l, egg(p, [.1, .37, -.02], [.05, .13, .056]), .04);
  l = melt(l, cone(p, [.104, .048, -.045], [.118, .036, .135], .043, .034), .04);
  return melt(t, l, .05);
}
function grow() { // naive surface nets
  const s = .0155, lo = [-.68, -.02, -.19], n = [Math.ceil(1.36 / s), Math.ceil(1.79 / s), Math.ceil(.42 / s)], at = (i, j, k) => (k * n[1] + j) * n[0] + i;
  const f = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(f.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) f[at(i, j, k)] = body(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  const C = [0, 1, 2, 3, 4, 5, 6, 7].map(c => [c & 1, c >> 1 & 1, c >> 2 & 1]), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const v = C.map(c => f[at(i + c[0], j + c[1], k + c[2])]), neg = v.filter(q => q < 0).length; if (!neg || neg === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of E) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += C[a][0] + (C[b][0] - C[a][0]) * t; y += C[a][1] + (C[b][1] - C[a][1]) * t; z += C[a][2] + (C[b][2] - C[a][2]) * t; m++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / m) * s, lo[1] + (j + y / m) * s, lo[2] + (k + z / m) * s);
  }
  const quad = (a, b, c, d, flip) => flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d);
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = f[at(i, j, k)] < 0;
    if (a !== f[at(i + 1, j, k)] < 0) quad(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], !a);
    if (a !== f[at(i, j + 1, k)] < 0) quad(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)], !a);
    if (a !== f[at(i, j, k + 1)] < 0) quad(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], !a);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx);
  const nor = new Float32Array(pos.length), e = .004;
  for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = pos.slice(i, i + 3), a = body(x + e, y, z) - body(x - e, y, z), b = body(x, y + e, z) - body(x, y - e, z), c = body(x, y, z + e) - body(x, y, z - e), m = Math.hypot(a, b, c) || 1; nor[i] = a / m; nor[i + 1] = b / m; nor[i + 2] = c / m; }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
}

/* ---------- Skeleton ---------- */
const side = (j, s) => V(j[0] * s, j[1], j[2]);
const PARTS = [ // name, parent, joint, end of the segment, thickness
  ['pelvis', -1, V(0, .95, 0), V(0, 1.03, 0), .13], ['spine', 0, V(0, 1.06, 0), V(0, 1.2, 0), .115], ['chest', 1, V(0, 1.22, 0), V(0, 1.4, 0), .14], ['neck', 2, V(0, 1.44, -.005), V(0, 1.5, .005), .055], ['head', 3, V(0, 1.52, .008), V(0, 1.65, .01), .085],
  ...[1, -1].flatMap((s, i) => { const b = 5 + i * 6; return [['sh', 2, side(J.sh, s), side(J.el, s), .045], ['el', b, side(J.el, s), side(J.wr, s), .033], ['wr', b + 1, side(J.wr, s), side(J.tip, s), .026], ['hip', 0, side(J.hip, s), side(J.knee, s), .07], ['knee', b + 3, side(J.knee, s), side(J.ankle, s), .046], ['ankle', b + 4, side(J.ankle, s), V(.118 * s, .036, .12), .038]]; })
];
function skin(g) {
  const p = g.attributes.position, si = new Uint16Array(p.count * 4), sw = new Float32Array(p.count * 4), q = V(0, 0, 0), l = new THREE.Line3(), c = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i);
    const w = PARTS.map(([, , a, b, t], k) => { if (k > 4 && (k < 11 ? q.x < -.03 : q.x > .03)) return [k, 0]; l.set(a, b); l.closestPointToPoint(q, true, c); const d = Math.max(0, c.distanceTo(q) - t * .8) + .012; return [k, d ** -3.2]; }).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, b) => a + b[1], 0);
    w.forEach(([k, v], j) => { si[i * 4 + j] = k; sw[i * 4 + j] = v / sum; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
}

/* ---------- One pose for each word on the wheel. a: figure's left hand, b: right ---------- */
const REST = { yaw: 0, lean: 0, turn: 0, nod: 0, look: 0, tilt: 0, drop: 0, a: [.25, .9, .05], b: [-.25, .9, .05], ea: [.5, -.2, -1], eb: [-.5, -.2, -1], fa: [.1, .085, .03], fb: [-.1, .085, -.03] };
const POSES = [
  { yaw: .22, tilt: .1, a: [.05, 1.225, .18], ea: [.75, -1, -.15], b: [-.27, .9, .06] },                                                          // about: hand on heart
  { yaw: .95, lean: .07, drop: .035, a: [.22, 1.0, -.25], b: [-.2, 1.08, .27], fa: [.085, .1, .27], fb: [-.085, .135, -.3], eb: [-.2, -.6, -1] }, // experience: mid-stride
  { yaw: .5, nod: .12, tilt: -.08, a: [.08, 1.4, .165], ea: [.5, -1, .25], b: [-.02, 1.12, .2], eb: [-1, -.5, -.1] },                              // skills: thinking
  { yaw: -.12, nod: -.34, look: .25, a: [.4, 1.83, .16], ea: [1, .1, -.2], b: [-.215, 1.03, -.01], eb: [-1, .1, -.4], fa: [.14, .085, .04], fb: [-.13, .085, -.02] }, // website: pointing up
  { yaw: -.85, lean: .06, nod: .04, a: [.13, 1.15, .47], ea: [.6, -1, -.2], b: [-.25, .91, .02], fa: [.12, .085, .17], fb: [-.12, .085, -.12] }        // LinkedIn: offering a handshake
].map(p => ({ ...REST, ...p }));

export function createPerson(scene, where, words, still) {
  const g = grow(); skin(g);
  const uniforms = { ...U };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN,vW; varying float vY;
void main(){
#include <skinbase_vertex>
#include <beginnormal_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
 vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; vY=position.y*40.+position.z*7.; vN=normalize(mat3(modelMatrix)*objectNormal); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: common + `varying vec3 vN,vW; varying float vY;
void main(){ vec3 V=normalize(cameraPosition-vW), N=normalize(vN); float r=pow(1.-max(dot(N,V),0.),3.), l=max(dot(N,uSun),0.);
 vec3 c=vec3(.045,.052,.058)+vec3(.085,.09,.1)*l+vec3(.34,.36,.39)*r*(.35+.65*l); float k=rule(vY,1.2,9.);
 gl_FragColor=vec4(mix(c,mix(vec3(.03),vec3(1.),k),max(lens(),min(ring(vW)*1.3,1.))),1.); }`
  });
  const bones = PARTS.map(([, up, at]) => { const b = new THREE.Bone(); b.position.copy(at); if (up >= 0) b.position.sub(PARTS[up][2]); return b; });
  PARTS.forEach(([, up], i) => { if (up >= 0) bones[up].add(bones[i]); });
  const mesh = new THREE.SkinnedMesh(g, mat); mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.frustumCulled = false;

  const root = new THREE.Group(); root.position.copy(where); root.scale.setScalar(SIZE); root.rotation.y = Math.atan2(-345, 430); root.visible = false; scene.add(root); root.add(mesh);

  // A soft pool of shadow under the feet
  const pool = document.createElement('canvas'); pool.width = pool.height = 256; { const x = pool.getContext('2d'), h = x.createRadialGradient(128, 128, 4, 128, 128, 128); h.addColorStop(0, 'rgba(16,19,21,.5)'); h.addColorStop(.4, 'rgba(16,19,21,.16)'); h.addColorStop(1, 'rgba(16,19,21,0)'); x.fillStyle = h; x.fillRect(0, 0, 256, 256); }
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(pool), transparent: true, depthWrite: false })); shade.rotation.x = -Math.PI / 2; root.add(shade);

  // The wheel: words set around a rim, with hub and spokes
  const wheel = new THREE.Group(), tilt = new THREE.Group(), n = words.length, STEP = Math.PI * 2 / n; tilt.position.y = RING; tilt.rotation.x = .17; root.add(tilt); tilt.add(wheel);
  const sheet = document.createElement('canvas'); sheet.width = 4096; sheet.height = 210; const print = new THREE.CanvasTexture(sheet); print.anisotropy = 8; print.wrapS = THREE.RepeatWrapping;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(R, R, BAND, 120, 1, true), new THREE.ShaderMaterial({
    uniforms: { ...U, uMap: { value: print }, uAim: { value: new THREE.Vector3() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying vec3 vD; void main(){ vU=uv; vD=normalize(mat3(modelMatrix)*vec3(position.x,0.,position.z)); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform sampler2D uMap; uniform vec3 uAim,uInk; varying vec2 vU; varying vec3 vD; void main(){ float a=texture2D(uMap,vU).a, f=dot(normalize(vD),uAim); vec3 c=mix(vec3(.60,.63,.66),uInk,smoothstep(.72,.93,f)); gl_FragColor=vec4(c,a*(gl_FrontFacing?mix(.25,1.,smoothstep(-.1,.55,f)):.10)); }'
  }));
  band.renderOrder = 6; wheel.add(band);
  const steel = new THREE.MeshBasicMaterial({ color: '#101315' }), rim = (y, r) => { const m = new THREE.Mesh(new THREE.TorusGeometry(R, r, 8, 140), steel); m.rotation.x = Math.PI / 2; m.position.y = y; wheel.add(m); };
  rim(BAND / 2 + .03, .0075); rim(-BAND / 2 - .03, .0075);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(.035, 20, 14), steel); hub.position.y = BAND / 2 + .03; wheel.add(hub);
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, R, 6), steel), t = STEP * (i + .5); m.rotation.z = Math.PI / 2; const h = new THREE.Group(); h.rotation.y = t; m.position.x = R / 2; h.position.y = BAND / 2 + .03; h.add(m); wheel.add(h); }
  function letter() {
    const x = sheet.getContext('2d'), w = sheet.width / n; x.clearRect(0, 0, sheet.width, sheet.height); x.fillStyle = '#000'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '850 168px Anybody, "Arial Black", sans-serif'; if ('fontStretch' in x) x.fontStretch = 'normal';
    words.forEach((t, i) => { const m = x.measureText(t).width, k = Math.min(1.2, w * .86 / m); x.save(); x.translate(w * (i + .5), 112); x.scale(k, 1); x.fillText(t, 0, 0); x.restore(); });
    print.needsUpdate = true;
  }
  letter();
  // Cylinder texture starts at +z and runs towards +x; word i is centred at STEP * (i + .5)
  const angle = i => -STEP * (i + .5);
  let spin = angle(0), aim = spin, fast = 0, held = false, now = structuredClone(POSES[0]), clock = 0;

  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), up = V(0, 1, 0);
  const wq = i => { const q = new THREE.Quaternion(); const chain = []; for (let k = i; k >= 0; k = PARTS[k][1]) chain.unshift(bones[k].quaternion); chain.forEach(b => q.multiply(b)); return q; };
  const wp = i => { const p = V(0, 0, 0), q = new THREE.Quaternion(), chain = []; for (let k = i; k >= 0; k = PARTS[k][1]) chain.unshift(bones[k]); chain.forEach(b => { p.add(b.position.clone().applyQuaternion(q)); q.multiply(b.quaternion); }); return p; };
  function reach(i, target, hint) { // two-bone reach
    const [, parent, a, b] = PARTS[i], c = PARTS[i + 1][3], r0 = b.clone().sub(a), r1 = c.clone().sub(b), l0 = r0.length(), l1 = r1.length();
    const from = wp(i), d = target.clone().sub(from), L = Math.min(l0 + l1 - .004, Math.max(.08, d.length())); d.normalize();
    const x = (l0 * l0 - l1 * l1 + L * L) / (2 * L), y = Math.sqrt(Math.max(0, l0 * l0 - x * x)), h = hint.clone().addScaledVector(d, -hint.dot(d)).normalize();
    const u = d.clone().multiplyScalar(x).addScaledVector(h, y), f = d.clone().multiplyScalar(L).sub(u);
    q1.setFromUnitVectors(r0.normalize(), u.normalize()); bones[i].quaternion.copy(wq(parent).invert().multiply(q1));
    q2.setFromUnitVectors(r1.normalize(), f.normalize()); bones[i + 1].quaternion.copy(q1.clone().invert().multiply(q2));
  }
  const mixTo = (o, p, k) => { for (const key in p) { if (Array.isArray(p[key])) p[key].forEach((v, i) => { o[key][i] += (v - o[key][i]) * k; }); else o[key] += (p[key] - o[key]) * k; } };
  const nearest = () => ((Math.round(-aim / STEP - .5) % n) + n) % n;
  return {
    root, letter,
    choose(i) { const d = angle(i) - aim; aim += d - Math.round(d / (Math.PI * 2)) * Math.PI * 2; },
    turn(d) { held = true; aim += d; spin = aim; return nearest(); },
    let() { held = false; const i = nearest(); this.choose(i); return i; },
    labels: () => words.map((w, i) => { const t = STEP * (i + .5) + spin, p = V(Math.sin(t) * R, 0, Math.cos(t) * R); return { i, near: Math.cos(t), p: tilt.localToWorld(p) }; }),
    frame(dt, cam) {
      if (!root.visible) return; clock += dt;
      const was = spin; spin += (aim - spin) * (still || held ? 1 : 1 - Math.exp(-dt * 5)); fast += ((spin - was) / Math.max(dt, .001) - fast) * (1 - Math.exp(-dt * 8)); if (still) fast = 0;
      wheel.rotation.y = spin; band.material.uniforms.uAim.value.set(0, 0, 1).applyQuaternion(root.getWorldQuaternion(q0));
      mixTo(now, POSES[nearest()], still ? 1 : 1 - Math.exp(-dt * 4.2));
      const w = Math.max(-1.6, Math.min(1.6, fast)), air = still ? 0 : Math.sin(clock * 1.5), s = now; // the body follows the wheel as it turns
      bones[0].position.set(air * .003, .95 - s.drop - Math.abs(w) * .012, 0); bones[0].rotation.set(0, s.yaw + w * .28, 0);
      bones[1].rotation.set(s.lean * .6 + air * .008, s.turn * .4 + w * .1, -w * .05); bones[2].rotation.set(s.lean * .6 + air * .012, w * .12, -w * .05); bones[3].rotation.set(s.nod * .4, s.look * .4 + w * .15, s.tilt * .4); bones[4].rotation.set(s.nod * .6, s.look * .6 + w * .18, s.tilt * .6);
      const face = new THREE.Quaternion().setFromAxisAngle(up, s.yaw + w * .28), aimAt = (v, k = 0) => V(...v).add(V(0, k, 0)).applyQuaternion(face), dir = v => V(...v).applyQuaternion(face), swing = Math.abs(w) * .07;
      reach(5, aimAt([s.a[0] + swing, s.a[1] + swing * .6, s.a[2]], air * .004), dir(s.ea)); reach(11, aimAt([s.b[0] - swing, s.b[1] + swing * .6, s.b[2]], air * .004), dir(s.eb));
      reach(8, aimAt(s.fa), dir([.1, 0, 1])); reach(14, aimAt(s.fb), dir([-.1, 0, 1]));
      for (const k of [10, 16]) bones[k].quaternion.copy(wq(k - 1).invert().multiply(face)); // feet stay flat
    }
  };
}
