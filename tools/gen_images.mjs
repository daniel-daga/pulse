// Writes og.png (1200x630 link preview), apple-touch-icon.png (180) and icon-512.png from the
// drawings below, with the game's own fonts and colors. Run: node tools/gen_images.mjs
// (needs Playwright + Chromium). icon.svg is hand-written and not generated.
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
const BG='#ff5b35',DEEP='#5e1606',INK='#fff8ee';
function poly(x,X,Y,r,n,rot){x.beginPath();if(!n){x.arc(X,Y,r,0,7);return}
  for(let i=0;i<n;i++){const a=rot+i*2*Math.PI/n;x[i?'lineTo':'moveTo'](X+r*Math.cos(a),Y+r*Math.sin(a))}x.closePath()}
function target(x,X,Y,r,n,rot){x.save();x.lineJoin='round';x.globalAlpha=.1;x.fillStyle=DEEP;poly(x,X,Y,r,n,rot);x.fill();
  x.globalAlpha=1;x.lineWidth=Math.max(2.5,r*.06);x.strokeStyle=DEEP;x.stroke();x.restore()}
function ring(x,X,Y,r,col,lw,n,rot,a){x.save();x.globalAlpha=a??1;x.strokeStyle=col;x.lineWidth=lw;x.lineJoin='round';
  x.shadowColor=col;x.shadowBlur=lw*2;poly(x,X,Y,r,n,rot);x.stroke();x.restore()}
function bg(x,w,h){const g=x.createRadialGradient(w*.7,h*.5,0,w*.7,h*.5,w*.8);g.addColorStop(0,'#ff7350');g.addColorStop(1,BG);
  x.fillStyle=g;x.fillRect(0,0,w,h)}
window.draw=async(kind)=>{
  await Promise.all([document.fonts.load('800 100px Unbounded'),document.fonts.load('600 40px "DM Sans"')]);
  const c=document.getElementById('c'),x=c.getContext('2d');
  if(kind==='og'){
    c.width=1200;c.height=630;bg(x,1200,630);
    const X=880,Y=315;
    for(const [r,a] of [[300,.10],[230,.16]]) ring(x,X,Y,r,INK,3,0,0,a);
    target(x,X,Y,120,0,0);
    ring(x,X,Y,138,INK,10,0,0,1);
    x.textBaseline='alphabetic';x.textAlign='left';
    x.font='800 132px Unbounded';x.fillStyle='rgba(0,0,0,.22)';x.fillText('Pulse',80,262);x.fillStyle=INK;x.fillText('Pulse',80,254);
    x.font='600 44px "DM Sans"';x.fillStyle=INK;x.fillText('Tap when the shapes line up.',84,334);
    x.globalAlpha=.85;x.font='400 30px "DM Sans"';x.fillText('Daily Challenge: same 10 shapes for everyone.',84,392);x.globalAlpha=1;
    const sq=['#8af5a8','#8af5a8','#ffe066','#8af5a8','#ffa94d'];
    sq.forEach((col,i)=>{x.fillStyle=col;x.beginPath();x.roundRect(84+i*62,452,50,50,10);x.fill()});
  } else {
    const s=kind==='touch'?180:512;c.width=s;c.height=s;x.fillStyle=BG;x.fillRect(0,0,s,s);
    target(x,s/2,s/2,s*.25,0,0);ring(x,s/2,s/2,s*.34,INK,s*.055,0,0,1);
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
  for (const [kind, file] of [['og', 'og.png'], ['touch', 'apple-touch-icon.png'], ['512', 'icon-512.png']]) {
    const url = await p.evaluate(k => window.draw(k), kind);
    fs.writeFileSync(path.join(root, file), Buffer.from(url.split(',')[1], 'base64'));
    console.log('wrote', file);
  }
} finally { await b.close(); fs.unlinkSync(tmp) }
