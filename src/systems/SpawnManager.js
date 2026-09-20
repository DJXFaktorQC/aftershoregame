// Champ semi-procédural entretenu autour du joueur (§34, §35).
// Pas de vagues artificielles : la densité suit la distance et la cupidité.

import { WORLD, THREAT, SIGNAL } from '../config/balance.js';
import { createLoot } from '../entities/Loot.js';
import { createAsteroid, createMine, createDrone } from '../entities/Hazards.js';
import { mulberry32, rand, randInt, TAU, clamp } from '../core/util.js';

export class SpawnManager {
  constructor() { this.reset(Date.now() & 0xffffffff); }

  reset(seed) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.tick = 0;
    this.signal = null;
    this.signalTimer = rand(this.rng, SIGNAL.cooldown[0] * 0.55, SIGNAL.cooldown[1] * 0.7);
    this.signalsFound = 0;
  }

  /** Position aléatoire dans l'anneau de spawn autour du joueur. */
  _ringPos(player, minR = WORLD.spawnInner, maxR = WORLD.spawnOuter) {
    const a = this.rng() * TAU;
    const r = rand(this.rng, minR, maxR);
    return { x: player.x + Math.cos(a) * r, y: player.y + Math.sin(a) * r };
  }

  _farFromStation(p, min) {
    return Math.hypot(p.x, p.y) > min;
  }

  update(dt, g) {
    const p = g.player;
    const distStation = Math.hypot(p.x, p.y);
    const band = clamp(distStation / WORLD.bandSize, 0, 3);
    const pressure = THREAT.pressure(g.cargo.value);

    this._despawn(g, p);
    this._signals(dt, g, p, band);

    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 0.3;

    const rng = this.rng;

    // --- butin ------------------------------------------------------------
    const lootTarget = Math.round(THREAT.lootTarget(band));
    let deficit = lootTarget - g.loot.length;
    while (deficit > 0) {
      const pos = this._ringPos(p);
      if (rng() < 0.34) {
        // Grappe : plus satisfaisant à ramasser au rayon tracteur.
        const n = randInt(rng, 3, 5);
        for (let i = 0; i < n && deficit > 0; i++, deficit--) {
          g.loot.push(createLoot(rng, pos.x + rand(rng, -70, 70), pos.y + rand(rng, -70, 70), band));
        }
      } else {
        g.loot.push(createLoot(rng, pos.x, pos.y, band));
        deficit--;
      }
    }

    // --- astéroïdes -------------------------------------------------------
    const astTarget = Math.round(THREAT.asteroidTarget(band, pressure));
    for (let i = g.asteroids.length; i < astTarget; i++) {
      const pos = this._ringPos(p);
      if (!this._farFromStation(pos, WORLD.safeZone)) continue;
      g.asteroids.push(createAsteroid(rng, pos.x, pos.y, band));
    }

    // --- mines ------------------------------------------------------------
    const mineTarget = Math.round(THREAT.mineTarget(band, pressure));
    for (let i = g.mines.length; i < mineTarget; i++) {
      const pos = this._ringPos(p);
      if (!this._farFromStation(pos, WORLD.safeZone + 150)) continue;
      g.mines.push(createMine(rng, pos.x, pos.y));
    }

    // --- drones -----------------------------------------------------------
    const droneTarget = THREAT.droneTarget(band, g.cargo.value, g.heatNow || p.stats.heat);
    for (let i = g.drones.length; i < droneTarget; i++) {
      const pos = this._ringPos(p, WORLD.spawnInner + 60, WORLD.spawnOuter + 160);
      if (!this._farFromStation(pos, WORLD.safeZone + 220)) continue;
      const d = createDrone(rng, pos.x, pos.y);
      g.drones.push(d);
      g.onDroneSpawn && g.onDroneSpawn(d);
    }
  }

  _despawn(g, p) {
    const lim = WORLD.despawn;
    const lim2 = lim * lim;
    const cull = (arr, keepIfBeamed) => {
      for (let i = arr.length - 1; i >= 0; i--) {
        const o = arr[i];
        if (keepIfBeamed && o.beamed > 0) continue;
        const dx = o.x - p.x, dy = o.y - p.y;
        if (dx * dx + dy * dy > lim2) arr.splice(i, 1);
      }
    };
    cull(g.loot, true);
    cull(g.asteroids, false);
    cull(g.mines, true);
    // Les drones abandonnent au lieu de disparaître brutalement.
    for (let i = g.drones.length - 1; i >= 0; i--) {
      const d = g.drones[i];
      if (Math.hypot(d.x - p.x, d.y - p.y) > lim * 1.25) g.drones.splice(i, 1);
    }
  }

  // --- signal rare (§9) -----------------------------------------------------
  _signals(dt, g, p, band) {
    const rng = this.rng;
    if (this.signal) {
      this.signal.life -= dt;
      const d = Math.hypot(this.signal.x - p.x, this.signal.y - p.y);
      if (d < SIGNAL.revealRadius) {
        this._openCache(g, this.signal, band);
        this.signal = null;
        this.signalTimer = rand(rng, SIGNAL.cooldown[0], SIGNAL.cooldown[1]);
      } else if (this.signal.life <= 0) {
        g.onSignalLost && g.onSignalLost();
        this.signal = null;
        this.signalTimer = rand(rng, SIGNAL.cooldown[0], SIGNAL.cooldown[1]);
      }
      return;
    }

    this.signalTimer -= dt;
    if (this.signalTimer > 0) return;

    const a = rng() * TAU;
    const r = rand(rng, SIGNAL.distance[0], SIGNAL.distance[1]);
    const x = p.x + Math.cos(a) * r;
    const y = p.y + Math.sin(a) * r;
    if (Math.hypot(x, y) > WORLD.softLimit) { this.signalTimer = 4; return; }

    this.signal = {
      x, y,
      life: SIGNAL.lifetime,
      trap: rng() < SIGNAL.trapChance,
      pulse: 0,
    };
    g.onSignal && g.onSignal(this.signal);
  }

  _openCache(g, sig, band) {
    const rng = this.rng;
    this.signalsFound++;
    if (sig.trap) {
      // PIÈGE : peu de butin, beaucoup de problèmes.
      for (let i = 0; i < 3; i++) {
        const a = rng() * TAU, r = rand(rng, 20, 120);
        g.loot.push(createLoot(rng, sig.x + Math.cos(a) * r, sig.y + Math.sin(a) * r, band + 1, 2));
      }
      for (let i = 0; i < 5; i++) {
        const a = rng() * TAU, r = rand(rng, 40, 190);
        g.mines.push(createMine(rng, sig.x + Math.cos(a) * r, sig.y + Math.sin(a) * r));
      }
      for (let i = 0; i < 2; i++) {
        const a = rng() * TAU, r = rand(rng, 150, 260);
        g.drones.push(createDrone(rng, sig.x + Math.cos(a) * r, sig.y + Math.sin(a) * r));
      }
      g.onCache && g.onCache(sig, true);
      return;
    }

    const n = randInt(rng, 6, 10);
    for (let i = 0; i < n; i++) {
      const a = rng() * TAU, r = rand(rng, 15, 150);
      g.loot.push(createLoot(rng, sig.x + Math.cos(a) * r, sig.y + Math.sin(a) * r, band + 1.4, 3));
    }
    // Un artefact garanti de temps en temps.
    if (rng() < 0.45) {
      g.loot.push(createLoot(rng, sig.x + rand(rng, -40, 40), sig.y + rand(rng, -40, 40), band + 2, 4));
    }
    for (let i = 0; i < randInt(rng, 2, 4); i++) {
      const a = rng() * TAU, r = rand(rng, 90, 220);
      g.mines.push(createMine(rng, sig.x + Math.cos(a) * r, sig.y + Math.sin(a) * r));
    }
    if (rng() < 0.7) {
      const a = rng() * TAU;
      g.drones.push(createDrone(rng, sig.x + Math.cos(a) * 250, sig.y + Math.sin(a) * 250));
    }
    g.onCache && g.onCache(sig, false);
  }
}
