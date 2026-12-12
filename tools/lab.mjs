// Daily-passage lab: node tools/lab.mjs writes lab.html (not committed, see .gitignore), a copy of
// index.html with a panel that plays every combination the Daily can deal (plan()/pas() in
// index.html) one at a time, through Practice, so the owner can approve or reject each. Nothing in
// index.html changes for it: the copy gets a few hooks by text replacement (each must match once).
// Serve the folder (python -m http.server) and open /lab.html; the verdicts stay in localStorage
// (pulse_lab) and "Ergebnis kopieren" puts them on the clipboard.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let html = readFileSync(join(root, 'index.html'), 'utf8');
const hook = (a, b) => { const n = html.split(a).length - 1; if (n !== 1) throw new Error(`hook matches ${n} times: ${a}`); html = html.replace(a, b); };

// the lab deals the passages instead of Practice, names them, and sets the round's length
hook('function pspec(k,n,d){', 'function pspec(k,n,d){if(window.LAB&&LAB.k)return LAB.mk(n);');
hook('const ptName=k=>(', 'const ptName=k=>window.LAB&&LAB.k?LAB.name:(');
hook("ptName(G.pt)+': '+PT.find(q=>q[0]===G.pt)[2].toLowerCase()", "ptName(G.pt)+(window.LAB&&LAB.k?'':': '+PT.find(q=>q[0]===G.pt)[2].toLowerCase())");
hook('G.pend={at:v+(G.res.length>=10?950:g===3?800:560),fn:G.res.length>=10?finish:next}', 'G.pend={at:v+(G.res.length>=LN()?950:g===3?800:560),fn:G.res.length>=LN()?finish:next}');
hook("k==='prac'?'Practice · '+ptName(G.pt)+' · '+Math.min(G.res.length+1,10)+' / 10'", "k==='prac'?'Practice · '+ptName(G.pt)+' · '+Math.min(G.res.length+1,LN())+' / '+LN()");
hook('function pspec(k,n,d){', 'const LN=()=>window.LAB&&LAB.k?LAB.n:10;\nfunction pspec(k,n,d){');
hook("innerHTML='of 10 hit'", "innerHTML='of '+LN()+' hit'");
hook("act('bPrO',prScreen);", "act('bPrO',()=>window.LAB&&LAB.k?LAB.open():prScreen());");
// the game's state for the panel
html = html.replace(/\nconst SEED=(.*);\n/, (m, a) => `\nconst SEED=${a};window.__D=()=>({G,DAY,SEED});\n`);
if (!html.includes('window.__D=')) throw new Error('SEED hook');
html = html.replace(/<title>[^<]*<\/title>/, '<title>Pulse Daily-Lab</title>\n<meta name="claude:search" content="A playable lab for the one-tap timing game Pulse: every combination of shape movement and passage type its Daily can deal, as a short round to play and rate with thumbs up or down. Neon shapes on a dark field; the ratings can be copied as text.">');
if (!html.includes('Pulse Daily-Lab')) throw new Error('title');

const lab = String.raw`
<style>
#labP{position:fixed;inset:0;z-index:50;overflow:auto;background:rgba(8,6,14,.97);color:#fff8ee;font:15px/1.4 "DM Sans",system-ui,sans-serif;padding:16px 14px 90px}
#labP h1{font:800 20px Unbounded,system-ui,sans-serif;margin:4px 0 2px}#labP h2{font:700 14px Unbounded,system-ui,sans-serif;margin:22px 0 6px;opacity:.85}
#labP p.i{margin:4px 0 10px;opacity:.7;font-size:13px}
.lr{display:flex;align-items:center;gap:8px;padding:8px 10px;margin:6px 0;border:1px solid rgba(255,248,238,.15);border-radius:12px}
.lr.y{border-color:#8af5a8;background:rgba(138,245,168,.08)}.lr.n{border-color:#ff6b6b;background:rgba(255,107,107,.08)}
.lr .t{flex:1;min-width:0}.lr .t b{display:block}.lr .t small{opacity:.65}.lr .t .rr{display:block;width:100%;margin-top:6px;font:inherit;font-size:13px;color:#ffa94d;background:rgba(0,0,0,.35);border:1px solid rgba(255,169,77,.4);border-radius:8px;padding:6px 8px}
.lr button,#labP .bar button{font:inherit;color:inherit;background:rgba(255,248,238,.08);border:1px solid rgba(255,248,238,.25);border-radius:10px;padding:8px 10px;cursor:pointer}
.lr button.on{background:rgba(255,248,238,.3)}
#labP .bar{position:fixed;left:0;right:0;bottom:0;display:flex;gap:8px;padding:10px 14px;background:rgba(8,6,14,.97);border-top:1px solid rgba(255,248,238,.15)}
#labP .bar span{flex:1;align-self:center;opacity:.8}
#labB{position:fixed;z-index:49;left:12px;bottom:12px;font:700 13px Unbounded,system-ui,sans-serif;color:#fff8ee;background:rgba(8,6,14,.8);border:1px solid rgba(255,248,238,.35);border-radius:10px;padding:8px 12px}
#labX{width:100%;height:120px;margin-top:10px;background:#111;color:#fff;border-radius:8px;display:none}
</style>
<div id="labP"></div><button id="labB">Lab</button>
<script>
(function(){
  const NM={out:'Reverse',tick:'Tick',lock:'Lock',bnc:'Bounce',br:'Breath',cv:'Converge'};
  const OP={salvo:'Salvo (Verdichten)',sp:'Scatter (Verteilen)',ghost:'Blind (Verblassen)',no:'Finte / Decoy (Täuschen)'};
  // the Daily's own rules (plan() in index.html), so the lab marks what a Daily can deal today
  const OK={salvo:['out','tick'],sp:['out','tick','lock','bnc','br'],ghost:['out','tick'],no:['out','tick']};
  const one=(pos,e)=>()=>{const r=mulberry(Math.floor(Math.random()*2**31)+1);r.pl=[];r.pl[pos]=e;return pas(pos,r)};
  const L=[],add=(g,id,name,sub,n,mk,note)=>L.push({g,id,name,sub,n,mk,note});
  // 1. each movement alone, as the Daily teaches it (middle of a Daily: passage 3)
  for(const m in NM)add('Bewegung allein','m:'+m,NM[m],'eine Form, mittleres Tempo',4,i=>one(3,[m])());
  // 2. each operator once on a plain shape, as the Daily introduces it
  for(const o in OP)add('Operator an einfacher Form','o:'+o,OP[o].split(' (')[0],'wie der Daily ihn einführt',4,i=>one(5,['op',o])());
  // 3. the twist: the operator on one movement; the round plays two normal passages, then two hard ones
  for(const o in OP)for(const m of OK[o])add('Wendung: '+OP[o],'w:'+o+':'+m,OP[o].split(' (')[0]+' · '+NM[m],'2 normal, dann 2 schwer',4,i=>one(6,[o,[m],i>=2?1:0])());
  // 4. the finale: the operator on both movements mixed; two small, then two big
  for(const o in OP){const ms=OK[o];for(let a=0;a<ms.length;a++)for(let b=a+1;b<ms.length;b++){const p=[ms[a],ms[b]];
    add('Finale: '+OP[o],'f:'+o+':'+p.join('+'),OP[o].split(' (')[0]+' · '+NM[p[0]]+' + '+NM[p[1]],'2 klein, dann 2 groß',4,i=>one(8,[o,p,i>=2?1:0])())}}
  // 5. not in the Daily today: Blind on the movements the Blind days leave out (singles, no row)
  for(const m of ['bnc','br','cv','lock'])add('Kandidaten (heute nicht im Daily)','c:ghost:'+m,'Blind · '+NM[m],'Einzelform, ausgeblendet',4,i=>{const R=one(6,['ghost',[m],i>=2?1:0])();return R},m==='lock'?'Blind-Mutator lässt Locks sichtbar':'');
  // 6. whole Dailies from #8 on, as they will come
  const days=[];for(let d=8;d<=21;d++)days.push(d);
  for(const d of days){const t=new Date(2026,11,8+d),s=t.getFullYear()*1e4+(t.getMonth()+1)*100+t.getDate();
    add('Ganze Dailies','d:'+d,'Daily #'+d+' · '+t.getDate()+'.'+(t.getMonth()+1)+'.',()=>'',10,null)}
  L.forEach(x=>{if(x.g!=='Ganze Dailies')return;const d=+x.id.slice(2),t=new Date(2026,11,8+d),s=t.getFullYear()*1e4+(t.getMonth()+1)*100+t.getDate();let rng=null;
    x.mk=n=>{if(n===0)rng=mulberry(s);return spec(n,rng,'daily',0,d)};
    const g=mulberry(s);for(let n=0;n<10;n++)spec(n,g,'daily',0,d);const op=g.pl.find(e=>e[0]==='op')[1],f=g.pl.at(-1)[1];x.sub=OP[op].split(' (')[0]+' mit '+f.map(m=>NM[m]).join(' + ')});
  const st=()=>{try{return JSON.parse(localStorage.getItem('pulse_lab'))||MEM||{}}catch(e){return MEM||{}}},save=v=>{try{localStorage.setItem('pulse_lab',JSON.stringify(v))}catch(e){MEM=v}};let MEM=null;
  const P=document.getElementById('labP'),B=document.getElementById('labB');
  window.LAB={k:null,open(){const D=__D();if(D.G.mode==='play'&&!D.G.paused)pause();LAB.k=null;draw();P.style.display='block'}};
  function draw(){const S=st(),y=L.filter(x=>S[x.id]&&S[x.id].v==='y').length,n=L.filter(x=>S[x.id]&&S[x.id].v==='n').length;let g='',h='<h1>Daily-Lab</h1><p class="i">Jede Kombination, die der Daily ab #8 austeilen kann, als kurze Runde. Spielen, dann 👍 oder 👎 (mit Grund im Feld darunter). Nicht gewertet, nichts wird gesendet.</p>';
    for(const x of L){if(x.g!==g){g=x.g;h+='<h2>'+g+'</h2>'}const s=S[x.id]||{};
      h+='<div class="lr '+(s.v||'')+'" data-id="'+x.id+'"><div class="t"><b>'+x.name+'</b><small>'+x.sub+(typeof x.sub==='string'&&x.note?' · '+x.note:'')+'</small>'+(s.v==='n'?'<input class="rr" placeholder="Was stört? (optional)" value="'+(s.r||'').replace(/"/g,'&quot;')+'">':'')+'</div><button data-a="p">▶</button><button data-a="y" class="'+(s.v==='y'?'on':'')+'">👍</button><button data-a="n" class="'+(s.v==='n'?'on':'')+'">👎</button></div>'}
    h+='<textarea id="labX" readonly></textarea><div class="bar"><span>'+y+' 👍 · '+n+' 👎 · '+(L.length-y-n)+' offen</span><button data-a="c">Ergebnis kopieren</button><button data-a="x">Schließen</button></div>';P.innerHTML=h}
  function res(){const S=st();return'Daily-Lab\n'+L.map(x=>{const s=S[x.id]||{};return(s.v==='y'?'👍':s.v==='n'?'👎':'·')+' '+x.g+' — '+x.name+(s.r?' — '+s.r:'')}).join('\n')}
  P.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a,row=b.closest('.lr'),x=row&&L.find(q=>q.id===row.dataset.id),S=st();
    if(a==='x'){P.style.display='none';return}
    if(a==='c'){const t=res(),X=document.getElementById('labX');X.value=t;X.style.display='block';X.select();navigator.clipboard&&navigator.clipboard.writeText(t).then(()=>{b.textContent='Kopiert ✓'},()=>{});return}
    if(a==='p'){const D=__D();LAB.k=x.id;LAB.name=x.name;LAB.n=x.n;LAB.mk=x.mk;D.G.pt='out';P.style.display='none';if(D.G.mode==='play'||D.G.paused){D.G.paused=false;D.G.mode='menu'}start('prac');return}
    if(a==='y'){S[x.id]={v:S[x.id]&&S[x.id].v==='y'?'':'y'};save(S);draw();return}
    if(a==='n'){if(S[x.id]&&S[x.id].v==='n')delete S[x.id];else S[x.id]={v:'n',r:''};save(S);draw();if(S[x.id]){const q=P.querySelector('[data-id="'+x.id+'"] .rr');q&&q.focus()}return}});
  P.addEventListener('input',e=>{if(!e.target.classList.contains('rr'))return;const id=e.target.closest('.lr').dataset.id,S=st();if(S[id]){S[id].r=e.target.value;save(S)}});
  B.addEventListener('click',()=>LAB.open());
  LAB.open();
})();
</script>
`;
hook('</body>', lab + '</body>');
writeFileSync(join(root, 'lab.html'), html);
console.log('lab.html written');
