// Writes og.png (1200x630 link preview), apple-touch-icon.png (180), icon-192.png, icon-512.png and
// icon-mask.png (512, maskable: motif inside the central 80 % safe zone, field to the edges) from the
// drawings below, with the game's own fonts and colors. Run: node tools/gen_images.mjs
// (needs Playwright + Chromium; playwright-core with chromium.launch({channel:'msedge'}) works too). icon.svg is hand-written and not generated.
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import path from 'path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const page = `<!DOCTYPE html><html><head><style>
@font-face{font-family:Unbounded;font-weight:200 900;src:url(fonts/unbounded.woff2)}
@font-face{font-family:"DM Sans";font-weight:100 1000;src:url(fonts/dmsans.woff2)}
body{margin:0}</style></head><body><canvas id="c"></canvas><script>
// Neon look of the game (Classic palette): dark field, centre glow, vignette, neon tubes (see
// field(), tube() and fieldOf() in index.html; these colours are fieldOf('#ff5b35')).
const BG='#180804',GLOW='163,31,0',NEON='255,89,51',INK='#fff8ee';
function poly(x,X,Y,r,n,rot){x.beginPath();if(!n){x.arc(X,Y,r,0,7);return}
  for(let i=0;i<n;i++){const a=rot+i*2*Math.PI/n;x[i?'lineTo':'moveTo'](X+r*Math.cos(a),Y+r*Math.sin(a))}x.closePath()}
// halo passes in the neon colour, then a light core on the outline (as tube() in the game)
function tube(x,X,Y,r,w,a,core){x.save();x.globalCompositeOperation='lighter';x.lineJoin='round';poly(x,X,Y,r,0,0);
  for(const [k,o] of [[6,.05],[3.4,.1],[1.9,.22],[1.15,.55]]){x.strokeStyle='rgba('+NEON+','+o*a+')';x.lineWidth=w*k;x.stroke()}
  x.globalAlpha=Math.min(1,a);x.strokeStyle=core||INK;x.lineWidth=w*.55;x.stroke();x.restore()}
function echo(x,X,Y,r,w,a){x.save();x.globalCompositeOperation='lighter';poly(x,X,Y,r,0,0);
  x.strokeStyle='rgba('+NEON+','+a*.3+')';x.lineWidth=w*4;x.stroke();x.strokeStyle='rgba('+NEON+','+a+')';x.lineWidth=w;x.stroke();x.restore()}
function field(x,w,h,X,Y,R){x.fillStyle=BG;x.fillRect(0,0,w,h);
  let g=x.createRadialGradient(X,Y,0,X,Y,R);g.addColorStop(0,'rgba('+GLOW+',.65)');g.addColorStop(1,'rgba('+GLOW+',0)');x.fillStyle=g;x.fillRect(0,0,w,h);
  g=x.createRadialGradient(w/2,h/2,Math.min(w,h)*.3,w/2,h/2,Math.max(w,h)*.75);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.55)');x.fillStyle=g;x.fillRect(0,0,w,h)}
function neonText(x,t,X,Y){x.save();x.fillStyle=INK;x.shadowColor='rgb('+NEON+')';x.shadowBlur=40;x.fillText(t,X,Y);x.shadowBlur=12;x.fillText(t,X,Y);x.restore()}
window.draw=async(kind)=>{
  await Promise.all([document.fonts.load('800 100px Unbounded'),document.fonts.load('600 40px "DM Sans"')]);
  const c=document.getElementById('c'),x=c.getContext('2d');
  if(kind==='og'){
    c.width=1200;c.height=630;const X=880,Y=315;field(x,1200,630,X,Y,520);
    for(const [r,a] of [[470,.08],[370,.14],[290,.22],[225,.3],[175,.34]]) echo(x,X,Y,r,2.5,a);   // the tunnel
    tube(x,X,Y,120,6,.5);   // target, dim
    tube(x,X,Y,150,11,1);   // the shape closing in
    x.textBaseline='alphabetic';x.textAlign='left';
    x.font='800 132px Unbounded';neonText(x,'Pulse',80,254);
    x.font='600 44px "DM Sans"';x.fillStyle=INK;x.fillText('Tap when the shapes line up.',84,334);
    x.globalAlpha=.85;x.font='400 30px "DM Sans"';x.fillText('Daily Challenge: same 10 shapes for everyone.',84,392);x.globalAlpha=1;
    const sq=['#8af5a8','#8af5a8','#ffe066','#8af5a8','#ffa94d'];
    sq.forEach((col,i)=>{x.save();x.beginPath();x.roundRect(84+i*62,452,50,50,10);x.fillStyle=x.shadowColor=col;x.shadowBlur=22;x.fill();x.shadowBlur=0;
      x.strokeStyle='rgba(255,255,255,.45)';x.lineWidth=2;x.stroke();x.restore()});
  } else {
    const s={touch:180,'192':192}[kind]||512,k=kind==='mask'?.78:1;c.width=s;c.height=s;field(x,s,s,s/2,s/2,s*.6);
    echo(x,s/2,s/2,s*.44*k,s*.008,.25);
    tube(x,s/2,s/2,s*.22*k,s*.03*k,.55);tube(x,s/2,s/2,s*.32*k,s*.05*k,1);
  }
  return c.toDataURL('image/png');
};
</script></body></html>`;

import fs from 'fs';
const tmp = path.join(root, '.gen_images.html');
fs.writeFileSync(tmp, page);
const b = await chromium.launch();
try {
  const p = await b.newPage();
  await p.goto('file://' + tmp);
  for (const [kind, file] of [['og', 'og.png'], ['touch', 'apple-touch-icon.png'], ['192', 'icon-192.png'], ['512', 'icon-512.png'], ['mask', 'icon-mask.png']]) {
    const url = await p.evaluate(k => window.draw(k), kind);
    fs.writeFileSync(path.join(root, file), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', file);
  }
} finally { await b.close(); fs.unlinkSync(tmp) }
