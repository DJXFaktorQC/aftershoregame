import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe', CDP=9403;
const ch=spawn(CHROME,['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader',
  '--window-size=420,900',`--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-diag',
  'https://aftershoregame.com/play/'],{stdio:'ignore'});
let c=null;
for(let i=0;i<50&&!c;i++){ await new Promise(r=>setTimeout(r,500));
  try{const l=await fetch(`http://127.0.0.1:${CDP}/json/list`).then(r=>r.json());
      c=l.find(x=>x.type==='page'&&x.url.includes('aftershoregame'));}catch{} }
if(!c){console.error('Chrome ne repond pas');process.exit(1);}
const ws=new WebSocket(c.webSocketDebuggerUrl); let id=0; const a=new Map();
const err=[], ko=[], console_=[];
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);
  if(m.id&&a.has(m.id)){a.get(m.id)(m);a.delete(m.id);}
  if(m.method==='Runtime.exceptionThrown'){const d=m.params.exceptionDetails;
    err.push((d.exception?.description||d.text||'')+' @ '+(d.url||'')+':'+(d.lineNumber||''));}
  if(m.method==='Log.entryAdded'&&['error','warning'].includes(m.params.entry.level))
    console_.push(m.params.entry.level+': '+m.params.entry.text+' '+(m.params.entry.url||''));
  if(m.method==='Network.responseReceived'&&m.params.response.status>=400)
    ko.push(m.params.response.status+' '+m.params.response.url);
  if(m.method==='Network.loadingFailed') ko.push('ECHEC '+m.params.errorText);});
const cmd=(me,p)=>new Promise(r=>{const n=++id;a.set(n,r);ws.send(JSON.stringify({id:n,method:me,params:p}));});
const ev=async x=>{const r=await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true});
  if(r.result?.exceptionDetails) return 'EXCEPTION: '+(r.result.exceptionDetails.exception?.description||'').slice(0,150);
  return r.result?.result?.value;};
await new Promise(r=>ws.addEventListener('open',r));
await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Network.enable'); await cmd('Log.enable');
await new Promise(r=>setTimeout(r,9000));
// Aller jusqu'a une VRAIE partie : c'est la que se joue « ca ne fonctionne pas ».
console.log('--- parcours ---');
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await new Promise(r=>setTimeout(r,1800));
console.log('  apres intro :', await ev("[...document.querySelectorAll('.screen')].filter(s=>!s.classList.contains('hidden')).map(s=>s.id).join(',')||'AUCUN'"));
await ev(`(()=>{const b=document.getElementById('btn-play'); if(b)b.click();})()`);
await new Promise(r=>setTimeout(r,4000));
console.log('  apres JOUER :', await ev("[...document.querySelectorAll('.screen')].filter(s=>!s.classList.contains('hidden')).map(s=>s.id).join(',')||'aucun (en jeu)'"));
console.log('  canvas peint:', await ev(`(()=>{const c=document.getElementById('game');
  const x=c.getContext('2d'); const d=x.getImageData(0,0,c.width,c.height).data;
  let clairs=0; for(let i=0;i<d.length;i+=4*101){ if(d[i]+d[i+1]+d[i+2]>70) clairs++; }
  return clairs+' points clairs';})()`));
// Le jeu doit ANIMER : deux mesures espacees doivent differer.
const sig=async()=>await ev(`(()=>{const c=document.getElementById('game');
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let s=0; for(let i=0;i<d.length;i+=4*397) s+=d[i]+d[i+1]*2+d[i+2]*3; return s;})()`);
const s1=await sig(); await new Promise(r=>setTimeout(r,900)); const s2=await sig();
console.log('  anime       :', s1!==s2 ? 'oui' : 'NON — image figee');

console.log('--- etat de la page ---');console.log('--- etat de la page ---');
console.log('  titre   :', await ev("document.title"));
console.log('  modules :', await ev("[...document.querySelectorAll('script')].map(s=>s.type+' '+s.src.split('/').pop()).join(' | ')"));
console.log('  ecrans  :', await ev("[...document.querySelectorAll('.screen')].map(s=>s.id+(s.classList.contains('hidden')?'(cache)':'(VISIBLE)')).join(' ')"));
console.log('  canvas  :', await ev("(()=>{const c=document.getElementById('game');return c?c.width+'x'+c.height:'absent';})()"));
console.log('  corps   :', await ev("document.body.innerHTML.length+' caracteres'"));
if(ko.length){console.log('--- requetes en echec ---'); [...new Set(ko)].slice(0,10).forEach(x=>console.log('  ',x));}
if(err.length){console.log('--- exceptions ---'); err.slice(0,6).forEach(x=>console.log('  ',x.slice(0,200)));}
if(console_.length){console.log('--- console ---'); [...new Set(console_)].slice(0,8).forEach(x=>console.log('  ',x.slice(0,190)));}
await cmd('Page.captureScreenshot',{format:'png'});
await new Promise(r=>setTimeout(r,400));
const s=await cmd('Page.captureScreenshot',{format:'png'});
writeFileSync('tools/_diag.png',Buffer.from(s.result.data,'base64'));
ws.close(); ch.kill();
