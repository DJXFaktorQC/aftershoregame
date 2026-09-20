// Vérifie qu'une animation en boucle ne saute pas.
//
//   node tools/loop-test.mjs [cible] [duree_ms]
//
//   cible : « logo » (défaut) ou « ships » (portraits du garage)
//
// Fige le temps des animations, avance pas à pas sur un cycle complet et
// capture le logo à chaque pas. Compare ensuite les pixels décodés — comparer
// les octets du PNG compressé ne dirait rien, deux images voisines pouvant
// avoir des flux très différents.
//
// Deux critères distincts :
//   raccord  — passer de la dernière image à la première ne doit pas coûter
//              plus qu'un pas ordinaire du cycle
//   fluidité — aucun pas ne doit être brusque par rapport aux autres
//
// C'est ainsi qu'on a mesuré que le reflet sautait de -75 % à 175 % en une
// image (7,6× l'écart moyen) : le raccord était bon, le mouvement non.

import { spawn } from 'node:child_process';

const CIBLE = /^\d+$/.test(process.argv[2] ?? '') ? 'logo' : (process.argv[2] ?? 'logo');
const ARGD = /^\d+$/.test(process.argv[2] ?? '') ? process.argv[2] : process.argv[3];
// Cycle complet de la cible : logo 9 s (reflet), vaisseaux 12 s (ppcm de 3, 4, 6).
const DUREE = Number(ARGD ?? (CIBLE === 'ships' ? 12000 : 9000));
const SEL = CIBLE === 'ships' ? '.ships' : '.logo';
const CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP=9362;
const ch=spawn(CHROME,['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`,'--user-data-dir=D:/DEV/Void Hauler Game/.chrome-loop',
  '--window-size=420,900','http://localhost:5173/index.html'],{stdio:'ignore'});
let t=null;
for(let i=0;i<40&&!t;i++){ await new Promise(r=>setTimeout(r,500));
  try{ const l=await fetch(`http://127.0.0.1:${CDP}/json/list`).then(r=>r.json());
       t=l.find(x=>x.type==='page'&&x.url.includes('index.html')); }catch{} }
const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0; const w=new Map();
ws.addEventListener('message',e=>{const m=JSON.parse(e.data); if(m.id&&w.has(m.id)){w.get(m.id)(m);w.delete(m.id);}});
const send=(m,p)=>new Promise(res=>{const n=++id;w.set(n,res);ws.send(JSON.stringify({id:n,method:m,params:p}));});
await new Promise(r=>ws.addEventListener('open',r));
await send('Runtime.enable'); await send('Page.enable'); await send('Animation.enable');
await new Promise(r=>setTimeout(r,3000));
await send('Runtime.evaluate',{expression:`document.querySelector('[data-intro-skip]')?.click()`,returnByValue:true});
await new Promise(r=>setTimeout(r,1200));
if (CIBLE === 'ships') {
  // Les trois vaisseaux possédés : un vaisseau verrouillé a ses lumières
  // éteintes et ne dirait rien sur la boucle.
  await send('Runtime.evaluate',{expression:`(()=>{
    window.VH.economy.credits=9000;
    window.VH.save.data.ownedShips=['scout','mule','hornet'];
    document.getElementById('btn-garage').click();
  })()`,returnByValue:true});
  await new Promise(r=>setTimeout(r,1500));
}
await new Promise(r=>setTimeout(r,300));

// On fige le temps des animations et on l'avance pas à pas : bien plus fiable
// que de capturer en temps réel, où l'instant exact est imprévisible.
const N = 60;
const vals = [];
const shots = [];
for (let i=0;i<=N;i++){
  const tms = (i/N)*DUREE;
  await send('Runtime.evaluate',{expression:`(()=>{
    const l=document.querySelector('.logo');
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = ${tms} % (a.effect.getTiming().duration);
    }
    return 1;
  })()`,returnByValue:true});
  const r=await send('Runtime.evaluate',{expression:`(()=>{
    if ('${CIBLE}' === 'ships') {
      const l=[...document.querySelectorAll('.ship-card .lit')];
      return JSON.stringify({
        o: l.reduce((a,e)=>a+ +getComputedStyle(e).opacity,0)/l.length,
        f: l.map(e=>getComputedStyle(e).filter).join(' '),
        bp: '',
      });
    }
    const g=document.querySelector('.logo .glow');
    const s=document.querySelector('.logo .sheen');
    const cg=getComputedStyle(g), cs=getComputedStyle(s);
    return JSON.stringify({o:+cg.opacity, f:cg.filter, bp:cs.backgroundPosition});
  })()`,returnByValue:true});
  vals.push(JSON.parse(r.result.result.value));
  // capture reelle : seul moyen de savoir ce qui est vraiment visible
  const box=await send('Runtime.evaluate',{expression:`(()=>{
    const r=document.querySelector('${SEL}').getBoundingClientRect();
    return JSON.stringify({x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)});
  })()`,returnByValue:true});
  const b=JSON.parse(box.result.result.value);
  const shot=await send('Page.captureScreenshot',{format:'png',clip:{x:b.x,y:b.y,width:b.w,height:b.h,scale:1}});
  shots.push(shot.result.data);
}
// écart entre images consécutives, y compris derniere -> premiere
const num=(s)=>(s.match(/-?[\d.]+/g)||[]).map(Number);
const dist=(a,b)=>{
  const fa=num(a.f), fb=num(b.f), pa=num(a.bp), pb=num(b.bp);
  let d=Math.abs(a.o-b.o)*10;
  for(let i=0;i<Math.min(fa.length,fb.length);i++) d+=Math.abs(fa[i]-fb[i]);
  for(let i=0;i<Math.min(pa.length,pb.length);i++) d+=Math.abs(pa[i]-pb[i])*0.02;
  return d;
};
console.log('');
console.log('position du reflet image par image :');
vals.forEach((v,i)=>{ if(i%4===0||i>34) console.log('  '+String(i).padStart(2)+' ('+Math.round(i/N*100)+'%) bp='+v.bp+' op='+v.o.toFixed(2)); });
let max=0, maxAt=-1;
for(let i=0;i<vals.length-1;i++){ const d=dist(vals[i],vals[i+1]); if(d>max){max=d;maxAt=i;} }
const bouclage = dist(vals[vals.length-1], vals[0]);
console.log('écart max entre deux images consécutives :', max.toFixed(3), '(à l\'image', maxAt+')');
console.log('écart fin -> début (le saut de boucle)   :', bouclage.toFixed(3));
console.log(bouclage <= max*1.25 ? 'BOUCLE CONTINUE' : '*** SAUT DÉTECTÉ ***');
console.log('  fin  :', JSON.stringify(vals[vals.length-1]));
console.log('  début:', JSON.stringify(vals[0]));

// Compare les captures pixel par pixel. Comparer les octets du PNG compresse
// ne veut rien dire : deux images voisines peuvent avoir des flux tres
// differents. On decode chaque capture dans un canvas et on mesure l'ecart
// moyen par pixel.
const ecarts = [];
await send('Runtime.evaluate',{expression:`window.__SHOTS=[]`,returnByValue:true});
for (const b64 of shots) {
  await send('Runtime.evaluate',{expression:`window.__SHOTS.push('`+b64+`')`,returnByValue:true,awaitPromise:false});
}
const cmp = await send('Runtime.evaluate',{expression:`(async()=>{
  const load=(b64)=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src='data:image/png;base64,'+b64;});
  const datas=[];
  for (const b of window.__SHOTS) {
    const im=await load(b);
    const c=document.createElement('canvas'); c.width=im.width; c.height=im.height;
    const x=c.getContext('2d'); x.drawImage(im,0,0);
    datas.push(x.getImageData(0,0,c.width,c.height).data);
  }
  const diff=(a,b)=>{ let s=0; const n=Math.min(a.length,b.length);
    for(let i=0;i<n;i+=4) s+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
    return s/(n/4)/3; };
  const out=[];
  for(let i=0;i<datas.length-1;i++) out.push(diff(datas[i],datas[i+1]));
  const boucle=diff(datas[datas.length-1],datas[0]);
  return JSON.stringify({out, boucle});
})()`,returnByValue:true,awaitPromise:true});
const res=JSON.parse(cmp.result.result.value);
let vmax=0,vat=-1;
res.out.forEach((d,i)=>{ if(d>vmax){vmax=d;vat=i;} });
const moy = res.out.reduce((a,b)=>a+b,0)/res.out.length;
console.log('');
console.log('--- ' + CIBLE + ' : pixels reellement affiches (ecart moyen par pixel) ---');
console.log('  ecart moyen image a image :', moy.toFixed(3));
console.log('  ecart max                 :', vmax.toFixed(3), '(image '+vat+' -> '+(vat+1)+')');
console.log('  ecart fin -> debut        :', res.boucle.toFixed(3));
// Le raccord est ce qui compte : une boucle est parfaite si passer de la
// derniere image a la premiere ne coute pas plus qu'un pas ordinaire du
// cycle. Le pic interne, lui, mesure la douceur du mouvement — il ne doit
// pas non plus exploser, mais c'est un critere distinct.
const seuilBoucle = Math.max(moy * 1.5, 0.8);
const seuilPic = Math.max(moy * 4, 3.0);
const boucleOk = res.boucle <= seuilBoucle;
const picOk = vmax <= seuilPic;
console.log('');
console.log('  raccord  : ' + (boucleOk ? 'OK' : 'SAUT')
  + ' (' + res.boucle.toFixed(2) + ' <= ' + seuilBoucle.toFixed(2) + ')');
console.log('  fluidite : ' + (picOk ? 'OK' : 'SACCADE')
  + ' (' + vmax.toFixed(2) + ' <= ' + seuilPic.toFixed(2) + ')');
console.log(boucleOk && picOk
  ? 'BOUCLE PARFAITE — aucun saut visible'
  : '*** DEFAUT DETECTE ***');
if (!boucleOk || !picOk) process.exitCode = 1;
ws.close(); ch.kill();
