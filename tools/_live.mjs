import { spawn } from 'node:child_process';
const CDP=9432;
const ch=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',
  ['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader','--window-size=420,900',
   `--remote-debugging-port=${CDP}`,'--user-data-dir=D:/DEV/Void Hauler Game/.chrome-live2',
   'https://aftershoregame.com/play/'],{stdio:'ignore'});
let c=null;
for(let i=0;i<50&&!c;i++){ await new Promise(r=>setTimeout(r,500));
  try{const l=await fetch(`http://127.0.0.1:${CDP}/json/list`).then(r=>r.json());
      c=l.find(x=>x.type==='page'&&x.url.includes('aftershoregame'));}catch{} }
if(!c){console.error('Chrome ne repond pas');process.exit(1);}
const ws=new WebSocket(c.webSocketDebuggerUrl); let id=0; const a=new Map(); const ko=[];
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);
  if(m.id&&a.has(m.id)){a.get(m.id)(m);a.delete(m.id);}
  if(m.method==='Network.responseReceived'&&m.params.response.status>=400)
    ko.push(m.params.response.status+' '+m.params.response.url.split('/').pop());});
const cmd=(me,p)=>new Promise(r=>{const n=++id;a.set(n,r);ws.send(JSON.stringify({id:n,method:me,params:p}));});
const ev=async x=>(await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})).result?.result?.value;
await new Promise(r=>ws.addEventListener('open',r));
await cmd('Runtime.enable'); await cmd('Page.enable'); await cmd('Network.enable');
await new Promise(r=>setTimeout(r,7000));
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/PASSER|SKIP/i.test(x.textContent)); if(b)b.click();})()`);
await new Promise(r=>setTimeout(r,1500));
console.log('  bouton GARDIAN :', await ev(`(()=>{const b=document.getElementById('btn-gardian');
  return b ? '« '+b.textContent.trim()+' »' : 'ABSENT';})()`));
console.log('  radar present  :', await ev("!!(window.VH && window.VH.game.gardian && window.VH.game.gardian.radar)"));
console.log('  soute corrigee :', await ev("(()=>{const c=window.VH.game.cargo; const av=c.capacity; c.capacity=0; const r=c.isFull; c.capacity=av; return r===false;})()"));
ko.slice(0,4).forEach(x=>console.log('  ECHEC', x));
ws.close(); ch.kill();
