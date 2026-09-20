// Dangers : astéroïdes, mines, drones charognards (§6, §36).

import { ASTEROID, MINE, DRONE } from '../config/balance.js';
import { rand, randInt, TAU, clamp } from '../core/util.js';

export function createAsteroid(rng, x, y, band) {
  const r = rand(rng, ASTEROID.minR, ASTEROID.maxR * (0.7 + band * 0.15));
  const a = rng() * TAU;
  const sp = rand(rng, ASTEROID.speed[0], ASTEROID.speed[1] * (1 + band * 0.25));
  const sides = randInt(rng, 7, 10);
  const pts = [];
  for (let i = 0; i < sides; i++) pts.push(rand(rng, 0.72, 1.15));
  return {
    kind: 'asteroid',
    x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
    r, mass: r * ASTEROID.massFactor,
    rot: rng() * TAU, spin: rand(rng, -0.7, 0.7),
    pts, hitFlash: 0,
  };
}

export function createMine(rng, x, y) {
  const a = rng() * TAU;
  const sp = rand(rng, MINE.drift[0], MINE.drift[1]);
  return {
    kind: 'mine',
    x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
    r: MINE.r, mass: 2.5,
    rot: rng() * TAU, spin: rand(rng, -1.4, 1.4),
    blink: 0, beamed: 0, armed: 0.6,
  };
}

export function createDrone(rng, x, y) {
  return {
    kind: 'drone',
    x, y, vx: 0, vy: 0,
    r: DRONE.r, mass: 6,
    hp: DRONE.hp,
    heading: rng() * TAU,
    state: 'patrol',
    patrolAngle: rng() * TAU,
    patrolTimer: rand(rng, 1.5, 4),
    cooldown: rand(rng, 0.4, DRONE.fireRate),
    chaseTime: 0,
    rest: 0,
    strafe: rng() < 0.5 ? -1 : 1,
    alertPulse: 0,
    hitFlash: 0,
  };
}

export function createBullet(x, y, vx, vy) {
  return { kind: 'bullet', x, y, vx, vy, life: 3.2, r: 3 };
}

// ---------------------------------------------------------------------------

export function updateAsteroid(a, dt) {
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  a.rot += a.spin * dt;
  if (a.hitFlash > 0) a.hitFlash -= dt;
}

export function updateMine(m, dt) {
  m.x += m.vx * dt;
  m.y += m.vy * dt;
  m.rot += m.spin * dt;
  m.blink += dt;
  if (m.armed > 0) m.armed -= dt;
  if (m.beamed > 0) m.beamed -= dt;
}

/**
 * IA volontairement minimale (§36) : patrouille, détecte, approche, tire,
 * abandonne si le joueur s'éloigne.
 */
export function updateDrone(d, dt, env) {
  const { player, cargoValue, bullets, audio, rng, heat, safeZone } = env;
  const dx = player.x - d.x, dy = player.y - d.y;
  const dist = Math.hypot(dx, dy) || 1;
  const fromStation = Math.hypot(d.x, d.y);

  // Plus le cargo vaut cher, plus le drone te repère de loin (§6.4).
  const detect = (DRONE.detectBase + cargoValue * DRONE.detectPerValue) * heat;
  if (d.rest > 0) d.rest -= dt;

  // Sanctuaire : les drones n'entrent pas dans la zone de la station.
  const inSanctuary = fromStation < safeZone;
  if (inSanctuary) {
    d.state = 'patrol';
    d.chaseTime = 0;
    d.rest = Math.max(d.rest, 2);
    const away = fromStation || 1;
    d.vx += (d.x / away) * DRONE.accel * 0.9 * dt;
    d.vy += (d.y / away) * DRONE.accel * 0.9 * dt;
  } else if (d.state === 'patrol') {
    d.patrolTimer -= dt;
    if (d.patrolTimer <= 0) {
      d.patrolAngle = rng() * TAU;
      d.patrolTimer = rand(rng, 1.6, 4.2);
    }
    d.vx += Math.cos(d.patrolAngle) * DRONE.accel * 0.28 * dt;
    d.vy += Math.sin(d.patrolAngle) * DRONE.accel * 0.28 * dt;
    if (dist < detect && d.rest <= 0) {
      d.state = 'chase';
      d.chaseTime = 0;
      d.alertPulse = 1;
      if (audio) audio.alarm();
    }
  } else if (d.state === 'chase') {
    d.chaseTime += dt;
    // Il tient sa distance au lieu de foncer dedans.
    const err = clamp((dist - DRONE.standoff) / 120, -1, 1);
    d.vx += (dx / dist) * DRONE.accel * err * dt;
    d.vy += (dy / dist) * DRONE.accel * err * dt;
    // Dérive latérale : rend le tir moins mécanique et l'esquive lisible.
    d.vx += (-dy / dist) * DRONE.accel * 0.32 * d.strafe * dt;
    d.vy += (dx / dist) * DRONE.accel * 0.32 * d.strafe * dt;

    d.cooldown -= dt;
    if (d.cooldown <= 0 && dist < DRONE.fireRange) {
      d.cooldown = DRONE.fireRate * rand(rng, 0.85, 1.2);
      const sp = DRONE.bulletSpeed;
      const lead = dist / sp;
      const tx = player.x + player.vx * lead - d.x;
      const ty = player.y + player.vy * lead - d.y;
      let ang = Math.atan2(ty, tx) + rand(rng, -DRONE.spread, DRONE.spread);
      bullets.push(createBullet(
        d.x + Math.cos(ang) * d.r, d.y + Math.sin(ang) * d.r,
        Math.cos(ang) * sp, Math.sin(ang) * sp));
      if (audio) audio.shoot();
    }
    // On peut le semer : par la distance, ou en tenant assez longtemps.
    if (dist > DRONE.giveUp || d.chaseTime > DRONE.chaseMax) {
      d.state = 'patrol';
      d.rest = DRONE.restTime;
      d.chaseTime = 0;
    }
  }

  const k = Math.exp(-1.7 * dt);
  d.vx *= k; d.vy *= k;
  const sp = Math.hypot(d.vx, d.vy);
  const max = d.state === 'chase' ? DRONE.speed : DRONE.speed * 0.42;
  if (sp > max) { d.vx *= max / sp; d.vy *= max / sp; }

  d.x += d.vx * dt;
  d.y += d.vy * dt;
  d.heading = Math.atan2(dy, dx);
  if (d.alertPulse > 0) d.alertPulse -= dt * 1.4;
  if (d.hitFlash > 0) d.hitFlash -= dt;
  d.detectRadius = detect;
}

export function updateBullet(b, dt) {
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.life -= dt;
}

export const asteroidDamage = (relSpeed, a) =>
  Math.max(0, (relSpeed - ASTEROID.dmgThreshold)) * ASTEROID.dmgPerSpeed * clamp(a.r / 26, 0.5, 2.2);
