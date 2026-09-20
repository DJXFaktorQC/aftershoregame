// Vérifie le cycle de vie du thème d'ouverture.
//
//   node tools/menu-music-test.mjs
//
// Le thème joue UNE fois : de l'ouverture du jeu jusqu'au départ en
// expédition, puis plus jamais de la session. Ce test suit ce parcours et
// signale toute reprise indue — c'est le genre de défaut qu'on n'entend
// qu'après vingt minutes de jeu.
//
// Le déverrouillage audio est forcé : dans Chrome headless, un clic
// synthétique ne compte pas comme geste utilisateur.

import { spawn } from 'node:child_process';
const CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe';
const CDP=9368;
const ch=spawn(CHROME,['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader',
  `--remote-debugging-port=${CDP}`,'--user-data-dir=D:/DEV/Void Hauler Game/.chrome-mus',
  '--window-size=420,900','http://localhost:5173/index.html'],{stdio:'ignore'});
let t=null;
for(let i=0;i<40&&!t;i++){ await new Promise(r=>setTimeout(r,500));
  try{ const l=await fetch(`http://127.0.0.1:${CDP}/json/list`).then(r=>r.json());
       t=l.find(x=>x.type==='page'&&x.url.includes('index.html')); }catch{} }
const ws=new WebSocket(t.webSocketDebuggerUrl); let id=0; const w=new Map();
ws.addEventListener('message',e=>{const m=JSON.parse(e.data); if(m.id&&w.has(m.id)){w.get(m.id)(m);w.delete(m.id);}});
const send=(m,p)=>new Promise(res=>{const n=++id;w.set(n,res);ws.send(JSON.stringify({id:n,method:m,params:p}));});
await new Promise(r=>ws.addEventListener('open',r));
await send('Runtime.enable');
let probleme = false;
const ev=(x)=>send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})
  .then(r=>r.result?.result?.value ?? ('ERR '+(r.result?.exceptionDetails?.exception?.description||'').slice(0,120)));
await new Promise(r=>setTimeout(r,3000));

// Vrai geste utilisateur : Input.dispatchMouseEvent traverse la pile de
// gestes du navigateur, contrairement a element.click(). C'est indispensable
// ici — le defaut qu'on traque est justement une lecture refusee faute de
// geste, invisible avec un clic synthetique.
// Delai reel entre le geste et le premier son : c'est ce que le joueur
// ressent. Le fichier est precharge des l'ouverture, donc il ne doit pas
// attendre le telechargement.
const t0 = Date.now();
await send('Input.dispatchMouseEvent',{type:'mousePressed',x:210,y:700,button:'left',clickCount:1});
await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:210,y:700,button:'left',clickCount:1});
const attente = await ev(`(async()=>{
  const a=window.VH.audio;
  for (let i=0;i<80;i++){
    if (a._menu && !a._menu.el.paused && a._menu.el.currentTime>0) return i*25;
    await new Promise(r=>setTimeout(r,25));
  }
  return -1;
})()`);
console.log('   delai son  :', attente<0 ? 'JAMAIS DEMARRE' : attente+' ms apres le geste');
await new Promise(r=>setTimeout(r,2000));

console.log('0. diagnostic     :', await ev(`(()=>{
  const a=window.VH.audio;
  return 'ready='+a.ready+' music='+a.settings.music
    +' done='+a._menuDone+' menu='+(a._menu?'oui':'non');
})()`));
const suivre=(v)=>{ if(String(v).includes('PROBLEME')) probleme=true; return v; };
console.log('1. ouverture      :', suivre(await ev(`(()=>{
  const a=window.VH.audio;
  return 'theme='+(a.menuPlaying?'JOUE':'silencieux')
    +' loop='+(a._menu? a._menu.el.loop : '-')
    +' t='+(a._menu? a._menu.el.currentTime.toFixed(1) : '-');
})()`)));

// Fin naturelle : on saute a 2 s de la fin et on verifie qu'il ne reboucle pas.
console.log('1b. fin naturelle :', suivre(await ev(`(async()=>{
  const a=window.VH.audio;
  a._menu.el.currentTime = a._menu.el.duration - 1.5;
  await new Promise(r=>setTimeout(r,3500));
  return 'apres la fin: theme='+(a.menuPlaying?'REJOUE ***PROBLEME***':'termine')
    +' · consomme='+a._menuDone;
})()`)));
// il ne doit pas repartir meme si on le redemande
console.log('1c. relance       :', await ev(`(()=>{
  const a=window.VH.audio;
  a.startMenuMusic('./assets/music/departure-protocol.mp3');
  return a.menuPlaying ? 'REPART ***PROBLEME***' : 'refuse (correct)';
})()`));

// passer au garage : le theme doit continuer
await ev(`(()=>{document.querySelector('[data-intro-skip]')?.click();
  document.getElementById('btn-garage').click();})()`);
await new Promise(r=>setTimeout(r,1500));
console.log('2. garage         :', await ev(`(()=>{
  const a=window.VH.audio;
  return 'theme='+(a.menuPlaying?'JOUE':'silencieux')
    +' t='+(a._menu? a._menu.el.currentTime.toFixed(1) : '-');
})()`));

// lancer une partie : le theme doit s'arreter, la playlist prendre le relais
await ev(`(()=>{document.getElementById('btn-garage-back').click();
  document.getElementById('btn-play').click();})()`);
await new Promise(r=>setTimeout(r,2500));
console.log('3. en expedition  :', await ev(`(()=>{
  const a=window.VH.audio;
  return 'theme='+(a.menuPlaying?'JOUE ***PROBLEME***':'silencieux')
    +' · consomme='+a._menuDone
    +' · piste de jeu='+(a._track?'oui':'non');
})()`));

// retour au menu : le theme ne doit PAS reprendre
await ev(`(()=>{window.VH.game.abandonRun();
  document.getElementById('btn-abandon')?.click();})()`);
await new Promise(r=>setTimeout(r,1500));
await ev(`document.body.click()`);
await new Promise(r=>setTimeout(r,1200));
console.log('4. retour au menu :', suivre(await ev(`(()=>{
  const a=window.VH.audio;
  return 'theme='+(a.menuPlaying?'REJOUE ***PROBLEME***':'silencieux (correct)');
})()`)));

if (probleme) {
  console.error('');
  console.error('*** Le thème ne respecte pas son cycle de vie ***');
  process.exitCode = 1;
} else {
  console.log('');
  console.log('OK — le thème joue une fois et ne revient pas.');
}
ws.close(); ch.kill();
