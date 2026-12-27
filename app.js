// The simulator: state, controls and what each stop on the walk shows.
import * as E from './engine.js';

const $ = id => document.getElementById(id), pc = (v, d = 0) => (v * 100).toFixed(d) + '%', num = v => v.toLocaleString('en-US');
const INK = ['#ff2d61', '#ff9300', '#00b3a4', '#6a3dff', '#74bd0a'], HEX = INK.map(c => parseInt(c.slice(1), 16));
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tri = (r, turn) => [0, 1, 2].map(i => ({ x: +(r * Math.cos(1.571 + turn + i * 2.0944)).toFixed(2), y: +(r * Math.sin(1.571 + turn + i * 2.0944)).toFixed(2) }));

const SCENES = [
  { id: 'all', name: 'Four winners', note: 'Two camps, and three candidates crowd the larger one. Each of the four wins under at least one rule.', crowds: [{ x: .67, y: .03, s: .26, w: 1.41 }, { x: -.67, y: .25, s: .19, w: 1.2 }], c: [{ x: -.75, y: -.4 }, { x: .45, y: .12 }, { x: .26, y: -.2 }, { x: .72, y: -.03 }] },
  { id: 'middle', name: 'Squeezed middle', note: 'The candidate in the centre is most people’s second choice, and few people’s first.', crowds: [{ x: -.55, y: .05, s: .3, w: 1 }, { x: .55, y: -.05, s: .3, w: 1.06 }, { x: 0, y: 0, s: .25, w: .5 }], c: [{ x: -.5, y: .1 }, { x: 0, y: 0 }, { x: .5, y: -.1 }] },
  { id: 'split', name: 'Split vote', note: 'Two similar candidates share the larger camp and hand the lead to the smaller one.', crowds: [{ x: -.42, y: 0, s: .28, w: 1.28 }, { x: .55, y: .05, s: .26, w: 1 }], c: [{ x: -.5, y: .28 }, { x: -.42, y: -.3 }, { x: .52, y: .05 }] },
  { id: 'cycle', name: 'Rock, paper, scissors', note: 'Every candidate loses to someone. Head to head, nobody comes out on top.', crowds: tri(.62, 0).map((p, i) => ({ ...p, s: .13, w: [1.05, 1, .95][i] })), c: tri(.62, .62) },
  { id: 'land', name: 'Landslide', note: 'One broad crowd with a clear favourite. All six one-seat rules agree.', crowds: [{ x: 0, y: 0, s: .42, w: 1 }], c: [{ x: .05, y: .04 }, { x: -.75, y: .3 }, { x: .7, y: -.45 }, { x: -.35, y: -.75 }] }
];
const HOW = {
  plurality: ['Mark one name. The biggest pile wins, even without a majority.', 'Most United States elections'],
  runoff: ['If nobody passes half, the top two face a second vote.', 'The French presidency'],
  ranked: ['Drop the last-place candidate and move those ballots to their next choice, until someone passes half.', 'Ireland’s presidency'],
  pairs: ['Compare every pair of candidates. Whoever beats all the others wins.', 'Clubs and online communities, but no national government'],
  approval: ['Say yes to as many candidates as you like. The most approvals wins.', 'Primaries for mayor of St. Louis'],
  borda: ['With four names, a first choice earns three points, a second two, a third one. The most points wins.', 'Sports awards; Nauru uses a relative of it'],
  districts: ['Voters split into 435 equal districts. Each elects whoever gets the most votes there.', 'Most of the U.S. House'],
  'districts-ranked': ['The same 435 districts, but each one counts ranked ballots until someone passes half.', 'Australia’s House of Representatives'],
  five: ['87 larger districts elect five members each, shared out by votes.', 'Spain and Finland use districts with several seats'],
  mixed: ['217 district winners, then 218 party seats that pull the total back towards the vote.', 'Scotland, Germany and New Zealand, each with its own version'],
  proportional: ['One national count. Seats are shared to match the vote as closely as whole seats allow.', 'The Netherlands and Israel']
};
const TOPICS = ['About me', 'Experience', 'Skills', 'Website', 'LinkedIn'];
const ALL = [...E.ONE, ...E.MANY], byId = id => ALL.find(m => m.id === id);
const orig = id => SCENES.find(s => s.id === id);

/* ---------- State ---------- */
const S = { scene: 'all', cands: null, divide: 1, seed: 7, one: 'plurality', step: 0, many: 'districts', reach: .45, sort: .35, bar: 5, shown: 'districts', extra: [] };
const load = d => { for (const k in S) if (d && d[k] !== undefined && d[k] !== null) S[k] = d[k]; if (!orig(S.scene)) S.scene = 'all'; if (!Array.isArray(S.cands) || S.cands.length < 2) S.cands = fresh(S.scene); if (!E.ONE.some(m => m.id === S.one)) S.one = 'plurality'; if (!E.MANY.some(m => m.id === S.many)) S.many = 'districts'; if (!byId(S.shown)) S.shown = 'districts'; if (!Array.isArray(S.extra)) S.extra = []; };
const fresh = id => orig(id).c.map((c, i) => ({ x: c.x, y: c.y, t: i }));
const save = () => { try { localStorage.setItem('same-ballots', JSON.stringify(S)); } catch { /* private mode */ } };
const past = [];
const remember = () => { past.push(JSON.stringify({ scene: S.scene, cands: S.cands, divide: S.divide, seed: S.seed, extra: S.extra })); if (past.length > 40) past.shift(); $('undo').disabled = false; };

let W = null, R = {}, stage = null, spot = -1;
const name = i => E.TREES[S.cands[i].t], ink = i => INK[S.cands[i].t];

function crowd() { W.v = E.makeVoters([...orig(S.scene).crowds, ...S.extra], S.seed, S.divide); W.order = null; }
function rank() { W.b = E.rankAll(W.v, S.cands); }
function countAll() {
  W.reach = S.reach; W.bar = S.bar / 100; W.order = E.districts(W.v, S.sort);
  ALL.forEach(m => { R[m.id] = m.run(W); });
}
const partyOrder = () => S.cands.map((c, i) => i).sort((a, b) => S.cands[a].x - S.cands[b].x);

/* ---------- Type that measures ----------
   Anybody stretches from half to one and a half times its normal width. We use that axis first,
   and only then squeeze the letters, so a word can fill exactly the space its number deserves. */
const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;top:0;left:0;font:850 100px/1 Anybody,"Arial Black",sans-serif'; const bench = document.createElement('div'); bench.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;overflow:hidden'; bench.ariaHidden = 'true'; bench.append(probe); document.body.append(bench);
let known = {};
const widths = t => known[t] ||= [50, 100, 150].map(w => { probe.style.fontStretch = w + '%'; probe.textContent = t; return probe.offsetWidth || 1; });
function solve(text, px, size) {
  const [a, b, c] = widths(text), want = px / size * 100;
  const wd = want <= b ? 50 + 50 * (want - a) / Math.max(1, b - a) : 100 + 50 * (want - b) / Math.max(1, c - b), w = Math.max(50, Math.min(150, wd));
  const got = w <= 100 ? a + (b - a) * (w - 50) / 50 : b + (c - b) * (w - 100) / 50;
  return { w, sx: want / got };
}
const strips = {};
function strip(id, items, size) { // items: {i, share, label}; shares fill the row
  const box = $(id), sum = items.reduce((a, t) => a + t.share, 0) || 1, key = items.map(t => t.i).join();
  let st = strips[id];
  if (!st || st.key !== key || st.names !== items.map(t => name(t.i)).join()) {
    box.innerHTML = items.map(t => `<div class="cell" role="listitem" data-i="${t.i}" style="--c:${ink(t.i)}"><em aria-hidden="true">${name(t.i)}</em><small></small></div>`).join('');
    st = strips[id] = { key, names: items.map(t => name(t.i)).join(), box, size, cells: [...box.children].map(e => ({ e, em: e.firstChild, sm: e.lastChild, now: 0 })) };
  }
  st.size = size;
  st.cells.forEach((c, k) => { const t = items[k]; c.to = t.share / sum; c.sm.textContent = t.label; c.e.setAttribute('aria-label', `${name(t.i)}: ${t.label}`); c.e.title = `${name(t.i)}: ${t.label}`; });
  if (still) st.cells.forEach(c => { c.now = c.to; });
  st.busy = true;
}
function stretch(dt) {
  for (const id in strips) {
    const st = strips[id]; if (!st.busy) continue;
    const W0 = st.box.clientWidth; if (!W0) continue;
    const gap = 8, size = innerWidth <= 760 ? st.size * .62 : st.size, k = still ? 1 : 1 - Math.exp(-dt * 7); let busy = false;
    st.cells.forEach(c => { c.now += (c.to - c.now) * k; if (Math.abs(c.to - c.now) > .0004) busy = true; else c.now = c.to; });
    const lone = st.cells.map(c => c.now > .002), n = lone.filter(Boolean).length, least = innerWidth <= 760 ? 48 : 64, small = st.cells.reduce((a, c) => a + (c.now > .002 && c.now * W0 < least ? least - c.now * W0 : 0), 0), room = W0 - gap * Math.max(0, n - 1);
    const over = st.cells.reduce((a, c) => a + (c.now * W0 >= least ? c.now : 0), 0) || 1;
    st.cells.forEach((c, i) => {
      if (!lone[i]) { c.e.style.width = '0'; c.e.style.marginRight = '0'; return; }
      const px = c.now * W0 < least ? least : (room - (W0 - over * W0) - small) * 1 * c.now / over + 0; const w = Math.max(least, px), f = solve(c.em.textContent, w, size);
      c.e.style.width = w + 'px'; c.e.style.marginRight = i < st.cells.length - 1 ? gap + 'px' : '0'; c.em.style.fontSize = size + 'px'; c.em.style.fontStretch = f.w.toFixed(1) + '%'; c.em.style.transform = `scaleX(${f.sx.toFixed(4)})`;
    });
    st.busy = busy;
  }
}
// The giant word standing behind the building
const word = { el: $('word').firstElementChild, text: '', w: 0, to: 0, a: 0, ink: '' };
function layWord(dt, at) {
  const c = giant(at); $('word').style.top = free.y0 + 'px';
  const shown = c && Math.abs(target - walk) < .55 || at === 'avenue';
  if (c && (c.t !== word.text || c.c !== word.ink)) { if (word.a < .06 || still) { word.text = c.t; word.ink = c.c; word.w = still ? 1 : .35; } word.a += (0 - word.a) * (1 - Math.exp(-dt * 16)); }
  else word.a += ((c && shown ? 1 : 0) - word.a) * (still ? 1 : 1 - Math.exp(-dt * 7));
  word.w += (1 - word.w) * (still ? 1 : 1 - Math.exp(-dt * 6));
  $('word').style.opacity = word.a.toFixed(3); if (word.a < .01 || !word.text) return;
  const phone = innerWidth <= 760, r = at === 'avenue' ? { x: 0, w: innerWidth } : at === 'compare' && !phone ? { x: free.x + 62, w: free.w - 62 } : free, sky = stage ? stage.horizon() - free.y0 : 1e3, pad = innerWidth <= 760 ? 16 : 30, room = (r.w - pad * 2), cap = Math.max(40, Math.min(innerHeight * (phone ? .15 : at === 'compare' ? .24 : .34), 330, at === 'compare' ? 1e3 : sky / .98));
  let size = Math.min(cap, room / widths(word.text)[1] * 128); const f = solve(word.text, room * word.w, size); f.sx = Math.min(1.12, f.sx);
  const [a, b, d] = widths(word.text), full = (f.w <= 100 ? a + (b - a) * (f.w - 50) / 50 : b + (d - b) * (f.w - 100) / 50) * size / 100 * f.sx;
  const e = word.el; e.textContent = word.text; e.style.color = word.ink; e.style.fontSize = size + 'px'; e.style.fontStretch = f.w.toFixed(1) + '%'; e.style.fontWeight = 850; e.style.transform = `translateX(${(r.x + (r.w - full) / 2).toFixed(1)}px) scaleX(${f.sx.toFixed(4)})`;
}
function giant(at) {
  if (at === 'avenue') return { t: walk < 3 ? 'One person' : '435 people', c: 'var(--ink)' };
  if (at === 'white-house') { const r = R[S.one], last = S.step === r.steps.length - 1; if (r.winner < 0) return last ? { t: 'Nobody', c: '#aeb6bc' } : null; return last ? { t: name(r.winner), c: ink(r.winner) } : { t: r.steps[S.step].kind === 'pair' ? 'Duel ' + (S.step + 1) : 'Round ' + (S.step + 1), c: '#c3cacf' }; }
  if (at === 'compare') { const r = R[S.shown]; if (r.seats) { const b = r.seats.indexOf(Math.max(...r.seats)); return r.seats[b] > 217 ? { t: `${name(b)} ${r.seats[b]}`, c: ink(b) } : { t: 'No majority', c: '#8b9399' }; } return r.winner < 0 ? { t: 'Nobody', c: '#8b9399' } : { t: name(r.winner), c: ink(r.winner) }; }
  return null;
}
// The headline: two lines set to the same width, letters that thin out under the pointer
let letters = [];
function headline() {
  const phone = innerWidth <= 760, rows = phone ? ['Same', 'ballots,', 'different', 'winners'] : ['Same ballots,', 'different winners'], h = $('head'), W0 = innerWidth - (phone ? 32 : Math.max(40, innerWidth * .048));
  const size = Math.min(phone ? 74 : 230, innerHeight * (phone ? .07 : .235), ...rows.map(t => W0 / widths(t)[0] * 100 * .98), Math.max(...rows.map(t => W0 / widths(t)[2] * 100)) * 1.02);
  h.style.fontSize = size + 'px';
  h.innerHTML = rows.map(t => { const f = solve(t, W0, size); return `<span aria-hidden="true" style="font-stretch:${f.w.toFixed(1)}%;transform:scaleX(${Math.min(1.25, f.sx).toFixed(4)})">${[...t].map(c => c === ' ' ? ' ' : `<i>${c}</i>`).join('')}</span>`; }).join('');
  letters = [...h.querySelectorAll('i')].map(e => { const b = e.getBoundingClientRect(); return { e, x: b.left + b.width / 2, y: b.top + b.height / 2, v: 850 }; });
}
function thin() { for (const l of letters) { const d = Math.hypot(l.x - mouse.x, l.y - mouse.y), v = 850 - 700 * Math.exp(-(d * d) / 42000) * mouse.on; l.v += (v - l.v) * .16; const r = Math.round(l.v); if (r !== l.r) { l.r = r; l.e.style.fontWeight = r; } } }

/* ---------- Panels ---------- */
const swatch = i => `style="--c:${ink(i)}"`;
const pick = (box, list, cur) => { if (box.children.length !== list.length) box.innerHTML = list.map(m => `<button data-id="${m.id}">${m.name}</button>`).join(''); [...box.children].forEach((b, i) => { b.setAttribute('aria-pressed', list[i].id === cur); }); };

function drawVoters() {
  pick($('scenes'), SCENES, S.scene);
  $('scene-note').textContent = S.extra.length ? `Your own electorate, with ${S.extra.length} added crowd${S.extra.length > 1 ? 's' : ''}.` : orig(S.scene).note;
  const n = Array(S.cands.length).fill(0); for (let i = 0; i < E.N; i++) n[W.b.rank[i * W.b.k]]++;
  strip('first', n.map((v, i) => ({ i, share: v, label: pc(v / E.N, 1) })), 104);
  $('divide-o').textContent = S.divide < .35 ? 'Barely' : S.divide < .8 ? 'A little' : S.divide < 1.2 ? 'As given' : 'Deeply';
  $('add').disabled = S.cands.length > 4; $('drop').disabled = S.cands.length < 3;
}
const joined = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
function drawOne() {
  const r = R[S.one], st = r.steps[S.step = Math.min(S.step, r.steps.length - 1)], last = S.step === r.steps.length - 1, w = r.winner;
  pick($('one'), E.ONE, S.one); $('one-how').textContent = S.one === 'borda' ? `A first choice earns ${W.b.k - 1} points, a last choice none. The most points wins.` : HOW[S.one][0];
  $('turn').hidden = r.steps.length < 2; $('back').disabled = S.step < 1; $('next').disabled = last;
  $('round').textContent = st.kind === 'pair' ? `${name(st.pair[0])} or ${name(st.pair[1])}` : S.one === 'runoff' ? (S.step ? 'The runoff' : 'First vote') : `Round ${S.step + 1} of ${r.steps.length}`;
  strip('one-rows', st.counts.map((c, i) => ({ i, share: st.out.includes(i) ? 0 : c, label: st.max ? num(c) + ' points' : pc(c / E.N, 1) })), 104);
  let t = '';
  if (st.kind === 'marks') t = `Voters approve ${st.marks.toFixed(1)} candidates on average, so the shares add up to more than 100%.`;
  else if (st.kind === 'points') t = 'Points reward broad support: a second choice from everyone can beat a first choice from some.';
  else if (st.kind === 'pair') { const [a, b] = st.pair, x = st.counts[a] >= st.counts[b] ? a : b; t = `${name(x)} is preferred by ${pc(st.counts[x] / E.N, 1)}. ` + (w < 0 ? 'But every candidate loses at least one of these contests.' : `${name(w)} wins every contest.`); }
  else if (st.cut && st.cut.length) t = `${joined(st.cut.map(name))} ${st.cut.length > 1 ? 'are' : 'is'} out. Those ballots move to their next choice still standing.`;
  else { const top = Math.max(...st.counts) / E.N; t = top > .5 ? 'That is an outright majority.' : `${pc(1 - top, 0)} of voters wanted someone other than the leader.`; }
  $('one-note').textContent = t;
  $('reach-box').hidden = S.one !== 'approval'; $('reach-o').textContent = S.reach < .35 ? 'Rarely' : S.reach < .65 ? 'Sometimes' : 'Often';
}
function drawMany() {
  const r = R[S.many], big = r.seats.indexOf(Math.max(...r.seats)), maj = r.seats[big] > E.SEATS / 2;
  pick($('many'), E.MANY, S.many); $('many-how').textContent = HOW[S.many][0];
  $('many-win').textContent = maj ? `${name(big)} controls the House with ${r.seats[big]} seats.` : `No majority. ${name(big)} leads with ${r.seats[big]} of the 218 seats needed.`;
  strip('votes-row', partyOrder().map(i => ({ i, share: r.votes[i], label: pc(r.votes[i] / E.N) })), 34);
  strip('many-rows', partyOrder().map(i => ({ i, share: r.seats[i], label: `${r.seats[i]} seat${r.seats[i] === 1 ? '' : 's'}` })), 84);
  $('heard').textContent = pc(r.heardShare); $('gap').textContent = r.gap.toFixed(1);
  const d = ['districts', 'districts-ranked', 'five'].includes(S.many);
  $('sort-box').hidden = !(d || S.many === 'mixed'); $('bar-box').hidden = d;
  $('sort-o').textContent = S.sort < .15 ? 'Scattered' : S.sort < .5 ? 'Somewhat' : S.sort < .85 ? 'Mostly' : 'Entirely'; $('bar-o').textContent = S.bar ? S.bar + '%' : 'None';
}
function drawCompare() {
  const wins = E.ONE.map(m => R[m.id].winner), set = [...new Set(wins.filter(w => w >= 0))], ma = E.MANY.filter(m => Math.max(...R[m.id].seats) > E.SEATS / 2).length;
  const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
  $('sum-note').innerHTML = `<b>${set.length === 1 ? (wins.includes(-1) ? `Only ${name(set[0])} ever wins.` : `${name(set[0])} wins under every one-seat rule.`) : `${words[set.length]} winners, one set of ballots.`}</b> ${ma === 0 ? 'No House rule gives' : ma === 5 ? 'Every House rule gives' : `${words[ma]} of five House rules give${ma === 1 ? 's' : ''}`} one party a majority.`;
  $('res-one').innerHTML = E.ONE.map(m => { const w = R[m.id].winner; return `<button data-id="${m.id}" aria-pressed="${m.id === S.shown}"><span>${m.name}</span><span class="who" ${w < 0 ? 'style="--c:var(--soft)"' : swatch(w)}>${w < 0 ? 'Nobody' : name(w)}</span></button>`; }).join('');
  $('res-many').innerHTML = E.MANY.map(m => { const r = R[m.id]; return `<button data-id="${m.id}" aria-pressed="${m.id === S.shown}"><span>${m.name}</span><span class="stack" role="img" aria-label="${partyOrder().map(i => name(i) + ' ' + r.seats[i]).join(', ')}">${partyOrder().map(i => `<i style="--c:${ink(i)};width:${r.seats[i] / E.SEATS * 100}%"></i>`).join('')}<u></u></span></button>`; }).join('');
  const f = R[S.shown];
  if (f.seats) strip('final', partyOrder().map(i => ({ i, share: f.seats[i], label: `${f.seats[i]} seat${f.seats[i] === 1 ? '' : 's'}` })), 104);
  else { const st = f.steps[f.steps.length - 1]; if (f.matrix) strip('final', S.cands.map((c, i) => { const won = f.matrix[i].filter((v, j) => j !== i && v > f.matrix[j][i]).length; return { i, share: won, label: `${won} duel${won === 1 ? '' : 's'} won` }; }), 104); else strip('final', st.counts.map((c, i) => ({ i, share: st.out.includes(i) ? 0 : c, label: st.max ? num(c) + ' points' : pc(c / E.N, 1) })), 104); }
}
$('rules').innerHTML = ALL.map(m => `<div><h3>${m.name}</h3><p>${HOW[m.id][0]}</p><p>${HOW[m.id][1]}</p></div>`).join('');

/* ---------- What the dots do at each stop ---------- */
const STOPS = ['start', 'voters', 'white-house', 'capitol', 'compare', 'about'];
function perform(instant) {
  if (!stage) return;
  stage.setInks(S.cands.map(c => HEX[c.t]));
  const at = STOPS[spot];
  stage.markers(at === 'voters' ? S.cands.map(c => ({ ...c, hex: HEX[c.t] })) : []);
  stage.plinths(at === 'white-house' ? S.cands.length : 0);
  if (at !== 'white-house') stage.winner(null);
  if (at !== 'capitol') stage.lamp(null);
  if (at === 'start') stage.layouts.walk();
  if (at === 'voters') stage.layouts.lawn(W.v, W.b, instant);
  if (at === 'white-house') { const r = R[S.one], last = S.step === r.steps.length - 1; stage.layouts.columns(W.b, r.steps[S.step]); stage.winner(last && r.winner >= 0 ? HEX[S.cands[r.winner].t] : null); }
  if (at === 'capitol') { const r = R[S.many], b = r.seats.indexOf(Math.max(...r.seats)); stage.layouts.fan(r, partyOrder()); stage.lamp(r.seats[b] > E.SEATS / 2 ? HEX[S.cands[b].t] : null); }
  if (at === 'about') stage.layouts.gather(W.b);
  if (at === 'compare') {
    const r = R[S.shown], one = E.ONE.some(m => m.id === S.shown);
    if (one) stage.layouts.figure('house', r.winner < 0 ? [{ c: -1, v: 1 }] : [{ c: r.winner, v: 1 }]);
    else stage.layouts.figure('capitol', partyOrder().map(i => ({ c: i, v: r.seats[i] / E.SEATS })));
  }
  tags();
}

/* ---------- Tags pinned to the scene ---------- */
let pins = [];
function tags() {
  const box = $('tags'), at = STOPS[spot]; if (box.querySelector('.held')) return;
  const keep = document.activeElement?.classList.contains('grip') ? document.activeElement.dataset.i : null;
  box.innerHTML = ''; pins = [];
  const pin = (html, where, cls = '', el = 'div') => { const e = document.createElement(el); e.className = 'tag ' + cls; e.innerHTML = `<span>${html}</span>`; box.append(e); pins.push({ e, where }); return e; };
  if (at === 'voters') {
    S.cands.forEach((c, i) => { const e = pin(name(i), () => { const p = stage.ground(S.cands[i].x, S.cands[i].y); p.y = 15.5; return p; }, 'grip', 'button'); e.dataset.i = i; e.setAttribute('aria-label', `${name(i)}. Drag, or use the arrow keys, to move this candidate`); grip(e, i); if (keep === String(i)) e.focus({ preventScroll: true }); });
  }
  if (at === 'white-house') {
    const st = R[S.one].steps[S.step], k = S.cands.length;
    S.cands.forEach((c, i) => { const s = st.counts[i] / (st.max || E.N); if (st.out.includes(i)) return; pin(`<strong>${st.max ? (st.counts[i] / 1000).toFixed(1) + 'k' : (s * 100).toFixed(1)}</strong>${name(i)}`, () => { const p = stage.columnTop(i, k, s); p.y += 3.4; return p; }); });
    pin(innerWidth <= 760 ? 'Half' : st.max ? 'Half of all possible points' : 'Half of all voters', () => stage.barAt(k), 'plain');
  }
  if (at === 'capitol') pin('218 for a majority', () => stage.majority, 'plain');
}
function follow() {
  const W0 = innerWidth, show = Math.abs(target - walk) < .3;
  for (const { e, where } of pins) { if (!where) continue; const p = stage.screen(where()), h = e.firstChild.offsetWidth / 2 + 6, x = e.classList.contains('grip') ? p.x : Math.max(free.x + h, Math.min(W0 - h, p.x)); e.style.transform = `translate(${x.toFixed(1)}px,${p.y.toFixed(1)}px)`; e.classList.toggle('off', !show || !p.front); }
}
function moved(i, x, y) { const c = S.cands[i], m = v => Math.max(-1.15, Math.min(1.15, v)); c.x = m(x); c.y = m(y); rank(); drawVoters(); if (stage) { stage.markers(S.cands.map(k => ({ ...k, hex: HEX[k.t] }))); stage.layouts.lawn(W.v, W.b, true); } }
function settle() { countAll(); S.step = 0; drawOne(); drawMany(); drawCompare(); save(); }
function grip(e, i) {
  let off = null, due = null, drawn = false;
  e.addEventListener('pointerdown', v => { v.preventDefault(); e.focus({ preventScroll: true }); e.setPointerCapture(v.pointerId); remember(); const o = stage.opinion(v.clientX, v.clientY), c = S.cands[i]; off = o ? { x: c.x - o.x, y: c.y - o.y } : null; e.classList.add('held'); });
  e.addEventListener('pointermove', v => { if (!off) return; due = [v.clientX, v.clientY]; if (!drawn) { drawn = true; requestAnimationFrame(() => { drawn = false; if (!off) return; const o = stage.opinion(...due); if (o) moved(i, o.x + off.x, o.y + off.y); }); } });
  const end = () => { if (!off) return; off = null; e.classList.remove('held'); settle(); };
  e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end);
  e.addEventListener('keydown', v => { const d = { ArrowLeft: [-.05, 0], ArrowRight: [.05, 0], ArrowUp: [0, .05], ArrowDown: [0, -.05] }[v.key]; if (!d) return; v.preventDefault(); if (!v.repeat) remember(); moved(i, S.cands[i].x + d[0], S.cands[i].y + d[1]); settle(); });
}

/* ---------- Controls ---------- */
function everything() { crowd(); rank(); drawVoters(); settle(); perform(); }
$('scenes').onclick = e => { const id = e.target.dataset.id; if (!id) return; remember(); S.scene = id; S.cands = fresh(id); S.divide = 1; S.extra = []; $('divide').value = 1; everything(); };
$('undo').onclick = () => { const p = past.pop(); if (!p) return; Object.assign(S, JSON.parse(p)); $('divide').value = S.divide; $('undo').disabled = !past.length; everything(); };
$('add').onclick = () => { remember(); const t = [0, 1, 2, 3, 4].find(t => !S.cands.some(c => c.t === t)); let best = null; for (let k = 0; k < 60; k++) { const x = Math.sin(k * 2.4) * .9 * Math.sqrt(k / 60), y = Math.cos(k * 2.4) * .8 * Math.sqrt(k / 60), d = Math.min(...S.cands.map(c => Math.hypot(c.x - x, c.y - y))); if (!best || d > best.d) best = { x, y, d }; } S.cands.push({ x: best.x, y: best.y, t }); everything(); };
$('drop').onclick = () => { remember(); S.cands.pop(); everything(); };
$('again').onclick = () => { remember(); S.seed = (S.seed * 31 + 17) % 99991; everything(); };
const slide = (id, key, fn) => { const el = $(id); let due = false; el.oninput = () => { S[key] = +el.value; if (due) return; due = true; requestAnimationFrame(() => { due = false; fn(); }); }; el.onchange = save; };
$('divide').addEventListener('pointerdown', () => remember()); $('divide').addEventListener('keydown', e => { if (e.key.startsWith('Arrow') && !e.repeat) remember(); });
slide('divide', 'divide', () => { crowd(); rank(); drawVoters(); settle(); if (stage) stage.layouts.lawn(W.v, W.b, true); });
slide('reach', 'reach', () => { W.reach = S.reach; R.approval = byId('approval').run(W); drawOne(); drawCompare(); perform(); });
const seats = ids => () => { W.bar = S.bar / 100; W.order = E.districts(W.v, S.sort); ids.forEach(id => { R[id] = byId(id).run(W); }); drawMany(); drawCompare(); perform(); };
slide('sort', 'sort', seats(['districts', 'districts-ranked', 'five', 'mixed'])); slide('bar', 'bar', seats(['mixed', 'proportional']));
const refocus = (box, id) => $(box).querySelector(`[data-id="${id}"]`)?.focus({ preventScroll: true });
let timer = 0;
function play() { clearInterval(timer); if (still || R[S.one].steps.length < 2) return; timer = setInterval(() => { if (S.step >= R[S.one].steps.length - 1 || STOPS[spot] !== 'white-house') return clearInterval(timer); S.step++; drawOne(); perform(); }, 2600); }
$('one').onclick = e => { const id = e.target.dataset.id; if (!id) return; S.one = id; S.step = 0; drawOne(); perform(); play(); save(); };
$('back').onclick = () => { clearInterval(timer); S.step--; drawOne(); perform(); }; $('next').onclick = () => { clearInterval(timer); S.step++; drawOne(); perform(); };
$('many').onclick = e => { const id = e.target.dataset.id; if (!id) return; S.many = id; drawMany(); perform(); save(); };
for (const b of ['res-one', 'res-many']) $(b).onclick = e => { const t = e.target.closest('button'); if (!t) return; S.shown = t.dataset.id; drawCompare(); perform(); save(); refocus(b, S.shown); };
$('revisit').onclick = () => $('voters').scrollIntoView();
$('copy').onclick = async e => {
  const text = [`Same ballots: ${orig(S.scene).name}, ${num(E.N)} voters`, `First choices: ${R.plurality.steps[0].counts.map((c, i) => `${name(i)} ${pc(c / E.N, 1)}`).join(', ')}`, '', 'One seat', ...E.ONE.map(m => `${m.name}: ${R[m.id].winner < 0 ? 'no clear winner' : name(R[m.id].winner)}`), '', '435 seats', ...E.MANY.map(m => `${m.name}: ${partyOrder().map(i => `${name(i)} ${R[m.id].seats[i]}`).join(', ')}`)].join('\n');
  try { await navigator.clipboard.writeText(text); e.target.textContent = 'Copied'; } catch { e.target.textContent = 'Copy was blocked'; }
  setTimeout(() => { e.target.textContent = 'Copy these results'; }, 1800);
};

/* ---------- About: the wheel and the words ---------- */
let topic = -1;
function talk(i, turned) { if (i !== topic) { topic = i; pick($('topics'), TOPICS.map((t, k) => ({ id: String(k), name: t })), String(i)); [...$('me').children].forEach((a, k) => { a.hidden = k !== i; }); } if (!turned) stage?.person().choose(i); }
$('topics').onclick = e => { const id = e.target.dataset.id; if (id) talk(+id); };
function setLed() { const box = $('led'), e = box.firstElementChild, size = innerWidth <= 760 ? 62 : 84, f = solve(e.textContent, box.clientWidth || 1, size); e.style.fontSize = size + 'px'; e.style.fontStretch = f.w.toFixed(1) + '%'; e.style.transform = `scaleX(${f.sx.toFixed(4)})`; }

/* ---------- The walk: scroll position to camera ---------- */
let shade = '', marksY = [], target = 0, walk = 0, free = { x: 0, w: 0, y0: 66 }, mouse = { x: -999, y: -999, on: 0 }, dpr = 1, slow = 0;
const KEY = [0, 1, 2, 5, 6, 7];
function measure() {
  const w = innerWidth, h = innerHeight, phone = w <= 760;
  marksY = STOPS.map(id => { const b = $(id).getBoundingClientRect(), t = b.top + scrollY; return [t, Math.max(t, t + b.height - h)]; }); marksY[0][1] = h * .12;
  known = {}; headline(); setLed(); Object.values(strips).forEach(t => { t.busy = true; });
  if (!stage) return;
  const col = phone ? 0 : Math.max(20, w * .024) + 345, low = phone ? 0 : 172;
  const wide = col + 62, side = phone ? { x: 6, y: 56, w: w - 12, h: h * .55 - 60 } : { x: col, y: 74, w: w - col - 16, h: h - 74 - low }; free = { ...side, y0: phone ? 58 : 66 };
  stage.resize(w, h, dpr, { hero: phone ? { x: 0, y: h * .45, w, h: h * .38 } : { x: w * .02, y: h * .42, w: w * .96, h: h * .5 }, full: { x: 0, y: 0, w, h }, side, person: phone ? { x: 0, y: 54, w, h: h * .55 - 58 } : { x: wide, y: 60, w: w - wide - 16, h: h - 60 - 150 }, top: phone ? { x: 0, y: h * .17, w, h: h * .36 } : { x: col + 60, y: h * .34, w: w - col - 80, h: h * .46 } });
}
function read() {
  const y = scrollY; let s = 0, at = 0;
  for (let i = 0; i < marksY.length; i++) { if (y >= marksY[i][0]) { s = KEY[i]; at = i; } if (y > marksY[i][1] && i + 1 < marksY.length) { const f = (y - marksY[i][1]) / Math.max(1, marksY[i + 1][0] - marksY[i][1]); if (f < 1) { s = KEY[i] + (KEY[i + 1] - KEY[i]) * f; at = f > (i === 2 ? .64 : .5) ? i + 1 : i; } } }
  target = s;
  if (at !== spot) { spot = at; stage?.orbit(0); tipFor = null; only(null); if (STOPS[at] === 'white-house') { S.step = 0; drawOne(); play(); } else clearInterval(timer); perform(); }
  document.querySelectorAll('header nav a').forEach(a => { a.hash === '#' + STOPS[at] ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'); });
}
addEventListener('scroll', read, { passive: true });
let lastW = 0, lastH = 0;
addEventListener('resize', () => { if (innerWidth === lastW && Math.abs(innerHeight - lastH) < 90 && innerWidth <= 760) return; lastW = innerWidth; lastH = innerHeight; measure(); read(); });
/* Touching the model: point for an x-ray, drag to turn it, tap to send a ripple */
const view = $('view'); let hold = null;
const only = i => { stage?.only(i == null ? null : HEX[S.cands[i].t]); };
addEventListener('pointermove', e => {
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = e.pointerType === 'touch' ? 0 : 1;
  if (!stage) return; const at = STOPS[spot], on = e.target === view;
  if (e.pointerType !== 'touch') stage.lean(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2);
  stage.lens(e.clientX, e.clientY, on && at !== 'voters' && at !== 'compare');
  if (at === 'compare') stage.hand(e.clientX, e.clientY); else stage.hand(null);
  if (hold) { const dx = e.clientX - hold.x; if (Math.abs(dx) > 5) hold.moved = true; if (hold.moved && at === 'about') { talk(stage.person().turn((e.clientX - (hold.last ?? hold.x)) / innerWidth * 5), true); hold.last = e.clientX; } else if (hold.moved && at !== 'voters') stage.orbit(hold.yaw - dx / innerWidth * 2.2); }
  else if (at === 'capitol') tip(on ? stage.seatAt(e.clientX, e.clientY) : null);
}, { passive: true });
view.addEventListener('pointerdown', e => { if (stage) hold = { x: e.clientX, y: e.clientY, yaw: stage.yaw, moved: false }; });
addEventListener('pointercancel', () => { if (hold?.moved && STOPS[spot] === 'about') talk(stage.person().let(), true); hold = null; stage?.hand(null); });
addEventListener('pointerup', e => {
  if (e.pointerType === 'touch') { stage?.hand(null); stage?.lens(-999, -999, false); }
  const h = hold; hold = null; if (h?.moved && stage && STOPS[spot] === 'about') talk(stage.person().let(), true); if (!h || h.moved || !stage || Math.hypot(e.clientX - h.x, e.clientY - h.y) > 8) return;
  stage.pulse(e.clientX, e.clientY);
  if (STOPS[spot] === 'about') { let hit = null, d = 120; for (const l of stage.person().labels()) { const q = stage.screen(l.p), m = Math.hypot(q.x - e.clientX, (q.y - e.clientY) * 2); if (l.near > 0 && m < d) { d = m; hit = l.i; } } if (hit != null) talk(hit); }
  if (STOPS[spot] === 'capitol') tip(stage.seatAt(e.clientX, e.clientY));
  if (STOPS[spot] === 'voters') { const o = stage.opinion(e.clientX, e.clientY); if (o && Math.hypot(o.x, o.y) < 1.4) { remember(); const all = [...orig(S.scene).crowds, ...S.extra].reduce((a, c) => a + c.w, 0); S.extra = [...S.extra, { x: +o.x.toFixed(2), y: +o.y.toFixed(2), s: .13, w: +(all * .16).toFixed(3) }].slice(-8); everything(); } }
});
let tipFor = null;
function tip(s) {
  if ((s && s.id) === (tipFor && tipFor.id)) return; tipFor = s; document.querySelector('.tip')?.remove(); pins = pins.filter(p => !p.tip); if (!s) return;
  const e = document.createElement('div'); e.className = 'tag tip'; e.innerHTML = `<span>${name(s.party)} holds this seat. ${s.heard} of its ${s.all} voters helped</span>`; $('tags').append(e); pins.push({ e, where: () => s.p, tip: true });
}
document.querySelectorAll('.type').forEach(t => { t.addEventListener('pointerover', e => { const c = e.target.closest('.cell'); if (c) only(+c.dataset.i); }); t.addEventListener('pointerleave', () => only(null)); });
for (const id of ['scenes', 'one', 'many', 'res-one', 'res-many', 'topics']) $(id).addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const b = [...$(id).children], n = b[(b.indexOf(document.activeElement) + d + b.length) % b.length], key = n.dataset.id; n.click(); $(id).querySelector(`[data-id="${key}"]`).focus({ preventScroll: true }); });

function run() {
  let last = performance.now(), age = 0;
  const tick = now => {
    requestAnimationFrame(tick); const raw = (now - last) / 1000, dt = Math.min(.05, raw); last = now; if (document.hidden) return;
    const covered = $('notes').getBoundingClientRect().top <= 0; if (covered) return;
    age += dt; walk += (target - walk) * (still ? 1 : 1 - Math.exp(-dt * 5.5)); if (Math.abs(target - walk) < .0005) walk = target;
    const dark = Math.max(0, Math.min(1, (walk - 5.25) / .5, (6.75 - walk) / .4)); stage.U.uPlate.value = dark; stage.U.uDraw.value = still ? 1 : Math.min(1, .01 + (age / 3.2) ** 1.7);
    const mixed = `rgb(${[236, 238, 239].map(v => Math.round(v * (1 - dark))).join()})`; if (mixed !== shade) { shade = mixed; document.documentElement.style.setProperty('--bg', mixed); stage.U.uBg.value.setRGB(236 / 255 * (1 - dark), 238 / 255 * (1 - dark), 239 / 255 * (1 - dark)); document.documentElement.classList.toggle('night', dark > .5); }
    const at = walk > 2.35 && walk < 3.85 ? 'avenue' : STOPS[spot], gone = Math.max(0, 1 - walk * 2.6); $('head').style.opacity = gone; $('head').style.transform = `translateY(${-walk * 220}px)`; if (gone && !still) thin();
    stretch(dt); layWord(dt, at);
    stage.setWalk(walk); stage.frame(dt, now / 1000); follow();
    if (age > 4 && raw < .4) { slow = slow * .95 + raw * .05; if (slow > .036 && dpr > 1) { dpr = Math.max(1, dpr - .35); slow = .02; measure(); } } // ease off on slower devices
  };
  requestAnimationFrame(tick);
}

async function begin(saved) {
  let old = null; try { old = JSON.parse(localStorage.getItem('same-ballots')); } catch { /* none */ }
  load(saved && saved.scene ? saved : old);
  W = {}; for (const k of ['divide', 'reach', 'sort', 'bar']) $(k).value = S[k]; $('undo').disabled = true;
  talk(0, true); crowd(); rank(); drawVoters(); settle(); measure();
  dpr = Math.min(innerWidth <= 760 ? 2 : 1.75, devicePixelRatio || 1); lastW = innerWidth; lastH = innerHeight;
  try {
    const { createStage } = await import('./stage.js');
    stage = createStage($('view'), { still, words: TOPICS });
    measure(); if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
    read(); walk = target; run();
  } catch (err) {
    console.error(err); const p = document.createElement('p'); p.id = 'flat'; p.textContent = 'The 3D view needs WebGL, which this browser has turned off. Every count still works.'; document.body.append(p); read(); setInterval(() => { stretch(.05); }, 50);
  }
  document.fonts?.load?.('850 100px Anybody').catch(() => {}).then(() => document.fonts.ready).then(() => { known = {}; measure(); stage?.printLawn(); if (stage && walk > 5.6) stage.person().letter(); read(); });
  window.sameBallots = { S, R, E };
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => S);
hot?.ready ? hot.ready(begin) : begin(hot?.data);
