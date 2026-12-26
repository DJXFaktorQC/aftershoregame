/**
 * La TopBar néon montre-t-elle les bonnes cellules selon le MODE de jeu ?
 *
 *   node tools/topbar-modes-test.mjs
 *
 * La barre du haut n'est plus réservée à l'Expédition : chaque mode a son
 * visage. On vérifie SANS navigateur, avec un faux DOM minimal, que :
 *   - le bon jeu de cellules apparaît par mode (expédition / course / convoi
 *     / patrouille) ;
 *   - les vraies données du jeu y sont poussées (coque, chrono, fret, vague…) ;
 *   - changer de mode reconstruit la barre sans fuite de l'ancien mode ;
 *   - la coque est présente dans TOUS les modes (dénominateur commun) ;
 *   - le bouton pause survit à chaque reconstruction.
 *
 * On fait tourner la VRAIE classe TopBar contre un DOM factice. Si la classe
 * rend ses cellules en JS, ce test lit ce qu'elle a produit.
 */

// --- faux DOM minimal --------------------------------------------------------
// Juste assez pour que TopBar construise et lise ses cellules. On modélise un
// arbre d'éléments avec classList, dataset, textContent, style, innerHTML
// (parsé grossièrement en children), querySelector / querySelectorAll par
// id, classe, [data-*] et balise.

class FakeClassList {
  constructor() { this._s = new Set(); }
  add(...c) { c.forEach((x) => this._s.add(x)); }
  remove(...c) { c.forEach((x) => this._s.delete(x)); }
  toggle(c, on) { const want = on === undefined ? !this._s.has(c) : !!on; want ? this._s.add(c) : this._s.delete(c); return want; }
  contains(c) { return this._s.has(c); }
  get value() { return [...this._s].join(' '); }
}

let autoId = 0;
class FakeEl {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase();
    this.classList = new FakeClassList();
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.attrs = {};
    this._text = '';
    this._uid = ++autoId;
  }
  get id() { return this.attrs.id || ''; }
  set id(v) { this.attrs.id = v; }
  get className() { return this.classList.value; }
  set className(v) { this.classList = new FakeClassList(); String(v).split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c)); }
  setAttribute(k, v) {
    if (k === 'id') { this.attrs.id = v; return; }
    if (k === 'class') { this.classList = new FakeClassList(); String(v).split(/\s+/).filter(Boolean).forEach((c) => this.classList.add(c)); return; }
    if (k.startsWith('data-')) { this.dataset[camel(k.slice(5))] = v; }
    this.attrs[k] = v;
  }
  getAttribute(k) {
    if (k === 'id') return this.attrs.id || null;
    if (k === 'class') return this.classList.value;
    if (k.startsWith('data-')) { const v = this.dataset[camel(k.slice(5))]; return v === undefined ? null : v; }
    return k in this.attrs ? this.attrs[k] : null;
  }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); this.children = []; }
  append(...kids) { kids.forEach((k) => { k.parent = this; this.children.push(k); }); }
  appendChild(k) { this.append(k); return k; }
  set innerHTML(html) { this.children = []; this._text = ''; parseHtml(html, this); }
  get innerHTML() { return ''; }
  // Recherche en profondeur.
  _walk(pred, all, out) { for (const c of this.children) { if (pred(c)) { out.push(c); if (!all) return out; } c._walk(pred, all, out); } return out; }
  querySelector(sel) { const r = this._match(sel, false); return r[0] || null; }
  querySelectorAll(sel) { return this._match(sel, true); }
  _match(sel, all) {
    const pred = selToPred(sel);
    return this._walk(pred, all, []);
  }
}

function camel(s) { return s.replace(/-([a-z])/g, (_, c) => c.toUpperCase()); }

function selToPred(sel) {
  sel = sel.trim();
  if (sel.startsWith('#')) { const id = sel.slice(1); return (e) => e.id === id; }
  if (sel.startsWith('.')) { const c = sel.slice(1); return (e) => e.classList.contains(c); }
  const dm = sel.match(/^\[data-([a-z-]+)(?:="([^"]*)")?\]$/);
  if (dm) { const key = camel(dm[1]); const val = dm[2]; return (e) => (val === undefined ? dm[1] in dataKeysOf(e) : e.dataset[key] === val); }
  return (e) => e.tagName === sel.toUpperCase();
}
function dataKeysOf(e) { const o = {}; for (const k of Object.keys(e.dataset)) o[k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())] = true; return o; }

// Parseur HTML ultra-minimal : balises, classes, id, data-*, <b>/<small>/<i>,
// texte. Suffit aux gabarits de cellule (svg traité comme une balise opaque).
function parseHtml(html, root) {
  const stack = [root];
  const re = /<\/?([a-zA-Z0-9]+)([^>]*?)(\/?)>|([^<]+)/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[4] !== undefined) { // texte
      const txt = m[4].replace(/\s+/g, ' ');
      if (txt.trim()) stack[stack.length - 1]._text += txt;
      continue;
    }
    const tag = m[1]; const attrs = m[2] || ''; const selfClose = m[3] === '/';
    const closing = html[m.index + 1] === '/';
    if (closing) { if (stack.length > 1) stack.pop(); continue; }
    const el = new FakeEl(tag);
    for (const a of attrs.matchAll(/([a-zA-Z-]+)="([^"]*)"/g)) el.setAttribute(a[1], a[2]);
    stack[stack.length - 1].append(el);
    if (!selfClose && tag.toLowerCase() !== 'svg' && tag.toLowerCase() !== 'br' && tag.toLowerCase() !== 'img') stack.push(el);
    else if (tag.toLowerCase() === 'svg') { /* opaque : on saute son contenu */ const close = html.indexOf('</svg>', re.lastIndex); if (close >= 0) re.lastIndex = close + 6; }
  }
}

function makeDoc() {
  globalThis.document = { createElement: (t) => new FakeEl(t) };
}

// --- harnais ----------------------------------------------------------------
let echecs = 0;
const verifier = (nom, ok, detail) => {
  if (ok) { console.log(`  ok   ${nom} — ${detail}`); return; }
  console.error(`  ÉCHEC ${nom} — ${detail}`);
  echecs++;
};

makeDoc();
const { TopBar } = await import('../src/ui/TopBar.js');

// Un HUD factice : TopBar y pose topbarActive.
const hud = {};

// Fabrique un #topbar racine vide ; TopBar le remplit.
function root() { const r = new FakeEl('div'); r.id = 'topbar'; return r; }

// Jeux factices par mode, avec les champs que TopBar lit.
const jeuExpedition = () => ({
  state: 'playing', race: null,
  player: { hpRatio: 0.62, fuelRatio: 0.38 },
  cargo: { loadRatio: 0.68, usedVolume: 190, capacity: 280, value: 4275, isFull: false },
});
const jeuCourse = () => ({
  state: 'playing',
  race: { time: 83.47, gate: 3, delta: 0.38, course: { gates: new Array(7) } },
  player: { hpRatio: 0.88, fuelRatio: 0.71, speed: 248 },
  cargo: { loadRatio: 0, usedVolume: 0, capacity: 280, value: 0 },
});
const jeuConvoi = () => ({
  state: 'playing',
  convoi: { actif: true, integrite: 0.92, temps: 70, contrat: { delai: 120 },
    restant: () => 1340, progression: () => 0.45 },
  player: { hpRatio: 0.76, fuelRatio: 0.54, x: 0, y: 0 },
  cargo: { loadRatio: 0, usedVolume: 0, capacity: 280, value: 0 },
});
const jeuPatrouille = () => ({
  state: 'playing',
  gardian: { actif: true, vague: 3, xpSession: 260 },
  player: { hpRatio: 0.88, fuelRatio: 0.9 },
  cargo: { loadRatio: 0, usedVolume: 0, capacity: 280, value: 0 },
});

// Liste des data-tb présents dans la barre après update.
function cellules(r) {
  return r.querySelectorAll('.tb-cell').map((c) => c.dataset.tb).filter(Boolean);
}
function aPause(r) { return !!r.querySelector('#tb-pause'); }

console.log('mode expédition');
{
  const r = root();
  const tb = new TopBar(r, hud);
  tb.update(jeuExpedition());
  const cells = cellules(r);
  verifier('les 4 cellules d\'expédition',
    ['coque', 'carburant', 'soute', 'butin'].every((c) => cells.includes(c)),
    cells.join(', '));
  verifier('le bouton pause est là', aPause(r), 'présent');
  verifier('hud.topbarActive posé', hud.topbarActive === true, String(hud.topbarActive));
}

console.log('\nmode course');
{
  const r = root();
  const tb = new TopBar(r, hud);
  tb.update(jeuCourse());
  const cells = cellules(r);
  verifier('cellules de course',
    cells.includes('coque') && cells.includes('chrono') && cells.includes('porte') && cells.includes('vitesse'),
    cells.join(', '));
  verifier('pas de soute ni butin en course',
    !cells.includes('soute') && !cells.includes('butin'),
    cells.join(', '));
  verifier('le bouton pause est là', aPause(r), 'présent');
}

console.log('\nmode convoi');
{
  const r = root();
  const tb = new TopBar(r, hud);
  tb.update(jeuConvoi());
  const cells = cellules(r);
  verifier('cellules de convoi',
    cells.includes('coque') && cells.includes('integrite') && cells.includes('dist') && cells.includes('delai'),
    cells.join(', '));
  verifier('le bouton pause est là', aPause(r), 'présent');
}

console.log('\nmode patrouille');
{
  const r = root();
  const tb = new TopBar(r, hud);
  tb.update(jeuPatrouille());
  const cells = cellules(r);
  verifier('cellules de patrouille',
    cells.includes('coque') && cells.includes('vague') && cells.includes('xp'),
    cells.join(', '));
  verifier('pas de carburant ni soute en patrouille',
    !cells.includes('carburant') && !cells.includes('soute'),
    cells.join(', '));
  verifier('le bouton pause est là', aPause(r), 'présent');
}

console.log('\nla coque est partout');
{
  for (const [nom, jeu] of [['expédition', jeuExpedition], ['course', jeuCourse], ['convoi', jeuConvoi], ['patrouille', jeuPatrouille]]) {
    const r = root();
    new TopBar(r, hud).update(jeu());
    verifier(`coque en ${nom}`, cellules(r).includes('coque'), 'présente');
  }
}

console.log('\nchanger de mode reconstruit la barre');
{
  const r = root();
  const tb = new TopBar(r, hud);
  tb.update(jeuExpedition());
  verifier('d\'abord expédition', cellules(r).includes('butin'), cellules(r).join(', '));
  tb.update(jeuCourse());
  const apres = cellules(r);
  verifier('puis course, sans résidu d\'expédition',
    apres.includes('chrono') && !apres.includes('butin') && !apres.includes('soute'),
    apres.join(', '));
  verifier('le bouton pause a survécu au changement', aPause(r), 'présent');
}

console.log('\nles vraies valeurs sont poussées');
{
  const r = root();
  const tb = new TopBar(r, hud);
  tb.update(jeuCourse());
  // coque à 88 %
  const coque = r.querySelector('#tb-coque-val');
  verifier('coque affiche 88', coque && coque.textContent === '88', coque ? coque.textContent : 'absente');
  // chrono 01:23
  const chrono = r.querySelector('#tb-chrono-val');
  verifier('chrono affiche 01:23', chrono && chrono.textContent.includes('01:23'), chrono ? chrono.textContent : 'absente');
  // porte 4/7 (gate 3 → affiché 4)
  const porte = r.querySelector('#tb-porte-val');
  verifier('porte affiche 4', porte && porte.textContent === '4', porte ? porte.textContent : 'absente');
  // vitesse 248
  const vit = r.querySelector('#tb-vitesse-val');
  verifier('vitesse affiche 248', vit && vit.textContent === '248', vit ? vit.textContent : 'absente');
}

console.log('\nvaleurs du convoi et de la patrouille');
{
  const rc = root(); new TopBar(rc, hud).update(jeuConvoi());
  const fret = rc.querySelector('#tb-integrite-val');
  verifier('fret affiche 92', fret && fret.textContent === '92', fret ? fret.textContent : 'absente');

  const rp = root(); new TopBar(rp, hud).update(jeuPatrouille());
  const vague = rp.querySelector('#tb-vague-val');
  verifier('vague affiche 3', vague && vague.textContent === '3', vague ? vague.textContent : 'absente');
  const xp = rp.querySelector('#tb-xp-val');
  verifier('xp affiche 260', xp && xp.textContent === '260', xp ? xp.textContent : 'absente');
}

console.log();
if (echecs) { console.error(`${echecs} vérification(s) en échec.`); process.exit(1); }
console.log('OK — la TopBar a un visage par mode.');
