import type { World, Leader, Point } from "./types";
export const heroes: Leader[] = ["noura", "driss", "hiba"];
export const palette = ["#48ffe2", "#ffb34c", "#d6a0ff"];
export const tint = (who: Leader) => palette[heroes.indexOf(who)];
const pi = Math.PI,
  tau = pi * 2;
const X = (x: number) => 640 + 50 * x,
  Y = (y: number) => 413 + 40 * y;
const embers = Array.from(
  { length: 95 },
  (_, i) =>
    [
      Math.random() * 1280,
      Math.random() * 720,
      Math.random(),
      i % 3 === 1 ? "#79fce6" : "#ffca6b",
    ] as const,
);
type Loc = { x: number; y: number; at: number };
export function painter(canvas: HTMLCanvasElement) {
  const g = canvas.getContext("2d", { alpha: false })!;
  const bg = new Image(),
    cast = new Image();
  bg.src = "/dar-lghoula/court.webp";
  cast.src = "/dar-lghoula/cast.webp";
  const last = new Map<string, Loc>();
  function position(key: string, p: Point, time: number, follow: boolean) {
    const x = X(p.x),
      y = Y(p.y),
      old = last.get(key);
    const k =
      old && follow && Math.hypot(old.x - x, old.y - y) < 104
        ? 1 - Math.exp(-Math.max(0, time - old.at) * 24)
        : 1;
    const val = {
      x: old ? old.x + (x - old.x) * k : x,
      y: old ? old.y + (y - old.y) * k : y,
      at: time,
    };
    last.set(key, val);
    return val;
  }
  function glow(x: number, y: number, r: number, c: string, a: number) {
    const gradient = g.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, c);
    gradient.addColorStop(1, c + "00");
    g.save();
    g.globalAlpha *= a;
    g.globalCompositeOperation = "lighter";
    g.fillStyle = gradient;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
    g.restore();
  }
  function ring(x: number, y: number, r: number, c: string, l = 2, f = 1) {
    if (r <= 0) return;
    g.strokeStyle = c;
    g.lineWidth = l;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.8, 0, -pi / 2, tau * f - pi / 2);
    g.stroke();
  }
  function disc(x: number, y: number, r: number, c: string) {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.8, 0, 0, tau);
    g.fill();
  }
  function sigil(x: number, y: number, r: number, c: string, angle: number) {
    g.save();
    g.translate(x, y);
    g.scale(1, 0.8);
    g.rotate(angle);
    g.strokeStyle = c;
    g.lineWidth = 1.7;
    for (let i = 0; i < 2; i++) {
      g.rotate(pi / 4);
      g.strokeRect(-0.7 * r, -0.7 * r, 1.4 * r, 1.4 * r);
    }
    g.restore();
  }
  function sprite(
    i: number,
    x: number,
    y: number,
    s: number,
    face: number,
    opacity = 1,
  ) {
    if (!cast.naturalWidth) return;
    g.save();
    g.translate(x, y);
    g.scale(face < 0 ? -1 : 1, 1);
    g.globalAlpha *= opacity;
    g.drawImage(
      cast,
      (i % 3) * 512 + 2,
      Math.floor(i / 3) * 512 + 2,
      508,
      508,
      -s * [0.56, 0.55, 0.54, 0.5, 0.54, 0.5][i],
      -s * [0.98, 0.98, 0.98, 0.88, 0.98, 0.8][i],
      s,
      s,
    );
    g.restore();
  }
  function bar(x: number, y: number, width: number, ratio: number, c: string) {
    g.fillStyle = "#070813";
    g.fillRect(x - width / 2 - 1, y - 1, width + 2, 6);
    g.fillStyle = c;
    g.fillRect(x - width / 2, y, width * Math.max(0, ratio), 4);
  }
  function particles(
    x: number,
    y: number,
    r: number,
    p: number,
    c: string,
    n: number,
  ) {
    g.save();
    g.globalAlpha *= Math.sqrt(1 - p);
    for (let i = 0; i < n; i++) {
      const u = i * 2.399,
        v = r * (0.45 + 0.55 * Math.sin(i * 11) ** 2);
      const dx = Math.cos(u) * v,
        dy = Math.sin(u) * v * 0.8;
      g.beginPath();
      g.moveTo(x + dx * p, y + dy * p - 60 * p * (1 - p));
      g.lineTo(
        x + dx * (p - 0.11),
        y + dy * (p - 0.11) - 60 * (p - 0.11) * (1.11 - p),
      );
      g.strokeStyle = i % 3 ? c : "#fff6da";
      g.lineWidth = i % 3 ? 3 : 1.4;
      g.stroke();
    }
    g.restore();
  }
  return (w: World, time: number, slot: number, guest: boolean) => {
    const size = Math.min(
      1920,
      Math.max(
        960,
        Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)),
      ),
    );
    if (canvas.width !== size) {
      canvas.width = size;
      canvas.height = Math.round((size * 9) / 16);
    }
    g.setTransform(canvas.width / 1280, 0, 0, canvas.height / 720, 0, 0);
    g.fillStyle = "#09121a";
    g.fillRect(0, 0, 1280, 720);
    const shake = w.fx.reduce(
      (n, f) =>
        Math.max(
          n,
          ((f.kind === "hurt" && f.owner === slot
            ? 6
            : f.kind === "burst"
              ? 3
              : 0) *
            f.life) /
            f.duration,
        ),
      0,
    );
    g.save();
    g.translate(Math.sin(time * 150) * shake, Math.cos(time * 133) * shake);
    if (bg.naturalWidth) g.drawImage(bg, -6, -6, 1292, 732);
    for (const [x, y] of [
      [490, 55],
      [790, 55],
      [45, 165],
      [1235, 165],
      [22, 470],
      [1258, 470],
      [53, 315],
      [1227, 315],
    ])
      glow(
        x,
        y,
        78,
        y === 315 ? "#0bdbc2" : "#ff941c",
        0.17 + 0.046 * Math.sin(time * 8 + x),
      );
    for (const [x, y, v, c] of embers)
      disc(
        x + Math.sin(y + time) * 9,
        (y + 720 - ((time * (8 + 23 * v)) % 720)) % 720,
        1 + v,
        c + "85",
      );
    const colors = w.heroes.map((h) => tint(h.leader));
    for (const e of w.enemies)
      if (e.tell > 0) {
        const x = X(e.tx),
          y = Y(e.ty),
          r = e.radius * 50;
        disc(x, y, r, "#fe214333");
        ring(x, y, r, "#ff5366", 3);
        sigil(x, y, r, "#ff536699", time);
        ring(x, y, r * Math.min(1, e.tell / (e.boss ? 1 : 0.65)), "#ffe2bd", 2);
        g.beginPath();
        g.moveTo(X(e.x), Y(e.y));
        g.lineTo(x, y);
        g.strokeStyle = "#ff675779";
        g.stroke();
      }
    for (const s of w.shades) {
      const danger = (w.bellIn ?? 10) < 1.6,
        c = danger ? "#ff4747" : colors[s.owner],
        x = X(s.x),
        y = Y(s.y);
      if (danger) {
        ring(x, y, 120, c + "bb");
        disc(x, y, 120, c + "22");
      }
      glow(x, y - 12, 76, c, 0.28);
      disc(x, y, 31, "#030429b8");
      ring(x, y, 35, c, 4, s.life / 3);
      sigil(x, y, 30, c, time);
      g.save();
      g.globalCompositeOperation = "lighter";
      sprite(heroes.indexOf(w.heroes[s.owner].leader), x, y - 5, 77, 1, 0.4);
      g.restore();
      if (s.owner !== slot) {
        g.fillStyle = "#fff6df";
        g.font = "bold 16px sans-serif";
        g.textAlign = "center";
        g.fillText("CROSS", x, y - 82);
      }
    }
    const queue: { y: number; draw: () => void }[] = [];
    for (const e of w.enemies) {
      const { x, y } = position("m" + e.id, e, time, guest);
      const s = e.boss ? 189 : 92,
        jump = e.boss
          ? 7 + Math.sin(time * 4) * 6
          : e.tell > 0
            ? 0
            : Math.abs(Math.sin(time * 10 + e.id)) * 7;
      queue.push({
        y,
        draw: () => {
          disc(x, y, s * 0.33, "#0007139e");
          glow(x, y - 16, s * 0.54, "#fa3317", e.tell > 0 ? 0.58 : 0.21);
          if (e.flash > 0) g.globalCompositeOperation = "lighter";
          sprite(e.boss ? 4 : e.tell > 0 ? 5 : 3, x, y - jump, s, e.face);
          g.globalCompositeOperation = "source-over";
          if (e.flash > 0) glow(x, y - s * 0.4, s * 0.55, "#ffd8aa", 0.72);
          if (!e.boss) bar(x, y - 81, 38, e.hp / e.maxHp, "#ff6457");
        },
      });
    }
    w.heroes.forEach((h, i) => {
      const { x, y } = position("p" + i, h, time, guest);
      const c = colors[i],
        me = i === slot,
        s = h.down ? 74 : 118,
        b = h.moving && !h.down ? 6 * Math.abs(Math.sin(time * 11)) : 0;
      queue.push({
        y,
        draw: () => {
          disc(x, y, 36, "#020712ae");
          glow(x, y - 34, 84, c, h.down ? 0.08 : 0.21);
          ring(x, y, 34, h.down ? "#ff617d" : c, me ? 3 : 1.5);
          if (h.shield > 0) {
            glow(x, y - 50, 80, c, 0.26);
            ring(x, y - 48, 64, c + "bb", 2);
          }
          sprite(
            heroes.indexOf(h.leader),
            x,
            y - b,
            s,
            h.face,
            h.down ? 0.42 : 1,
          );
          bar(x, y - s - 8, 55, h.hp / h.maxHp, c);
          g.textAlign = "center";
          g.fillStyle = h.down ? "#ffb5b5" : me ? "#fff8dc" : c;
          g.font = "bold 16px sans-serif";
          g.fillText(h.down ? "REVIVE" : me ? "▼" : "◆", x, y - s - 15);
        },
      });
    });
    queue.sort((a, b) => a.y - b.y).forEach((d) => d.draw());
    g.globalCompositeOperation = "lighter";
    for (const f of w.fx) {
      const p = Math.max(0, Math.min(1, 1 - f.life / f.duration)),
        x = X(f.x),
        y = Y(f.y),
        r = Math.max(24, f.r * 50);
      const c =
        f.kind === "heal"
          ? "#50ffab"
          : f.kind === "hurt" || f.owner < 0
            ? "#ff402e"
            : colors[f.owner];
      g.save();
      g.globalAlpha = Math.min(1, (1 - p) * 2);
      if (f.tx !== undefined && f.ty !== undefined) {
        const tx = X(f.tx),
          ty = Y(f.ty),
          dash = f.kind === "dash",
          offset = dash ? 22 : 41;
        for (let j = 0; j < 3; j++) {
          g.beginPath();
          g.moveTo(x, y - offset);
          g.quadraticCurveTo(
            (x + tx) / 2,
            (y + ty) / 2 - offset - 28 + j * 16,
            tx,
            ty - offset,
          );
          g.lineWidth = j === 1 ? 3 : 1.6;
          g.strokeStyle = j === 1 ? c : c + "88";
          g.stroke();
        }
        glow(tx, ty - offset, 39, c, 0.65);
        particles(tx, ty - offset, 44, p, c, 9);
      } else {
        const radius = r * (1 - (1 - p) ** 3);
        ring(x, y, radius, c, 4 * (1 - p) + 1);
        glow(x, y, r, c, 0.26 * (1 - p));
        if (f.kind === "burst" || f.kind === "echo" || f.kind === "bell") {
          sigil(x, y, radius, c + "b0", p);
          ring(x, y, radius * 0.88, c + "aa", 2);
        }
        particles(x, y - 11, r * 1.2, p, c, 23);
      }
      g.restore();
    }
    g.restore();
  };
}
