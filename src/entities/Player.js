// Vaisseau du joueur : stats dérivées, inertie, effet du poids du cargo (§3.1, §11).

import { SHIPS, FUEL, STICK } from '../config/balance.js';
import { angleLerp, clamp } from '../core/util.js';

export function computeStats(shipId, upgrades, modules) {
  const base = SHIPS[shipId] || SHIPS.scout;
  const lv = upgrades;
  const owned = new Set(modules.owned || []);
  const eq = new Set((modules.equipped || []).filter((id) => owned.has(id)));

  const s = {
    shipId: base.id,
    name: base.name,
    r: base.r,
    baseMass: base.mass,
    maxSpeed: base.maxSpeed * (1 + 0.06 * lv.engine),
    accel: base.accel * (1 + 0.08 * lv.engine) * (1 + 0.04 * lv.handling),
    drag: base.drag * (1 + 0.07 * lv.handling),
    turn: base.turn * (1 + 0.09 * lv.handling),
    hullMax: base.hull + 16 * lv.hull,
    cargo: base.cargo * (1 + 0.18 * lv.cargo),
    beamRange: base.beamRange * (1 + 0.10 * lv.beam),
    beamPower: base.beamPower * (1 + 0.15 * lv.beam),
    beamTargets: base.beamTargets + Math.floor(lv.beam / 3),
    massPenalty: base.massPenalty,
    heat: base.heat,
    dangerPull: 1,
    dmgTaken: 1,
    scanner: lv.scanner,
    modules: [...eq],
  };

  if (eq.has('tractor_mk4')) { s.beamRange *= 1.35; s.beamPower *= 1.20; s.dangerPull *= 1.45; }
  if (eq.has('cargo_exp')) { s.cargo *= 1.50; s.maxSpeed *= 0.88; }
  if (eq.has('overdrive')) { s.maxSpeed *= 1.25; s.dmgTaken *= 1.18; }

  s.cargo = Math.round(s.cargo);
  s.hullMax = Math.round(s.hullMax);
  return s;
}

export class Player {
  constructor() {
    this.x = 0; this.y = 0;
    this.vx = 0; this.vy = 0;
    this.heading = -Math.PI / 2;
    this.stats = null;
    this.hp = 100;
    this.invuln = 0;
    this.hitFlash = 0;
    this.alive = true;
    this.thrustLevel = 0;
    this._cargoMass = 0;
    this.effMax = 0;
    this.boost = 0;
    this.boostMul = 1;
    this.boostRelief = 0;
    this.fuelMax = 0;      // 0 tant qu'aucune run n'a démarré : pas de conso
    this.fuel = 0;
    this.stranded = false;
  }

  /**
   * @param fuel carburant embarqué au départ (unités)
   * @param hullRatio structure au départ (0..1). La coque garde ses dégâts
   *        d'une expédition à l'autre : on ne repart plus à neuf gratuitement.
   */
  spawn(stats, x, y, fuel = FUEL.capacity, hullRatio = 1) {
    this.stats = stats;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.heading = -Math.PI / 2;
    this.hp = Math.max(1, stats.hullMax * clamp(hullRatio, 0, 1));
    this.invuln = 0;
    this.hitFlash = 0;
    this.alive = true;
    this.thrustLevel = 0;
    this._cargoMass = 0;
    this.effMax = stats.maxSpeed;
    this.boost = 0;
    this.boostMul = 1;
    this.boostRelief = 0;
    this.fuelMax = FUEL.capacity;
    this.fuel = Math.max(0, Math.min(fuel, FUEL.capacity));
    this.stranded = this.fuel <= 0;
  }

  get fuelRatio() { return this.fuelMax > 0 ? clamp(this.fuel / this.fuelMax, 0, 1) : 1; }

  get mass() { return this.stats.baseMass + this._cargoMass; }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get hpRatio() { return clamp(this.hp / this.stats.hullMax, 0, 1); }

  update(dt, ix, iy, cargo, particles, aim = null) {
    this._cargoMass = cargo.mass;
    const load = cargo.loadRatio;
    const st = this.stats;

    // Nitro : la vitesse grimpe et le poids du cargo cesse presque de peser —
    // c'est ce qui en fait une vraie porte de sortie quand un drone colle.
    let boostMul = 1, boostRelief = 0;
    if (this.boost > 0) {
      this.boost -= dt;
      boostMul = this.boostMul;
      boostRelief = this.boostRelief;
    }
    // En panne sèche : on dérive au lieu de s'arrêter net. Le vaisseau répond
    // encore un peu — assez pour espérer, pas assez pour fuir.
    const dry = this.stranded && this.boost <= 0;
    const dryMul = dry ? FUEL.driftSpeed : 1;
    const dryAcc = dry ? FUEL.driftAccel : 1;

    const effLoad = load * (1 - boostRelief);
    const effMax = st.maxSpeed * (1 - st.massPenalty * effLoad) * boostMul * dryMul;
    const effAcc = st.accel * (1 - 0.45 * effLoad) * boostMul * dryAcc;
    const effTurn = st.turn * (1 - 0.35 * effLoad);

    const power = Math.hypot(ix, iy);
    this.thrustLevel = power;

    if (power > 0.01) {
      this.vx += ix * effAcc * dt;
      this.vy += iy * effAcc * dt;
      // En mode souris, le cap de visée prime : le vaisseau regarde le curseur,
      // pas forcément le vecteur de poussée. Au clavier/tactile (aim null), il
      // suit la poussée comme avant.
      const target = aim != null ? aim : Math.atan2(iy, ix);
      this.heading = angleLerp(this.heading, target, 1 - Math.exp(-effTurn * dt));
    } else if (aim != null || this.speed > 12) {
      // Doigt levé (power 0). Deux choses, INDÉPENDANTES :
      //
      // 1) Orientation. En visée souris (aim fourni, ex. clic droit tenu) le
      //    vaisseau regarde le curseur, pour que le canon tire au bon endroit ;
      //    sinon il s'aligne sur sa vitesse, comme avant.
      if (aim != null) {
        this.heading = angleLerp(this.heading, aim, 1 - Math.exp(-effTurn * dt));
      } else {
        this.heading = angleLerp(this.heading, Math.atan2(this.vy, this.vx), 1 - Math.exp(-effTurn * 0.5 * dt));
      }
      // 2) FREINAGE ACTIF : doigt levé = rétro-poussée, pas seulement la
      //    traînée. Il DOIT agir même quand on vise (clic droit) en arrivant
      //    lancé — sinon le vaisseau dérive au lieu de ralentir.
      //
      // La traînée seule ne suffisait pas. Mesuré sur un RANGER moteur au
      // maximum (411 u/s) : 596 unités pour s'arrêter, dans une zone
      // d'amarrage de 150. On traversait la station quatre fois avant de
      // pouvoir s'y poser. Avec ce frein : 224 unités et 0,8 s.
      if (this.speed > 12) {
        const f = effAcc * STICK.frein * dt;
        const sp0 = this.speed;
        if (sp0 > 0.001) {
          const dec = Math.min(f, sp0);      // jamais au-delà de l'arrêt
          this.vx -= (this.vx / sp0) * dec;
          this.vy -= (this.vy / sp0) * dec;
        }
      }
    }

    const k = Math.exp(-st.drag * dt);
    this.vx *= k; this.vy *= k;

    const sp = this.speed;
    if (sp > effMax) {
      const s = effMax / sp;
      this.vx *= s; this.vy *= s;
    }

    const px = this.x, py = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Le carburant se consomme à la distance parcourue, pas au temps : rester
    // immobile ne coûte presque rien, s'éloigner coûte vraiment — et rentrer
    // coûte aussi. C'est ce qui en fait une seconde pression sur la décision
    // de continuer, opposée à celle de la soute.
    if (this.fuelMax > 0) {
      const parcouru = Math.hypot(this.x - px, this.y - py);
      this.fuel = Math.max(0,
        this.fuel - parcouru * FUEL.perUnit - FUEL.idleDrain * dt * power);
      this.stranded = this.fuel <= 0;
    }

    if (this.invuln > 0) this.invuln -= dt;
    if (this.hitFlash > 0) this.hitFlash -= dt;

    // Réacteur — traînée bien plus dense et bleutée sous nitro.
    const boosting = this.boost > 0;
    const spew = boosting ? 3 : (power > 0.15 && Math.random() < power * 0.9 ? 1 : 0);
    for (let i = 0; i < spew; i++) {
      const bx = this.x - Math.cos(this.heading) * st.r * 0.9;
      const by = this.y - Math.sin(this.heading) * st.r * 0.9;
      particles && particles.thrust(bx, by,
        -Math.cos(this.heading) * 1.6, -Math.sin(this.heading) * 1.6,
        boosting ? '#8fd4ff' : '#3399ff');
    }

    this.effMax = effMax;
  }

  takeDamage(amount, ignoreInvuln = false) {
    if (!this.alive) return 0;
    if (this.invuln > 0 && !ignoreInvuln) return 0;
    const dmg = amount * this.stats.dmgTaken;
    this.hp -= dmg;
    this.hitFlash = 0.22;
    this.invuln = 0.35;
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
    return dmg;
  }

  push(fx, fy) {
    const m = Math.max(1, this.mass);
    this.vx += fx / m;
    this.vy += fy / m;
  }
}
