// Le jeu doit demarrer ET passer l'intro avec un bloqueur actif.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';
const RACINE='D:/DEV/Void Hauler Game/build-itch/_verif', PORT=5192, CDP=9410;
const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png',
  '.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json','.mp3':'audio/mpeg',
  '.webmanifest':'application/manifest+json'};
const FILTRE=/\bads?\b|admanager|admob|ad-slot|banner|doubleclick|googlesyndication/i;
const bloques=[];
const srv=createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);
  if(FILTRE.test(u)){bloques.push(u);r.writeHead(403);r.end();return;}
  const f=join(RACINE,u==='/'?'index.html':u);
  if(!existsSync(f)||!statSync(f).isFile()){r.writeHead(404);r.end();return;}
  r.writeHead(200,{'Content-Type':T[extname(f)]||'application/octet-stream'});r.end(readFileSync(f));});
await new Promise(r=>srv.listen(PORT,r));
const ch=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader','--window-size=420,900',
   `--remote-debugging-port=${CDP}`,'--user-data-dir=D:/DEV/Void Hauler Game/.chrome-ab2',
   `http://localhost:${PORT}/`],{stdio:'ignore'});
let c=null;
for(let i=0;i<40&&!c;i++){ await new Promise(r=>setTimeout(r,500));
  try{const l=await fetch(`http://127.0.0.1:${CDP}/json/list`).then(r=>r.json());
      c=l.find(x=>x.type==='page'&&x.url.includes('localhost:'+PORT));}catch{} }
const ws=new WebSocket(c.webSocketDebuggerUrl); let id=0; const a=new Map(); const err=[];
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);
  if(m.id&&a.has(m.id)){a.get(m.id)(m);a.delete(m.id);}
  if(m.method==='Runtime.exceptionThrown') err.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);});
const cmd=(me,p)=>new Promise(r=>{const n=++id;a.set(n,r);ws.send(JSON.stringify({id:n,method:me,params:p}));});
const ev=async x=>(await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})).result?.result?.value;
await new Promise(r=>ws.addEventListener('open',r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await new Promise(r=>setTimeout(r,3500));
// 1) L'intro doit s'afficher.
const intro=await ev("(()=>{const s=document.getElementById('screen-intro'); return s&&!s.classList.contains('hidden');})()");
const img=await ev("(()=>{const i=document.querySelector('.intro-frame img'); return i?(i.complete&&i.naturalWidth>0?'chargee':'CASSEE'):'aucune';})()");
console.log(`  intro affichee : ${intro?'oui':'NON'} · illustration ${img}`);
// 2) Parcourir les 8 cases.
for(let i=0;i<8;i++){ await ev("document.querySelector('.intro-frame')?.click()"); await new Promise(r=>setTimeout(r,300)); }
await new Promise(r=>setTimeout(r,1200));
const menu=await ev("!document.getElementById('screen-menu').classList.contains('hidden')");
console.log(`  menu apres intro : ${menu?'oui':'NON'}`);
// 3) Une vraie partie.
await ev("document.getElementById('btn-play')?.click()");
await new Promise(r=>setTimeout(r,3500));
const sig=async()=>await ev(`(()=>{const c=document.getElementById('game'); if(!c)return 0;
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let s=0; for(let i=0;i<d.length;i+=4*397) s+=d[i]+d[i+1]*2+d[i+2]*3; return s;})()`);
const s1=await sig(); await new Promise(r=>setTimeout(r,900)); const s2=await sig();
console.log(`  partie animee    : ${s1!==s2?'oui':'NON'}`);
console.log(`  requetes bloquees: ${bloques.length}${bloques.length?' — '+[...new Set(bloques)].slice(0,4).join(', '):''}`);
err.slice(0,4).forEach(e=>console.log('  ERREUR', String(e).slice(0,120)));
await cmd('Page.captureScreenshot',{format:'png'});
await new Promise(r=>setTimeout(r,250));
const sh=await cmd('Page.captureScreenshot',{format:'png'});
writeFileSync('tools/_ab2.png',Buffer.from(sh.result.data,'base64'));
ws.close(); ch.kill(); srv.close();
if(!intro||img==='CASSEE'||!menu||s1===s2||err.length){ console.error('\nEchec sous bloqueur.'); process.exit(1); }
console.log('\nOK — intro, menu et partie fonctionnent sous bloqueur.');
