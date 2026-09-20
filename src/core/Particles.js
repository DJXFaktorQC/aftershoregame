// Particules + textes flottants. Pool simple, capé pour rester fluide sur mobile (§48).

import { TAU, rand } from './util.js';

const MAX = 420;
const R = Math.random;

export class Particles {
  constructor() {
    this.items = [];
    this.texts = [];
  }

  clear() { this.items.length = 0; this.texts.length = 0; }

  _push(p) {
    if (this.items.length >= MAX) this.items.shift();
    this.items.push(p);
  }

  spark(x, y, color, count = 8, speed = 180, life = 0.5, size = 2) {
    for (let i = 0; i < count; i++) {
      const a = R() * TAU;
      const s = speed * (0.35 + R() * 0.9);
      this._push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: life * (0.6 + R() * 0.7), max: life, color,
        size: size * (0.6 + R()), drag: 1.9, kind: 'dot',
      });
    }
  }

  thrust(x, y, dx, dy, color) {
    const a = Math.atan2(dy, dx) + rand(R, -0.35, 0.35);
    const s = 90 + R() * 110;
    this._push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
      life: 0.28, max: 0.28, color, size: 2.4, drag: 3.2, kind: 'dot',
    });
  }

  ring(x, y, color, r = 40, life = 0.45, width = 3) {
    this._push({ x, y, vx: 0, vy: 0, life, max: life, color, size: r, drag: 0, kind: 'ring', width });
  }

  debrisBurst(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const a = R() * TAU;
      const s = 60 + R() * 260;
      this._push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.7 + R() * 0.6, max: 1.3, color,
        size: 1.5 + R() * 3, drag: 1.1, kind: 'shard',
        rot: R() * TAU, spin: rand(R, -8, 8),
      });
    }
  }

  text(x, y, str, color, size = 15, life = 1.1, vy = -46) {
    if (this.texts.length > 40) this.texts.shift();
    this.texts.push({ x, y, str, color, size, life, max: life, vy });
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) { this.items.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy *= k;
      }
      if (p.spin) p.rot += p.spin * dt;
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) { this.texts.splice(i, 1); continue; }
      t.y += t.vy * dt;
      t.vy *= Math.exp(-2.4 * dt);
    }
  }
}
