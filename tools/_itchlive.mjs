// Teste le jeu directement depuis itch.io, avec un bloqueur simule.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const URL_PAGE = process.argv[2];
const CDP = 9411;
const ch = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader','--window-size=1280,900',
   `--remote-debugging-port=${CDP}`,'--user-data-dir=D:/DEV/Void Hauler Game/.chrome-live',
   URL_PAGE], {stdio:'ignore'});
let c=null;
for(let i=0;i<50&&!c;i++){ await new Promise(r=>setTimeout(r,500));
  try{const l=await fetch(`http://127.0.0.1:${CDP}/json/list`).then(r=>r.json());
      c=l.find(x=>x.type==='page'&&x.url.includes('itch.io'));}catch{} }
if(!c){console.error('Chrome ne repond pas');process.exit(1);}
const ws=new WebSocket(c.webSocketDebuggerUrl); let id=0; const a=new Map();
const bloques=[], ko=[];
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);
  if(m.id&&a.has(m.id)){a.get(m.id)(m);a.delete(m.id);}
  if(m.method==='Network.requestWillBeSent'){
    const u=m.params.request.url;
    if(/\/(ads|AdManager|AdMobProvider)\.js/i.test(u)) bloques.push(u);}
  if(m.method==='Network.responseReceived'&&m.params.response.status>=400
     && !/itch\.io|google|gstatic/.test(m.params.response.url))
    ko.push(m.params.response.status+' '+m.params.response.url.slice(0,90));});
const cmd=(me,p)=>new Promise(r=>{const n=++id;a.set(n,r);ws.send(JSON.stringify({id:n,method:me,params:p}));});
const ev=async x=>(await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})).result?.result?.value;
await new Promise(r=>ws.addEventListener('open',r));
await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Network.enable');
// Bloquer les noms filtres, comme le ferait uBlock Origin.
await cmd('Network.setBlockedURLs',{urls:['*ads.js','*AdManager.js','*AdMobProvider.js',
  '*/ads/*','*doubleclick*','*googlesyndication*']});
await new Promise(r=>setTimeout(r,6000));
console.log('  titre page :', await ev('document.title'));
// Lancer le jeu : le bouton « Run game » d'itch.
const lance = await ev(`(()=>{const b=document.querySelector('.load_iframe_btn, .button.load_iframe_btn');
  if(b){b.click();return 'clique';} return 'bouton introuvable';})()`);
console.log('  Run game   :', lance);
await new Promise(r=>setTimeout(r,9000));
// Le jeu vit dans une iframe : on la trouve et on l'interroge.
const cible = await (async()=>{
  for(let i=0;i<12;i++){
    const l=await fetch(`http://127.0.0.1:${CDP}/json/list`).then(r=>r.json());
    const f=l.find(x=>x.type==='iframe'||/html-classic|hwcdn/.test(x.url));
    if(f) return f;
    await new Promise(r=>setTimeout(r,1500));
  }
  return null;
})();
if(!cible){ console.log('  iframe     : introuvable'); }
else {
  const w2=new WebSocket(cible.webSocketDebuggerUrl); let i2=0; const a2=new Map();
  w2.addEventListener('message',e=>{const m=JSON.parse(e.data); if(m.id&&a2.has(m.id)){a2.get(m.id)(m);a2.delete(m.id);}});
  const c2=(me,p)=>new Promise(r=>{const n=++i2;a2.set(n,r);w2.send(JSON.stringify({id:n,method:me,params:p}));});
  const e2=async x=>(await c2('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})).result?.result?.value;
  await new Promise(r=>w2.addEventListener('open',r));
  await c2('Runtime.enable');
  await new Promise(r=>setTimeout(r,4000));
  console.log('  jeu titre  :', await e2('document.title'));
  console.log('  ecran      :', await e2("[...document.querySelectorAll('.screen')].filter(s=>!s.classList.contains('hidden')).map(s=>s.id).join(',')||'aucun'"));
  console.log('  canvas     :', await e2("(()=>{const c=document.getElementById('game');return c?c.width+'x'+c.height:'absent';})()"));
  // Passer l'intro (image fixe) puis lancer une partie.
  for(let k=0;k<9;k++){ await e2("document.querySelector('.intro-frame')?.click()");
                        await new Promise(r=>setTimeout(r,320)); }
  await new Promise(r=>setTimeout(r,1200));
  console.log('  apres intro:', await e2("[...document.querySelectorAll('.screen')].filter(s=>!s.classList.contains('hidden')).map(s=>s.id).join(',')||'aucun'"));
  await e2("document.getElementById('btn-play')?.click()");
  await new Promise(r=>setTimeout(r,4000));
  const s1=await e2(`(()=>{const c=document.getElementById('game'); if(!c)return 0;
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let s=0; for(let i=0;i<d.length;i+=4*397) s+=d[i]+d[i+1]*2+d[i+2]*3; return s;})()`);
  await new Promise(r=>setTimeout(r,900));
  const s2=await e2(`(()=>{const c=document.getElementById('game'); if(!c)return 0;
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let s=0; for(let i=0;i<d.length;i+=4*397) s+=d[i]+d[i+1]*2+d[i+2]*3; return s;})()`);
  console.log('  anime      :', s1!==s2 ? 'oui' : 'NON');
  w2.close();
}
console.log('  noms filtres demandes :', bloques.length ? bloques.slice(0,3).join(', ') : 'aucun');
ko.slice(0,5).forEach(x=>console.log('  ECHEC', x));
await cmd('Page.captureScreenshot',{format:'png'});
await new Promise(r=>setTimeout(r,300));
const sh=await cmd('Page.captureScreenshot',{format:'png'});
writeFileSync('tools/_itchlive.png',Buffer.from(sh.result.data,'base64'));
ws.close(); ch.kill();
