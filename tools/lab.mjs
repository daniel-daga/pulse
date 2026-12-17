// Lab: node tools/lab.mjs writes lab.html (not committed, see .gitignore), a copy of index.html with a
// panel that plays, one at a time through Practice, every combination the Daily can deal (plan()/pas()
// in index.html) and every Endless contract of the draft catalog (docs/ideas.md), so the owner can
// approve or reject each. A contract round deals Endless shapes of its level (the kind it asks for
// every other shape) and counts toward it live in the HUD. Nothing in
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
hook('function pspec(k,n,d){', 'function pspec(k,n,d){if(window.LAB&&LAB.k&&!LAB.raw)return LAB.mk(n);');
hook('const ptName=k=>(', 'const ptName=k=>window.LAB&&LAB.k?LAB.name:(');
hook("ptName(G.pt)+': '+PT.find(q=>q[0]===G.pt)[2].toLowerCase()", "ptName(G.pt)+(window.LAB&&LAB.k?'':': '+PT.find(q=>q[0]===G.pt)[2].toLowerCase())");
hook('G.pend={at:v+(G.res.length>=10?950:g===3?800:560),fn:G.res.length>=10?finish:next}', 'G.pend={at:v+(G.res.length>=LN()?950:g===3?800:560),fn:G.res.length>=LN()?finish:next}');
hook("k==='prac'?'Practice · '+prT()+' · '+Math.min(G.res.length+1,10)+' / 10'", "k==='prac'?'Practice · '+prT()+' · '+Math.min(G.res.length+1,LN())+' / '+LN()");
// the lab names its rounds itself (no difficulty suffix), may hide labels and icons (level 5 on), lets
// Shapeshift happen outside Endless, and hears every finished shape (contracts)
hook('prT=()=>ptName(G.pt)+(pdOf()!==1', 'prT=()=>ptName(G.pt)+(!(window.LAB&&LAB.k)&&pdOf()!==1');
hook('  G.icon=G.label&&!R.f1', '  if(window.LAB&&LAB.k&&LAB.dark)G.label=\'\';G.icon=G.label&&!R.f1');
hook("if(G.kind==='endless'&&R.type==='in'&&G.res.length>=10&&R.sh&&!R.sh.spin&&Math.random()<.25)", "if((window.LAB&&LAB.k&&LAB.mu?Math.random()<.85:G.kind==='endless'&&G.res.length>=10&&Math.random()<.25)&&R.type==='in'&&R.sh&&!R.sh.spin)");
hook("G.phase='hit';G.res.push(g);", "G.phase='hit';G.res.push(g);if(window.LAB&&LAB.k&&LAB.on)LAB.on(R,g,tt);");
hook('function pspec(k,n,d){', 'const LN=()=>window.LAB&&LAB.k?LAB.n:10;\nfunction pspec(k,n,d){');
hook("innerHTML='of 10 hit'", "innerHTML='of '+LN()+' hit'");
hook("act('bPrO',prScreen);", "act('bPrO',()=>window.LAB&&LAB.k?LAB.open():prScreen());");
// the game's state for the panel
html = html.replace(/\nconst SEED=(.*);\n/, (m, a) => `\nconst SEED=${a};window.__D=()=>({G,DAY,SEED,M:RV|RTK|RSR|RBL});\n`);
if (!html.includes('window.__D=')) throw new Error('SEED hook');
html = html.replace(/<title>[^<]*<\/title>/, '<title>Pulse Daily-Lab</title>\n<meta name="claude:search" content="A playable lab for the one-tap timing game Pulse: every combination of shape movement and passage type its Daily can deal, and every daily Endless contract of the draft catalog, as a short round to play and rate with thumbs up or down. Neon shapes on a dark field; the ratings can be copied as text.">');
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
  const L=[],add=(g,id,name,sub,n,mk,note,v)=>L.push({g,id,name,sub,n,mk,note,v});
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
  const days=[];for(let d=8;d<=__D().DAY+14;d++)days.push(d);
  for(const d of days){const t=new Date(2026,11,8+d),s=t.getFullYear()*1e4+(t.getMonth()+1)*100+t.getDate();
    add('Ganze Dailies','d:'+d,'Daily #'+d+' · '+t.getDate()+'.'+(t.getMonth()+1)+'.',()=>'',10,null)}
  L.forEach(x=>{if(x.g!=='Ganze Dailies')return;const d=+x.id.slice(2),t=new Date(2026,11,8+d),s=t.getFullYear()*1e4+(t.getMonth()+1)*100+t.getDate();let rng=null;
    x.mk=n=>{if(n===0)rng=mulberry(s);return spec(n,rng,'daily',0,d)};
    const g=mulberry(s);for(let n=0;n<10;n++)spec(n,g,'daily',0,d);const op=g.pl.find(e=>e[0]==='op')[1],f=g.pl.at(-1)[1];x.sub=OP[op].split(' (')[0]+' mit '+f.map(m=>NM[m]).join(' + ')});
  // 7. Endless contracts (draft catalog in docs/ideas.md): each a round of Endless shapes from its level
  // (end(): the run's RNG as deep in a run, so the first Decoy, Salvo, Bounce and Ticks are past), the
  // kind it asks for every other shape (pspec(), a d that fits the level); on() counts as in the catalog.
  const end=(L,from)=>{const r=mulberry(Math.floor(Math.random()*2**31)+1);Object.assign(r,{dc:1,sl:3,bc:1,tc:6});const b=from==null?10*(L-1):from;return i=>spec(b+(from==null?i%10:i),r,'endless',__D().M,0)};
  const ps=(k,n,d)=>{LAB.raw=1;try{return pspec(k,n,d)}finally{LAB.raw=0}};   // Practice's own shapes, past the lab's hook
  const want=(f,t)=>{for(let j=0;j<40;j++){const R=f();if(t(R))return R}return f()};
  const mix=(L,d,f,t)=>{let e;return i=>{if(i===0)e=end(L);return i%2?e(i):want(()=>f(i),t||(()=>1))}};
  const pk=(k,d)=>i=>ps(k,i+1,d+i*.3);   // i+1: never the explained first Decoy or Bounce
  const isS=R=>R.type==='salvo'&&!R.fe&&!R.cv&&!R.sp;
  // [tier, id, text, catalog condition, length, mk(), counter, goal, mode]: counter(R,g,tt,c) -> 1 counts;
  // mode 'row' = in a row (a shape that doesn't count starts over), 'all' = every shape of the round
  const C=[
    ['leicht','rev3','↗ 3 Reverses Perfect','3 Perfects auf Reverse',8,()=>mix(1,1,pk('out',1)),(R,g)=>R.type==='out'&&g===0,3],
    ['leicht','tick3','♩ 3 Ticks Perfect','3 Perfects auf Tick',8,()=>mix(1,1,pk('tick',1)),(R,g)=>R.type==='tick'&&g===0,3],
    ['leicht','blind2','◌ 2 Blind shapes Perfect','2 Perfects auf Blind',6,()=>mix(1,1,pk('ghost',1)),(R,g)=>R.type==='ghost'&&g===0,2],
    ['leicht','row8','8 Perfects in a row','8 Perfect-Formen hintereinander',12,()=>end(1),(R,g)=>g===0,8,'row'],
    ['leicht','outl','○△□⬠⬡ Perfect on every outline','ein Perfect auf Kreis, 3, 4, 5 und 6 Seiten',15,()=>end(1),(R,g,t,c)=>g===0&&R.sh&&!(c.o=c.o||new Set()).has(R.sh.n)&&!!c.o.add(R.sh.n),5],
    ['leicht','snipe','🎯 10 taps within 10 ms','10 Taps höchstens 10 ms neben der Idealzeit (Einzelformen)',20,()=>end(1),(R,g,t)=>R.type!=='salvo'&&R.type!=='no'&&typeof t==='number'&&Math.abs(t-idealT(u=>rad(R,u),R.rt))<=.01,10],
    ['mittel','lock3','↻ 3 Locks Perfect','3 Perfects auf Lock',8,()=>mix(2,4,pk('lock',4)),(R,g)=>R.type==='lock'&&g===0,3],
    ['mittel','feint3','✕ 3 Feints clean','3 Finten: Decoy durchgelassen, echte Form Great oder besser',8,()=>mix(2,4,pk('no',4),R=>R.fe),(R,g)=>R.fe&&g<=1,3],
    ['mittel','bnc3','↩ 3 Bounces Great+','3 Bounces Great oder besser',8,()=>mix(2,4,pk('bnc',4)),(R,g)=>R.type==='bnc'&&g<=1,3],
    ['mittel','br3','◎ 3 Breaths Perfect','3 Perfects auf Breath',8,()=>mix(2,4,pk('br',4)),(R,g)=>R.type==='br'&&g===0,3],
    ['mittel','cv2','⇄ 2 Converges Perfect','2 Perfects auf Converge',6,()=>mix(2,4,pk('cv',4)),(R,g)=>(R.type==='cv'||R.cv)&&g===0,2],
    ['mittel','salvo4','⋯ A Salvo of 4, no Miss','eine Salve mit 4+ Formen ohne Miss',4,()=>mix(2,4,i=>ps('salvo',i,4),R=>R.n>=4),(R,g)=>isS(R)&&R.n>=4&&!R.sub.includes(3),1],
    ['mittel','shift3','3 Shapeshifts Perfect','3 Perfects auf mutierende Formen',8,()=>{LAB.mu=1;return mix(2,4,()=>ps('in',0,4))},(R,g)=>!!R.mu&&g===0,3],
    ['mittel','x4l2','×4 in level 2','15 Formen in Folge Great oder besser, in Level 2',20,()=>end(2),(R,g)=>g<=1,15,'row'],
    ['mittel','shield','🛡 Fill a shield','10 Perfect-Formen in einem Lauf',20,()=>end(2),(R,g)=>g===0,10],
    ['schwer','scat','∴ A Scatter, no Miss','einen Scatter ohne Miss',4,()=>mix(3,6,i=>ps('sp',i,6)),(R,g)=>!!R.sp&&!R.sub.includes(3),1],
    ['schwer','strobe2','◌ 2 Strobes Perfect','2 Perfects auf Strobe',6,()=>mix(3,6,()=>Object.assign(ps('ghost',0,6),{st:1})),(R,g)=>!!R.st&&g===0,2],
    ['schwer','salvoP','⋯ A Salvo of 4, all Perfect','eine Salve mit 4+ Formen nur Perfect',6,()=>mix(3,6,i=>ps('salvo',i,6),R=>R.n>=4),(R,g)=>isS(R)&&R.n>=4&&R.sub.every(q=>q===0),1],
    ['schwer','clean3','Level 3 without a Miss','Level 1–3 (30 Formen) ohne Miss',30,()=>end(1,0),(R,g)=>g<3,30,'all'],
    ['schwer','lv4x','Enter level 4 at ×3+','Level 3 mit 10 Formen in Folge Great oder besser beenden',10,()=>end(3),(R,g)=>g<=1,10,'all'],
    ['schwer','dark5','5 Perfects in level 5','5 Perfects ab Level 5, ohne Icons',10,()=>{LAB.dark=1;return end(5)},(R,g)=>g===0,5]];
  for(const [t,id,tx,cond,n,mk,cnt,goal,mode] of C)add('Verträge: '+t+' ('+(t==='leicht'?'Level 1':t==='mittel'?'Level 2':'Level 3+')+')','v:'+id,tx,cond,n,null,'',{mk,cnt,goal,mode});
  const st=()=>{try{return JSON.parse(localStorage.getItem('pulse_lab'))||MEM||{}}catch(e){return MEM||{}}},save=v=>{try{localStorage.setItem('pulse_lab',JSON.stringify(v))}catch(e){MEM=v}};let MEM=null;
  const P=document.getElementById('labP'),B=document.getElementById('labB');
  window.LAB={k:null,open(){const D=__D();if(D.G.mode==='play'&&!D.G.paused)pause();LAB.k=null;draw();P.style.display='block'}};
  function draw(){const S=st(),y=L.filter(x=>S[x.id]&&S[x.id].v==='y').length,n=L.filter(x=>S[x.id]&&S[x.id].v==='n').length;let g='',h='<h1>Daily-Lab</h1><p class="i">Jede Kombination, die der Daily ab #8 austeilen kann, und jeder Endless-Vertrag aus dem Katalog-Entwurf, als kurze Runde. Spielen, dann 👍 oder 👎 (mit Grund im Feld darunter). Bei Verträgen zeigt die Zeile oben den Stand (✓ geschafft, ✗ verfehlt); passt die Zahl, ist er zu leicht oder zu schwer? Nicht gewertet, nichts wird gesendet.</p>';
    for(const x of L){if(x.g!==g){g=x.g;h+='<h2>'+g+'</h2>'}const s=S[x.id]||{};
      h+='<div class="lr '+(s.v||'')+'" data-id="'+x.id+'"><div class="t"><b>'+x.name+'</b><small>'+x.sub+(typeof x.sub==='string'&&x.note?' · '+x.note:'')+(s.ok?' · geschafft ✓':'')+'</small>'+(s.v==='n'?'<input class="rr" placeholder="Was stört? (optional)" value="'+(s.r||'').replace(/"/g,'&quot;')+'">':'')+'</div><button data-a="p">▶</button><button data-a="y" class="'+(s.v==='y'?'on':'')+'">👍</button><button data-a="n" class="'+(s.v==='n'?'on':'')+'">👎</button></div>'}
    h+='<textarea id="labX" readonly></textarea><div class="bar"><span>'+y+' 👍 · '+n+' 👎 · '+(L.length-y-n)+' offen</span><button data-a="c">Ergebnis kopieren</button><button data-a="x">Schließen</button></div>';P.innerHTML=h}
  function res(){const S=st();return'Daily-Lab\n'+L.map(x=>{const s=S[x.id]||{};return(s.v==='y'?'👍':s.v==='n'?'👎':'·')+' '+x.g+' — '+x.name+(s.ok?' (geschafft)':'')+(s.r?' — '+s.r:'')}).join('\n')}
  P.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const a=b.dataset.a,row=b.closest('.lr'),x=row&&L.find(q=>q.id===row.dataset.id),S=st();
    if(a==='x'){P.style.display='none';return}
    if(a==='c'){const t=res(),X=document.getElementById('labX');X.value=t;X.style.display='block';X.select();navigator.clipboard&&navigator.clipboard.writeText(t).then(()=>{b.textContent='Kopiert ✓'},()=>{});return}
    if(a==='p'){const D=__D();LAB.k=x.id;LAB.name=x.name;LAB.n=x.n;LAB.mk=x.mk;LAB.on=null;LAB.dark=0;LAB.mu=0;
      if(x.v){const V=x.v,c={n:0,f:0};LAB.mk=V.mk();LAB.name=x.name+' · 0/'+V.goal;
        LAB.on=(R,g,t)=>{if(c.n>=V.goal)return;const k=V.cnt(R,g,t,c);if(k)c.n++;else if(V.mode==='row')c.n=0;else if(V.mode==='all')c.f=1;
          const ok=c.n>=V.goal&&!c.f;LAB.name=x.name+' · '+(c.f?'✗':ok?'✓':c.n+'/'+V.goal);
          if(ok){const S=st();S[x.id]=Object.assign(S[x.id]||{},{ok:1});save(S)}}}D.G.pt='out';P.style.display='none';if(D.G.mode==='play'||D.G.paused){D.G.paused=false;D.G.mode='menu'}start('prac');return}
    const ok=S[x.id]&&S[x.id].ok?{ok:1}:{};
    if(a==='y'){S[x.id]={...ok,v:S[x.id]&&S[x.id].v==='y'?'':'y'};save(S);draw();return}
    if(a==='n'){if(S[x.id]&&S[x.id].v==='n')S[x.id]={...ok};else S[x.id]={...ok,v:'n',r:''};save(S);draw();if(S[x.id]){const q=P.querySelector('[data-id="'+x.id+'"] .rr');q&&q.focus()}return}});
  P.addEventListener('input',e=>{if(!e.target.classList.contains('rr'))return;const id=e.target.closest('.lr').dataset.id,S=st();if(S[id]){S[id].r=e.target.value;save(S)}});
  B.addEventListener('click',()=>LAB.open());
  LAB.open();
})();
</script>
`;
hook('</body>', lab + '</body>');
writeFileSync(join(root, 'lab.html'), html);
console.log('lab.html written');
