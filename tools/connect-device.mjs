// Retrouve et connecte le téléphone en adb, où qu'il soit.
//
//   node tools/connect-device.mjs            cherche partout
//   node tools/connect-device.mjs 100.x.y.z  adresse imposée
//
// Ordre d'essai : appareils déjà connectés, puis le réseau Tailscale (qui
// fonctionne depuis n'importe quel réseau), puis le LAN de la maison.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const ADB = ['C:/Android/platform-tools/adb.exe', '/usr/bin/adb']
  .find((p) => existsSync(p)) || 'adb';
const TS = ['C:/Program Files/Tailscale/tailscale.exe', '/usr/bin/tailscale']
  .find((p) => existsSync(p));

const run = (bin, args) => {
  try { return execFileSync(bin, args, { encoding: 'utf8', timeout: 25000 }); }
  catch (e) { return (e.stdout || '') + (e.stderr || ''); }
};

const PORT = 5555;
const forced = process.argv[2];

/** Appareils Android déjà visibles (USB ou TCP). */
function listDevices() {
  return run(ADB, ['devices', '-l']).split('\n').slice(1)
    .map((l) => l.trim()).filter((l) => l && !l.startsWith('*'))
    .map((l) => {
      const [serial, state] = l.split(/\s+/);
      const model = (l.match(/model:(\S+)/) || [])[1] || '?';
      return { serial, state, model };
    });
}

/** Adresses Tailscale des machines du tailnet, hors ce PC. */
function tailscalePeers() {
  if (!TS) return [];
  return run(TS, ['status']).split('\n')
    .map((l) => l.trim()).filter(Boolean)
    .map((l) => {
      const m = l.match(/^(100\.\d+\.\d+\.\d+)\s+(\S+)\s+\S+\s+(\S+)/);
      return m ? { ip: m[1], name: m[2], os: m[3] } : null;
    })
    .filter(Boolean);
}

// Seul un appareil déjà joint en TCP compte comme « connecté » : un téléphone
// branché en USB ne dispense pas de chercher celui qui est à distance.
const already = listDevices().find((d) => d.state === 'device' && d.serial.includes(':'));
if (already && !forced) {
  console.log(`déjà connecté : ${already.serial}  (${already.model})`);
  console.log(`\nUtilise :  $env:VH_DEVICE = "${already.serial}"`);
  process.exit(0);
}

const candidates = [];
if (forced) candidates.push({ ip: forced, name: 'imposée', os: '?' });
else {
  const peers = tailscalePeers();
  // Un téléphone se reconnaît à son OS ; sinon on essaie tout le tailnet.
  for (const p of peers) {
    if (/android|ios/i.test(p.os)) candidates.unshift(p);
    else if (!/windows|linux/i.test(p.os)) candidates.push(p);
  }
  if (!peers.length) console.log('Tailscale : aucun pair visible.');
  else console.log('tailnet : ' + peers.map((p) => `${p.name} (${p.os})`).join(', '));
  candidates.push({ ip: '10.0.0.38', name: 'LAN maison', os: 'android' });
}

for (const c of candidates) {
  process.stdout.write(`essai ${c.name} ${c.ip}:${PORT} ... `);
  const out = run(ADB, ['connect', `${c.ip}:${PORT}`]);
  if (/connected to/i.test(out)) {
    console.log('OK');
    console.log(`\nUtilise :  $env:VH_DEVICE = "${c.ip}:${PORT}"`);
    process.exit(0);
  }
  console.log('non');
}

console.error(`
Aucun appareil joignable.

Sur le téléphone :
  1. Tailscale installé, connecté au même compte que le PC, VPN actif.
  2. Options de développement -> Débogage sans fil activé.
  3. Si le téléphone a redémarré depuis la dernière fois, le mode TCP est
     perdu : il faut le rebrancher une fois en USB, ou me donner l'adresse
     et le code d'association affichés dans « Débogage sans fil ».
`);
process.exit(1);
