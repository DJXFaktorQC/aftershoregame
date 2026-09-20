/**
 * Verifie l'intro BD dans un vrai navigateur.
 *
 *   node tools/intro-test.mjs
 *
 * Deux choses qu'aucun test de structure ne voit :
 *  - le logo du dernier panneau deborde-t-il du cadre ?
 *  - une ligne de texte est-elle recoupee par sa boite ? Les textes portent
 *    leurs propres retours a la ligne ; une boite trop etroite en ajoute
 *    d'autres et casse le rythme voulu (« tout ce que tu / peux. »).
 */
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const CHROME='C:/Program Files/Google/Chrome/Application/chrome.exe', CDP=9396;
const ch=spawn(CHROME,['--headless=new','--disable-gpu-sandbox','--use-gl=swiftshader',
  '--window-size=420,900',`--remote-debugging-port=${CDP}`,
  '--user-data-dir=D:/DEV/Void Hauler Game/.chrome-i8',
  'http://localhost:5173/index.html'],{stdio:'ignore'});
let c=null;
for(let i=0;i<40&&!c;i++){ await new Promise(r=>setTimeout(r,500));
  try{const l=await fetch(`http://127.0.0.1:${CDP}/json/list`).then(r=>r.json());
      c=l.find(x=>x.type==='page'&&x.url.includes('index'));}catch{} }
const ws=new WebSocket(c.webSocketDebuggerUrl); let id=0; const a=new Map();
ws.addEventListener('message',e=>{const m=JSON.parse(e.data); if(m.id&&a.has(m.id)){a.get(m.id)(m);a.delete(m.id);}});
const cmd=(me,p)=>new Promise(r=>{const n=++id;a.set(n,r);ws.send(JSON.stringify({id:n,method:me,params:p}));});
const ev=async x=>(await cmd('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})).result?.result?.value;
await new Promise(r=>ws.addEventListener('open',r));
await cmd('Runtime.enable'); await cmd('Page.enable');
await new Promise(r=>setTimeout(r,2500));
// Avancer jusqu'au dernier panneau (8/8).
let recoupes = 0;
for (const langue of ['fr','en']) {
await ev(`(()=>{ try{ localStorage.setItem('voidhauler.lang','${langue}'); }catch{} })()`);
await ev(`location.reload()`);
await new Promise(r=>setTimeout(r,3000));
// On avance en touchant l'ecran : pas de bouton « suivant ». A chaque case
// on verifie que la boite de texte ne recoupe pas les lignes voulues.
for(let i=0;i<8;i++){
  const v=await ev(`(()=>{
    const out=[];
    for(const sel of ['.intro-a','.intro-b']){
      const e=document.querySelector(sel); if(!e) continue;
      // Methode directe : on rend chaque ligne SEULE dans un clone place au
      // meme endroit, et on compte les lignes reellement produites. Si une
      // ligne en produit deux, elle est recoupee. Mesurer une largeur et la
      // comparer a max-width s'est revele fragile (unites, valeurs en %).
      const cs=getComputedStyle(e);
      const hLigne=parseFloat(cs.lineHeight);
      const clone=e.cloneNode(false);
      clone.style.visibility='hidden';
      e.parentElement.insertBefore(clone, e.nextSibling);
      for(const l of e.textContent.split(String.fromCharCode(10))){
        const t=l.trim(); if(!t) continue;
        clone.textContent=t;
        if(clone.getBoundingClientRect().height > hLigne*1.5) out.push(t.slice(0,44));
      }
      clone.remove();
    }
    return out;
  })()`);
  if(v && v.length){ console.log(`  ${langue} case ${i+1} : RECOUPE — ${v.join(' | ')}`); recoupes++; }
  if(i<7){ await ev(`document.querySelector('.intro-frame').click()`);
           await new Promise(r=>setTimeout(r,340)); }
}
}
console.log(`  lignes recoupees : ${recoupes}`);
if (recoupes) souci++;
await new Promise(r=>setTimeout(r,900));
const m=await ev(`(()=>{
  const l=document.querySelector('.intro-logo');
  const t=document.querySelector('.intro-text');
  const f=document.querySelector('.intro-frame');
  if(!l) return {logo:'ABSENT'};
  const R=l.getBoundingClientRect(), T=t.getBoundingClientRect(), F=f.getBoundingClientRect();
  return { logo: Math.round(R.width)+'x'+Math.round(R.height),
           hautLogo: Math.round(R.top-F.top),
           basBloc: Math.round(F.bottom-T.bottom),
           deborde: R.top < F.top+4 };
})()`);
console.log('  logo      :', m.logo, '· haut a', m.hautLogo+'px du cadre');
console.log('  bloc      : bas a', m.basBloc+'px');
console.log('  deborde   :', m.deborde ? 'OUI — le logo sort du cadre' : 'non');
const b=await ev(`(()=>{const e=document.querySelector('.intro-b');
  const cs=getComputedStyle(e); const r=e.getBoundingClientRect();
  const p=e.parentElement.getBoundingClientRect();
  return {largeur:Math.round(r.width), maxw:cs.maxWidth, fs:cs.fontSize,
          ls:cs.letterSpacing, parent:Math.round(p.width),
          html:e.innerHTML.slice(0,80)};})()`);
console.log('  .intro-b  :', JSON.stringify(b));
await cmd('Page.captureScreenshot',{format:'png'});
await new Promise(r=>setTimeout(r,300));
const s=await cmd('Page.captureScreenshot',{format:'png'});
writeFileSync('tools/_i8.png',Buffer.from(s.result.data,'base64'));
ws.close(); ch.kill();
if(m.deborde) process.exit(1);
