// Objets récupérables : une épave (§5) + une ressource (§4).

import { DEBRIS, RESOURCES } from '../config/balance.js';
import { t } from '../config/i18n.js';
import { rand, weighted, TAU } from '../core/util.js';

/**
 * band : distance / WORLD.bandSize — plus on s'éloigne, plus le butin est riche
 *        et gros. C'est le moteur de la cupidité (§7).
 */
export function createLoot(rng, x, y, band, forceTier = -1) {
  const debris = weighted(rng, DEBRIS, (d) => {
    // Les grosses pièces de valeur apparaissent surtout loin de la station.
    const richness = Math.max(0, d.mul - 1.2);
    return d.w * (1 + richness * band * 0.9) * (d.mul > 2 ? 0.35 + band * 0.4 : 1);
  });

  const resIds = debris.res;
  const resId = weighted(rng, resIds, (id) => {
    const t = RESOURCES[id].tier;
    if (forceTier >= 0) return t >= forceTier ? 3 : 0.15;
    const gap = Math.max(0, t - band * 1.25);
    return 1 / (1 + gap * gap * 3.5);
  });
  const res = RESOURCES[resId];

  const size = rand(rng, 0.85, 1.25);
  const value = res.value * debris.mul * size * rand(rng, 0.9, 1.15);

  return {
    kind: 'loot',
    x, y,
    vx: rand(rng, -14, 14),
    vy: rand(rng, -14, 14),
    r: debris.r * size,
    mass: debris.mass * size,
    vol: Math.max(1, Math.round(debris.vol * size)),
    value: Math.round(value),
    res: resId,
    color: res.color,
    tier: res.tier,
    heat: res.heat,
    shape: debris.shape,
    debrisId: debris.id,
    // Nom résolu à la création : suffit pour les records et les messages,
    // et évite de traduire à chaque frame.
    name: t('debris.' + debris.id, null, debris.name),
    label: t('debris.' + debris.id, null, debris.name) + ' · ' + t('res.' + resId, null, res.name),
    rot: rng() * TAU,
    spin: rand(rng, -1.1, 1.1),
    beamed: 0,
    glow: 0,
  };
}

export function updateLoot(item, dt) {
  item.x += item.vx * dt;
  item.y += item.vy * dt;
  item.rot += item.spin * dt;
  if (item.beamed > 0) item.beamed -= dt;
  if (item.glow > 0) item.glow -= dt * 2;
}
