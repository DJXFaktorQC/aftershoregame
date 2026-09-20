import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
const CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe', CDP=9417;
const P='D:/DEV/Void Hauler Game/.chrome-verif';
try{rmSync(P,{recursive:true,force:true});}catch{}
const ch=spawn(CHROME,['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`,`--user-data-dir=${P}`,'https://aftershoregame.com/play/'],{stdio:'ignore'});
let c=null;
for(let i=0;i<40&&!c;i++){await new Promise(r=>setTimeout(r,500));
  try{const l=await fetch(`http://127.0.0.1:${CDP}/json/list`).then(r=>r.json());
    c=l.find(x=>x.type==='page'&&!x.url.startsWith('devtools'));}catch{}}
const ws=new WebSocket(c.webSocketDebuggerUrl);
let id=0;const a=new Map();
ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&a.has(m.id)){a.get(m.id)(m);a.delete(m.id);}});
const cmd=(m,p)=>new Promise(r=>{const n=++id;a.set(n,r);ws.send(JSON.stringify({id:n,method:m,params:p}));});
const ev=async x=>(await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})).result?.result?.value;
const pause=ms=>new Promise(r=>setTimeout(r,ms));
await new Promise(r=>ws.addEventListener('open',r));
await cmd('Runtime.enable');
await cmd('Emulation.setDeviceMetricsOverride',{width:420,height:900,deviceScaleFactor:1,mobile:true});
await pause(9000);
await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>/PASSER|SKIP/i.test(x.textContent));if(b)b.click();})()`);
await pause(900);
await ev("document.getElementById('btn-play')?.click()");
await pause(2000);
await ev("document.querySelector('#screen-lesson button, .lesson-ok')?.click()");
await pause(600);
const r=await ev(`(async()=>{const g=window.VH.game,inp=g.input;
  const w=ms=>new Promise(r=>setTimeout(r,ms));
  const pil=(x,y)=>{inp.x=x;inp.y=y;inp.power=Math.hypot(x,y);inp.update=()=>{};};
  pil(0,-1);let t=0;
  while(Math.hypot(g.player.x,g.player.y)<900&&t<20){await w(50);t+=0.05;}
  pil(0,1);let u=0;
  while(g.state==='playing'&&u<25){await w(50);u+=0.05;}
  return {etat:g.state,v:g.player.speed,t:u};})()`);
console.log(`retour en poussant : etat=${r.etat} · ${r.t.toFixed(1)}s · ${r.v.toFixed(0)} u/s`);
console.log(r.etat==='result'?'OK — on rentre.':'PROBLEME');
try{ch.kill();}catch{}
process.exit(r.etat==='result'?0:1);
