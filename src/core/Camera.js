import { damp, clamp } from './util.js';

export class Camera {
  constructor() {
    this.x = 0; this.y = 0;
    this.shake = 0;
    this.zoom = 1;
    this.offX = 0; this.offY = 0;
  }

  snap(x, y) { this.x = x; this.y = y; }

  follow(t, dt) {
    // Léger « lookahead » dans le sens du déplacement.
    const tx = t.x + t.vx * 0.32;
    const ty = t.y + t.vy * 0.32;
    this.x = damp(this.x, tx, 5.5, dt);
    this.y = damp(this.y, ty, 5.5, dt);
    this.shake = Math.max(0, this.shake - dt * (2.2 + this.shake * 2.5));
    const s = this.shake;
    this.offX = (Math.random() * 2 - 1) * s;
    this.offY = (Math.random() * 2 - 1) * s;
  }

  addShake(v) { this.shake = clamp(this.shake + v, 0, 26); }

  apply(ctx, view) {
    ctx.translate(view.w / 2 + this.offX, view.h / 2 + this.offY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.x, -this.y);
  }

  toScreen(wx, wy, view) {
    return {
      x: (wx - this.x) * this.zoom + view.w / 2 + this.offX,
      y: (wy - this.y) * this.zoom + view.h / 2 + this.offY,
    };
  }
}
