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
  const magic = new Image();
  magic.src = "/dar-lghoula/magic.webp";
  function pose(
    leader: Leader,
    x: number,
    y: number,
    face: number,
    high: boolean,
  ) {
    const index = heroes.indexOf(leader);
    const left = high ? [6, 475, 1031][index] : [5, 473, 1040][index];
    const width = high ? [492, 532, 485][index] : [497, 585, 488][index];
    const height = high ? 576 : 432,
      scale = high ? 0.238 : 0.269;
    g.save();
    g.translate(x, y);
    g.scale(face, 1);
    g.beginPath();
    if (!high && index === 0) {
      g.moveTo(-80, -120);
      g.lineTo(72, -120);
      g.lineTo(72, -83);
      g.lineTo(55, -72);
      g.lineTo(55, 0);
      g.lineTo(-80, 0);
    } else g.rect(-100, -160, 200, 165);
    g.clip();
    g.drawImage(
      magic,
      left,
      high ? 436 : 0,
      width,
      height,
      -width * scale * 0.51,
      -height * scale,
      width * scale,
      height * scale,
    );
    g.restore();
  }
  function flare(x: number, y: number, size: number, angle: number, c: string) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.moveTo(0, -size * 0.12);
      g.lineTo(size * (i % 2 ? 0.65 : 1), 0);
      g.lineTo(0, size * 0.12);
      g.fillStyle = c;
      g.fill();
      g.rotate(pi / 2);
    }
    g.restore();
  }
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
            : f.kind === "impact" && f.r > 2
              ? 4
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
    for (const f of w.fx) {
      if (f.kind !== "dash" || f.tx === undefined || f.ty === undefined)
        continue;
      const h = w.heroes[f.owner];
      g.save();
      g.globalCompositeOperation = "lighter";
      for (let j = 1; j < 5; j++) {
        const k = j / 5;
        sprite(
          heroes.indexOf(h.leader),
          X(f.x + (f.tx - f.x) * k),
          Y(f.y + (f.ty - f.y) * k),
          114,
          h.face,
          (k * 0.38 * f.life) / f.duration,
        );
      }
      g.restore();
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
          sprite(
            e.boss ? 4 : e.tell > 0 ? 5 : 3,
            x - e.face * 65 * e.flash,
            y - jump - e.flash * 55,
            s,
            e.face,
          );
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
          const castFx = w.fx.find(
            (f) =>
              f.owner === i &&
              [
                "bolt",
                "surge",
                "strike",
                "dash",
                "echo",
                "bell",
                "vortex",
                "meteor",
                "ward",
              ].includes(f.kind) &&
              f.duration - f.life < 0.26,
          );
          const high =
            h.charge > 0.09 ||
            (!!castFx &&
              ["vortex", "meteor", "ward", "echo", "bell"].includes(
                castFx.kind,
              ));
          if (magic.naturalWidth && !h.down && (high || castFx)) {
            const lunge = high
              ? 0
              : Math.sin(
                  pi * Math.min(1, (castFx!.duration - castFx!.life) / 0.26),
                ) * 12;
            pose(h.leader, x + h.face * lunge, y - b, h.face, high);
            if (high) {
              const k = h.charge || 1;
              glow(x, y - b - 128, 32 + 38 * k, c, 0.57);
              sigil(x, y, 45 + 9 * k, c, time * 2);
              for (let j = 0; j < 8; j++) {
                const a = (j * pi) / 4 + time * 4;
                const r = 34 * (1 - ((time + j * 0.125) % 1));
                disc(
                  x + Math.cos(a) * r,
                  y - b - 128 + Math.sin(a) * r,
                  2.5,
                  c,
                );
              }
              if (k === 1) flare(x, y - b - 128, 29, time, "#fffde6");
            }
          } else
            sprite(
              heroes.indexOf(h.leader),
              x,
              y - b,
              s,
              h.face,
              h.down ? 0.42 : 1,
            );
          const label = y - s - (high ? 40 : 8);
          bar(x, label, 55, h.hp / h.maxHp, c);
          g.textAlign = "center";
          g.fillStyle = h.down ? "#ffb5b5" : me ? "#fff8dc" : c;
          g.font = "bold 16px sans-serif";
          g.fillText(h.down ? "REVIVE" : me ? "▼" : "◆", x, label - 7);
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
        f.kind === "ward"
          ? "#81ffce"
          : f.kind === "heal"
            ? "#50ffab"
            : f.kind === "hurt" || f.owner < 0
              ? "#ff402e"
              : colors[f.owner];
      g.save();
      g.globalAlpha = Math.min(1, (1 - p) * 2);
      if (f.kind === "vortex" || f.kind === "ward" || f.kind === "meteor") {
        const healing = f.kind === "ward",
          meteor = f.kind === "meteor";
        g.globalAlpha = Math.min(1, f.life * 3);
        ring(x, y, r, c + "a5", 2);
        glow(x, y, r, c, 0.13);
        sigil(x, y, r, c + "66", time * 0.4);
        if (meteor) {
          const beat = ((f.duration - f.life) % 0.6) / 0.6;
          const dx = x + 120 * (1 - beat),
            dy = y - 420 * (1 - beat);
          g.beginPath();
          g.moveTo(dx + 54, dy - 189);
          g.lineTo(dx, dy);
          g.lineWidth = 18;
          g.strokeStyle = "#ff7f275b";
          g.stroke();
          glow(dx, dy, 75, c, 0.67);
          disc(dx, dy, 17, "#fff0a6");
          flare(dx, dy, 35, time, "#fff5a9");
        } else
          for (let j = 0; j < 6; j++) {
            const a = (j * pi) / 3 + time * (healing ? 1.5 : -3.4);
            if (healing) {
              const px = x + Math.cos(a) * r * 0.83,
                py = y + Math.sin(a) * r * 0.66;
              flare(px, py, 17, 0, c);
              glow(px, py, 36, c, 0.41);
            } else {
              g.beginPath();
              for (let k = 0; k <= 20; k++) {
                const u = k / 20,
                  rho = r * u,
                  theta = a + 2.7 * u;
                g.lineTo(
                  x + Math.cos(theta) * rho,
                  y + Math.sin(theta) * rho * 0.76 - 40 * (1 - u),
                );
              }
              g.lineWidth = j % 2 ? 2 : 5;
              g.strokeStyle = j % 2 ? "#cfffff" : c + "9c";
              g.stroke();
            }
          }
      } else if (f.kind === "bolt" || f.kind === "surge") {
        const strong = f.kind === "surge",
          tx = X(f.tx!),
          ty = Y(f.ty!) - 36;
        const style = w.heroes[f.owner].leader;
        const px = x + Math.sign(tx - x) * 45,
          py = y - 81;
        const radius = strong ? 16 : 9;
        const u = Math.min(1, p * 3),
          cx = px + (tx - px) * u,
          cy = py + (ty - py) * u - 45 * Math.sin(pi * u);
        g.globalAlpha = (1 - p) ** 2;
        g.lineCap = "round";
        for (let j = 0; j < 3; j++) {
          g.beginPath();
          for (let k = 0; k <= 22; k++) {
            const v = (k * u) / 22;
            g.lineTo(
              px + (tx - px) * v,
              py + (ty - py) * v - (45 + j * 11) * Math.sin(pi * v),
            );
          }
          g.strokeStyle = j === 0 ? "#ffffff" : c;
          g.lineWidth = j === 1 ? radius * 0.8 : 3;
          g.stroke();
        }
        for (let j = 0; j < 9; j++) {
          const v = Math.max(0, u - j * 0.038),
            a = 1 - j / 10;
          const ox = px + (tx - px) * v,
            oy = py + (ty - py) * v - 45 * Math.sin(pi * v);
          if (style === "driss") {
            disc(
              ox + Math.sin(j * 11) * 9,
              oy + Math.cos(j * 7) * 10,
              radius * a,
              j % 2 ? "#ff6119" : "#ffa426",
            );
          } else if (style === "hiba") {
            if (j % 3 === 0) ring(ox, oy, radius * (2 - a), c, 3);
          } else {
            const arc = Math.sin(j * 0.85 + time * 12) * radius;
            disc(ox + arc, oy - arc, radius * a * 0.47, "#8afff4");
            disc(ox - arc, oy + arc, radius * a * 0.47, c);
          }
        }
        glow(cx, cy, radius * 4, c, 0.85);
        disc(cx, cy, radius, c);
        flare(cx, cy, radius * 2, time, "#ffffff");
      } else if (f.kind === "impact") {
        glow(x, y - 40, r * 0.5 + 30, c, 0.56 * (1 - p));
        flare(x, y - 42, (1 - p) * Math.min(100, r + 26), p * 1.6, "#fff6dd");
        particles(x, y - 35, r * 0.78 + 35, p, c, 19);
        if (r > 70) {
          ring(x, y, r * (1 - (1 - p) ** 3), c, 7 * (1 - p));
          for (let j = 0; j < 9; j++) {
            const a = (tau * j) / 9,
              d = r * p;
            flare(
              x + Math.cos(a) * d,
              y + Math.sin(a) * d * 0.8,
              17 * (1 - p),
              a,
              c,
            );
          }
        }
        if (f.amount) {
          g.globalCompositeOperation = "source-over";
          g.font = "900 " + (r > 70 ? 33 : 24) + "px system-ui";
          g.textAlign = "center";
          g.lineWidth = 4;
          g.strokeStyle = "#12111c";
          g.fillStyle = r > 70 ? "#ffde85" : "#fff5db";
          const dx = x + Math.sin(f.id) * 24,
            dy = y - 94 - 62 * p;
          g.strokeText(String(f.amount), dx, dy);
          g.fillText(String(f.amount), dx, dy);
        }
      } else if (f.tx !== undefined && f.ty !== undefined) {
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
          if (f.owner >= 0) {
            const style = w.heroes[f.owner].leader;
            for (let j = 0; j < 10; j++) {
              const a = (tau * j) / 10 + p;
              const px = x + radius * Math.cos(a) * 0.86,
                py = y + radius * Math.sin(a) * 0.67;
              if (style === "driss") {
                const d = Math.sin(p * pi) * (56 + 18 * Math.cos(j * 17));
                const grad = g.createLinearGradient(px, py, px, py - d);
                grad.addColorStop(0, "#ffd253");
                grad.addColorStop(1, "#ff350400");
                g.fillStyle = grad;
                g.beginPath();
                g.moveTo(px - 15, py);
                g.quadraticCurveTo(px + 7, py - d * 0.45, px - 8, py - d);
                g.quadraticCurveTo(px + 14, py - d * 0.5, px + 15, py);
                g.fill();
              } else flare(px, py, 18 * (1 - p), a, c);
            }
            if (style === "hiba")
              for (let j = 1; j <= 3; j++)
                ring(x, y, radius * (1 - j * 0.17), c + "ad", 3);
          }
        }
        particles(x, y - 11, r * 1.2, p, c, 23);
      }
      g.restore();
    }
    g.restore();
  };
}
