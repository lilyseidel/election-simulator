import * as E from '../engine.js'; import assert from 'assert';
const mk=(groups,k)=>{const r=[];groups.forEach(([n,...o])=>{for(let i=0;i<n;i++)r.push(...o)});return{n:r.length/k,k,rank:Uint8Array.from(r)}};
// Tennessee capital: 0 Memphis 1 Nashville 2 Chattanooga 3 Knoxville
const t=mk([[42,0,1,2,3],[26,1,2,3,0],[15,2,3,1,0],[17,3,2,1,0]],4);
assert.equal(E.plurality(t).winner,0); assert.equal(E.ranked(t).winner,3); assert.equal(E.headToHead(t).winner,1);
assert.equal(E.borda(t).winner,1); assert.deepEqual(E.borda(t).steps[0].counts,[126,194,173,107]); assert.equal(E.runoff(t).winner,1);
// Condorcet cycle
const c=mk([[23,0,1,2],[17,1,2,0],[2,1,0,2],[10,2,0,1],[8,2,1,0]],3);
assert.equal(E.headToHead(c).winner,-1);
// Sainte-Lague textbook: 53k 24k 23k, 7 seats -> 3,2,2
assert.deepEqual(E.sainteLague([53000,24000,23000],7),[3,2,2]);
const v=E.makeVoters([{x:-.4,y:0,s:.3,w:1},{x:.5,y:.1,s:.3,w:1}]);const b=E.rankAll(v,[{x:-.5,y:0},{x:0,y:.1},{x:.5,y:0},{x:.2,y:-.5}]);
const w={v,b,reach:.5,bar:.05,order:E.districts(v,.4)};
const o=E.ONE.map(m=>m.run(w)),q=E.MANY.map(m=>m.run(w));
o.forEach(r=>r.steps.forEach(s=>{if(['all','round','final','pair'].includes(s.kind))assert.equal(s.counts.reduce((a,b)=>a+b),E.N)}));
q.forEach((r,i)=>{assert.equal(r.seats.reduce((a,b)=>a+b),435);assert.equal(r.votes.reduce((a,b)=>a+b),E.N);console.log(E.MANY[i].id,r.seats,r.gap.toFixed(1),r.heardShare.toFixed(3))});
assert.equal(new Set(w.order).size,E.N);
console.log('ok');
