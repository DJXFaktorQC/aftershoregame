#### HTML

<canvas id="aftershoreJoystick"></canvas>

<script>
class AftershoreJoystick {
    constructor(canvas, options = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");

        this.size = options.size || 330;
        this.maxRadius = this.size * 0.27;
        this.deadZone = options.deadZone ?? 0.08;

        this.x = 0;
        this.y = 0;
        this.targetX = 0;
        this.targetY = 0;

        this.active = false;
        this.pointerId = null;

        this.value = { x: 0, y: 0 };
        this.onMove = options.onMove || (() => {});
        this.onRelease = options.onRelease || (() => {});

        this.time = 0;

        this.setupCanvas();
        this.bindEvents();
        this.loop();
    }

    setupCanvas() {
        const dpr = window.devicePixelRatio || 1;

        this.canvas.style.width = `${this.size}px`;
        this.canvas.style.height = `${this.size}px`;

        this.canvas.width = this.size * dpr;
        this.canvas.height = this.size * dpr;

        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        this.canvas.style.touchAction = "none";
        this.canvas.style.userSelect = "none";
    }

    bindEvents() {
        this.canvas.addEventListener("pointerdown", e => {
            this.active = true;
            this.pointerId = e.pointerId;

            this.canvas.setPointerCapture(e.pointerId);
            this.updatePointer(e);
        });

        this.canvas.addEventListener("pointermove", e => {
            if (!this.active || e.pointerId !== this.pointerId) return;
            this.updatePointer(e);
        });

        const release = e => {
            if (e.pointerId !== this.pointerId) return;

            this.active = false;
            this.pointerId = null;

            this.targetX = 0;
            this.targetY = 0;

            this.value.x = 0;
            this.value.y = 0;

            this.onRelease();
            this.onMove(0, 0);
        };

        this.canvas.addEventListener("pointerup", release);
        this.canvas.addEventListener("pointercancel", release);
    }

    updatePointer(e) {
        const rect = this.canvas.getBoundingClientRect();

        const cx = rect.width / 2;
        const cy = rect.height / 2;

        let dx = e.clientX - rect.left - cx;
        let dy = e.clientY - rect.top - cy;

        const distance = Math.hypot(dx, dy);

        if (distance > this.maxRadius) {
            const scale = this.maxRadius / distance;
            dx *= scale;
            dy *= scale;
        }

        this.targetX = dx;
        this.targetY = dy;

        let nx = dx / this.maxRadius;
        let ny = dy / this.maxRadius;

        if (Math.hypot(nx, ny) < this.deadZone) {
            nx = 0;
            ny = 0;
        }

        this.value.x = nx;
        this.value.y = ny;

        this.onMove(nx, ny);
    }

    circle(x, y, radius, stroke, width = 2, glow = 0) {
        const c = this.ctx;

        c.save();

        c.beginPath();
        c.arc(x, y, radius, 0, Math.PI * 2);

        c.strokeStyle = stroke;
        c.lineWidth = width;

        if (glow) {
            c.shadowColor = stroke;
            c.shadowBlur = glow;
        }

        c.stroke();
        c.restore();
    }

    drawSegmentRing(cx, cy, radius) {
        const c = this.ctx;
        const segments = 12;

        for (let i = 0; i < segments; i++) {
            const a1 = (i / segments) * Math.PI * 2 + 0.035;
            const a2 = ((i + 1) / segments) * Math.PI * 2 - 0.035;

            const cardinal =
                i === 0 ||
                i === 3 ||
                i === 6 ||
                i === 9;

            c.save();

            c.beginPath();
            c.arc(cx, cy, radius, a1, a2);

            c.lineWidth = cardinal ? 7 : 4;
            c.strokeStyle = cardinal
                ? "#ffcc00"
                : "rgba(180,215,255,.7)";

            if (cardinal) {
                c.shadowColor = "#ffcc00";
                c.shadowBlur = 8;
            }

            c.stroke();
            c.restore();
        }
    }

    drawTicks(cx, cy, radius) {
        const c = this.ctx;

        for (let i = 0; i < 64; i++) {
            const a = i / 64 * Math.PI * 2;

            const longTick = i % 8 === 0;

            const inner = radius - (longTick ? 9 : 5);
            const outer = radius;

            c.beginPath();

            c.moveTo(
                cx + Math.cos(a) * inner,
                cy + Math.sin(a) * inner
            );

            c.lineTo(
                cx + Math.cos(a) * outer,
                cy + Math.sin(a) * outer
            );

            c.strokeStyle = longTick
                ? "rgba(73,232,255,.85)"
                : "rgba(73,232,255,.28)";

            c.lineWidth = longTick ? 2 : 1;
            c.stroke();
        }
    }

    drawArrow(cx, cy, angle, active) {
        const c = this.ctx;

        const distance = this.size * 0.285;

        const x = cx + Math.cos(angle) * distance;
        const y = cy + Math.sin(angle) * distance;

        c.save();
        c.translate(x, y);
        c.rotate(angle + Math.PI / 2);

        const glow = active ? "#bffaff" : "#49e8ff";

        c.beginPath();
        c.moveTo(0, -11);
        c.lineTo(12, 8);
        c.lineTo(5, 8);
        c.lineTo(0, 2);
        c.lineTo(-5, 8);
        c.lineTo(-12, 8);
        c.closePath();

        c.strokeStyle = glow;
        c.lineWidth = active ? 3 : 2;

        c.fillStyle = active
            ? "rgba(73,232,255,.75)"
            : "rgba(73,232,255,.18)";

        c.shadowColor = "#49e8ff";
        c.shadowBlur = active ? 18 : 7;

        c.fill();
        c.stroke();

        c.restore();
    }

    drawThumb(cx, cy) {
        const c = this.ctx;

        const x = cx + this.x;
        const y = cy + this.y;

        const radius = this.size * 0.14;

        c.save();

        // Shadow beneath thumb
        const shadow = c.createRadialGradient(
            x,
            y,
            radius * 0.4,
            x,
            y,
            radius * 1.35
        );

        shadow.addColorStop(0, "rgba(0,120,255,.35)");
        shadow.addColorStop(1, "rgba(0,120,255,0)");

        c.fillStyle = shadow;
        c.beginPath();
        c.arc(x, y, radius * 1.45, 0, Math.PI * 2);
        c.fill();

        // Outer thumb rim
        const rim = c.createLinearGradient(
            x - radius,
            y - radius,
            x + radius,
            y + radius
        );

        rim.addColorStop(0, "#182b42");
        rim.addColorStop(.35, "#49e8ff");
        rim.addColorStop(.5, "#103858");
        rim.addColorStop(.75, "#49e8ff");
        rim.addColorStop(1, "#071421");

        c.beginPath();
        c.arc(x, y, radius, 0, Math.PI * 2);

        c.fillStyle = rim;
        c.shadowColor = "#00bfff";
        c.shadowBlur = this.active ? 22 : 10;
        c.fill();

        // Main rubber center
        const rubber = c.createRadialGradient(
            x - radius * .3,
            y - radius * .35,
            radius * .1,
            x,
            y,
            radius
        );

        rubber.addColorStop(0, "#37485c");
        rubber.addColorStop(.42, "#182331");
        rubber.addColorStop(1, "#070c13");

        c.beginPath();
        c.arc(x, y, radius * .78, 0, Math.PI * 2);
        c.fillStyle = rubber;
        c.fill();

        // Inner cyan ring
        c.beginPath();
        c.arc(x, y, radius * .81, 0, Math.PI * 2);

        c.strokeStyle = "#49e8ff";
        c.lineWidth = 2;

        c.shadowColor = "#49e8ff";
        c.shadowBlur = 12;

        c.stroke();

        // Highlight
        c.beginPath();
        c.arc(
            x - radius * .17,
            y - radius * .2,
            radius * .45,
            Math.PI * 1.05,
            Math.PI * 1.65
        );

        c.strokeStyle = "rgba(255,255,255,.18)";
        c.lineWidth = 2;
        c.stroke();

        c.restore();
    }

    draw() {
        const c = this.ctx;

        c.clearRect(0, 0, this.size, this.size);

        const cx = this.size / 2;
        const cy = this.size / 2;

        const pulse =
            0.5 + Math.sin(this.time * 0.0025) * 0.5;

        /*
         * OUTER ENERGY HALO
         */
        this.circle(
            cx,
            cy,
            this.size * .46,
            `rgba(73,232,255,${0.25 + pulse * .15})`,
            2,
            12
        );

        /*
         * OUTER HUD RING
         */
        this.circle(
            cx,
            cy,
            this.size * .42,
            "#00aef3",
            2,
            8
        );

        this.circle(
            cx,
            cy,
            this.size * .39,
            "rgba(73,232,255,.25)",
            1
        );

        /*
         * METAL SEGMENTS
         */
        this.drawSegmentRing(
            cx,
            cy,
            this.size * .355
        );

        /*
         * TICKS
         */
        this.drawTicks(
            cx,
            cy,
            this.size * .31
        );

        /*
         * INNER CONTROL FIELD
         */
        const inner = c.createRadialGradient(
            cx,
            cy,
            0,
            cx,
            cy,
            this.size * .30
        );

        inner.addColorStop(0, "rgba(20,40,65,.7)");
        inner.addColorStop(.75, "rgba(4,16,31,.5)");
        inner.addColorStop(1, "rgba(0,0,0,.15)");

        c.beginPath();
        c.arc(
            cx,
            cy,
            this.size * .29,
            0,
            Math.PI * 2
        );

        c.fillStyle = inner;
        c.fill();

        /*
         * DIRECTION ARROWS
         */
        const threshold = .25;

        this.drawArrow(
            cx,
            cy,
            -Math.PI / 2,
            this.value.y < -threshold
        );

        this.drawArrow(
            cx,
            cy,
            0,
            this.value.x > threshold
        );

        this.drawArrow(
            cx,
            cy,
            Math.PI / 2,
            this.value.y > threshold
        );

        this.drawArrow(
            cx,
            cy,
            Math.PI,
            this.value.x < -threshold
        );

        /*
         * MOVE THUMB SMOOTHLY
         */
        this.x += (this.targetX - this.x) * .22;
        this.y += (this.targetY - this.y) * .22;

        this.drawThumb(cx, cy);
    }

    loop(t = 0) {
        this.time = t;
        this.draw();

        requestAnimationFrame(
            time => this.loop(time)
        );
    }
}


/* ======================================================
   INITIALISATION
   ====================================================== */

const canvas =
    document.getElementById("aftershoreJoystick");

const joystick = new AftershoreJoystick(canvas, {
    size: 330,

    onMove(x, y) {

        /*
         * x = -1 gauche / +1 droite
         * y = -1 haut   / +1 bas
         *
         * Exemple AFTERSHORE :
         */

        player.inputX = x;
        player.inputY = y;
    },

    onRelease() {
        player.inputX = 0;
        player.inputY = 0;
    }
});
</script>


#### CSS

#aftershoreJoystick {
    position: absolute;

    left: 8px;
    bottom: 20px;

    width: 330px;
    height: 330px;

    z-index: 100;

    touch-action: none;
}