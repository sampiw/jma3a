import { BALL, H, R, W, GOAL, CORNER, leftPost, teamOf, type Team, type Point, type Film, type Shot } from "@/games/derb-kick/physics";

type Pen = CanvasRenderingContext2D;
const tau = Math.PI * 2;
export const padX = 20, padY = 34;
export const width = W + padX * 2, height = H + padY * 2;
const gold = "#ffdd4f";
const colors = ["#ff5245", "#48cbff"];

function circle(c: Pen, x: number, y: number, r: number, color?: string | CanvasGradient) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (color) { c.fillStyle = color; c.fill(); }
  else c.stroke();
}
function poly(c: Pen, points: number[], color: string) {
  c.beginPath();
  for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
function line(c: Pen, x: number, y: number, u: number, v: number) {
  c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke();
}

function goalEnd(c: Pen, team: Team) {
  c.save();
  c.translate(W / 2, 0);
  const g = GOAL / 2;
  // Painted lines, D and corner arcs
  c.lineWidth = 1.7;
  c.strokeStyle = "#c2fff2ba";
  c.strokeRect(-106, 0, 212, 89);
  c.strokeRect(-73, 0, 146, 43);
  c.beginPath(); c.arc(0, 57, 48, .73, Math.PI - .73); c.stroke();
  circle(c, 0, 62, 2.7, "#dcffe9d0");
  for (const side of [-1, 1]) {
    c.save(); c.scale(-side,1); c.translate(-W/2,0);
    c.beginPath(); c.moveTo(0,0); c.lineTo(CORNER,0);
    c.arc(CORNER,CORNER,CORNER,-Math.PI/2,-Math.PI,true);
    c.fillStyle = "#092336"; c.fill();
    c.beginPath(); c.arc(CORNER,CORNER,CORNER,-Math.PI/2,-Math.PI,true);
    c.strokeStyle = "#fbde6b"; c.lineWidth = 3; c.stroke(); c.restore();
  }
  // Recessed net and enamel rails
  c.fillStyle = "#081e2d";
  c.fillRect(-g, -28, GOAL, 28);
  c.fillStyle = colors[team] + "40";
  c.fillRect(-g, -27, GOAL, 26);
  c.strokeStyle = "#dafbff80";
  c.lineWidth = .8;
  for (let x = -g; x <= g; x += 7.4) line(c, x, 0, x * .96, -26);
  for (let y = -4; y >= -26; y -= 5) line(c, -g, y, g, y);
  c.lineWidth = 3;
  c.strokeStyle = colors[team];
  c.strokeRect(-g, -27, GOAL, 27);
  for (const sign of [-1, 1]) {
    c.save(); c.scale(sign, 1);
    c.fillStyle = "#10293c"; c.fillRect(g, -12, 116, 12);
    c.fillStyle = colors[team]; c.fillRect(g, -4, 116, 4);
    for (let x = 85; x < 177; x += 11) poly(c, [x, -10, x+5, -10, x+2, -6, x-3, -6], "#dff9f574");
    c.strokeStyle = "#fffbe5"; c.lineWidth = 4; line(c, g, 1, g, -25);
    circle(c, g, 0, 3.4, "#fffef8");
    c.restore();
  }
  c.restore();
}

function rail(c: Pen) {
  c.fillStyle = "#10283a"; c.fillRect(-12, -11, 12, H + 22);
  c.fillStyle = "#8baab6"; c.fillRect(-3, 0, 3, H);
  c.fillStyle = "#f7fff0"; c.fillRect(-1, 0, 1, H);
  for (let j = 0; j < 12; j++) {
    c.fillStyle = j % 2 ? "#123855" : "#276475";
    c.fillRect(-11, 2 + j * 44.5, 7, 41);
    c.fillStyle = j < 6 ? colors[1] : colors[0];
    c.fillRect(-11, 8 + j * 44.5, 2, 28);
  }
  c.save(); c.translate(-5, H / 2); c.rotate(-Math.PI / 2);
  c.fillStyle = "#ffdb56"; c.fillRect(-39, -7, 78, 10);
  c.fillStyle = "#0d2234"; c.font = "900 8px Arial"; c.textAlign = "center";
  c.fillText("★  J M A 3 A  ★", 0, .5);
  c.restore();
}

function turf(c: Pen) {
  c.fillStyle = "#092336";
  c.fillRect(-13, -13, W + 26, H + 29);
  const field = c.createLinearGradient(0, 0, W * .65, H);
  field.addColorStop(0, "#297e68"); field.addColorStop(.36, "#238e69");
  field.addColorStop(1, "#10695f");
  c.fillStyle = field; c.fillRect(0, 0, W, H);
  c.fillStyle = "#dafa6b15";
  for (let i = 0; i < 12; i += 2) c.fillRect(0, i * H / 12, W, H / 12);
  let seed = 412;
  function random() { seed = seed * 16807 % 2147483647; return seed / 2147483647; }
  for (let i = 0; i < 38000; i++) {
    c.fillStyle = i % 2 ? "#001c2d20" : "#d1ffc91c";
    c.fillRect(random() * W, random() * H, random() * 1.55, random() * 2.65);
  }
  // Octagonal midfield tile
  c.save(); c.translate(W / 2, H / 2);
  for (let i = 0; i < 8; i++) {
    poly(c, [0,0, -14, -31, 0,-49, 14,-31], "#b8ffcb26");
    poly(c, [0,-16, -8,-31, 0,-41, 8,-31], "#05393448");
    c.rotate(tau / 8);
  }
  c.restore();
  c.strokeStyle = "#d8ffe6ae"; c.lineWidth = 1.8;
  line(c, 0, H / 2, W, H / 2);
  circle(c, W / 2, H / 2, 57);
  circle(c, W / 2, H / 2, 3, "#f7fff1");
  c.strokeRect(0, 0, W, H);
  // Sunset lighting and shadows of the rooftop fence
  c.save();
  c.beginPath(); c.rect(0, 0, W, H); c.clip();
  const sun = c.createRadialGradient(0, 100, 6, 0, 100, 390);
  sun.addColorStop(0, "#ffd7694d"); sun.addColorStop(.63, "#ffda6600"); sun.addColorStop(1, "#03193833");
  c.fillStyle = sun; c.fillRect(0, 0, W, H);
  c.strokeStyle = "#051b342b"; c.lineWidth = 1.3;
  for (let x = -60; x < W + 60; x += 8) {
    line(c, x, 0, x + 34, 27); line(c, x, 0, x - 9, 27);
  }
  c.lineWidth = 4; line(c, 0, 27, W, 27);
  for (let x = 0; x < W; x += 90) line(c, x, 0, x + 34, 27);
  for (const corner of [0,1]) {
    c.save();
    if (corner) { c.translate(W,H); c.rotate(Math.PI); }
    c.translate(-13, 17); c.rotate(-.32);
    c.fillStyle = "#04243838";
    for (let n = 0; n < 6; n++) {
      c.rotate(.35);
      const len = random() * 65 + 48;
      c.beginPath(); c.moveTo(0,0);
      c.quadraticCurveTo(len*.57,-15,len,6);
      for (let i = 12; i > 0; i--) {
        const x = i / 13, y = Math.sin(x * Math.PI);
        c.lineTo(x*len + 7, 6 + y * 9); c.lineTo(x*len - 4, 6 - y * 8);
      }
      c.fill();
    }
    c.restore();
  }
  for (let i = 0; i < 16; i++) {
    c.strokeStyle = "#00162612"; c.lineWidth = 2;
    c.strokeRect(i, i, W - 2*i, H - 2*i);
  }
  c.restore();
  rail(c); goalEnd(c, 1);
  c.save(); c.translate(W, H); c.rotate(Math.PI);
  rail(c); goalEnd(c, 0);
  c.restore();
}

function disc(c: Pen, index: number) {
  const blue = teamOf(index) === 1;
  const color = blue ? "#007cf5" : "#ff332c";
  const light = blue ? "#70edff" : "#ff9b53";
  const dark = blue ? "#142e85" : "#920f2f";
  circle(c, 0, 2.2, R+1.3, "#071925");
  circle(c, 0, 1.8, R+.4, dark);
  circle(c, 0, -.7, R, "#fff6dc");
  circle(c, 0, -.7, R-1.7, dark);
  const g = c.createLinearGradient(-8, -18, 7, 18);
  g.addColorStop(0, light); g.addColorStop(.36,color); g.addColorStop(1,dark);
  circle(c, 0, -.7, R-3, g);
  c.save();
  c.beginPath(); c.arc(0, -.7, R-3, 0,tau); c.clip();
  for (const sign of [-1,1]) {
    c.save(); c.scale(sign,1);
    poly(c, [6,-18, 19,-5, 19,1, 3,-15], "#fff6dbb0");
    poly(c, [12,-19, 20,-11, 20,-8, 9,-19], dark);
    c.restore();
  }
  c.restore();
  c.textAlign = "center"; c.font = "900 17px Arial";
  c.fillStyle = dark;
  const label = ["10","7","9","1"][(index-1)%4];
  c.fillText(label, 0, 6.2);
  c.fillStyle = "#fffcf3"; c.fillText(label, 0, 5);
  c.strokeStyle = light; c.lineWidth = 1.8; line(c, -5, 10, 5, 10);
}

function football(c: Pen) {
  const g = c.createRadialGradient(-4, -5, 2, 0, 0, BALL);
  g.addColorStop(0, "#fff"); g.addColorStop(.6, "#fffbe2"); g.addColorStop(1, "#98b4c3");
  circle(c, 0, 0, BALL+.7,"#13293a"); circle(c,0,0,BALL,g);
  c.save();
  for (let i = 0; i < 5; i++) {
    c.strokeStyle = "#6a7a80"; c.lineWidth = .75;
    line(c, 0, -4, 0, -10);
    poly(c, [0,-8.2, -3.3,-10, -2,-11.9, 2,-11.9, 3.3,-10], "#0a1521");
    c.rotate(tau / 5);
  }
  poly(c, [0,-4.8,4.5,-1.5,2.8,4,-2.8,4,-4.5,-1.5], "#122137");
  c.restore();
}

export interface Aim {
  shot: Shot;
  preview?: Film;
}
export interface Scene {
  board: Point[];
  active: Team | null;
  aim?: Aim;
  selected?: number;
  film?: Film;
  frame: number;
  boosted: boolean;
  tutorial: boolean;
  now: number;
  flip: boolean;
}

function guide(c: Pen, { shot, preview }: Aim, now: number) {
  if (!preview) return;
  const { frames, impacts } = preview;
  const p = frames[0][shot.piece];
  const power = Math.hypot(shot.x, shot.y);
  const angle = Math.atan2(shot.y, shot.x);
  const tip = shot.turbo ? "#ff9933" : gold;
  c.save();
  c.translate(p.x,p.y);
  c.rotate(angle);
  const extent = 32 + 64 * power;
  poly(c, [-extent,-9, -20,-3, -20,3, -extent,9], "#051b36a3");
  circle(c,-extent,0,9,tip);
  c.beginPath(); c.lineWidth = 4; c.strokeStyle = tip;
  c.arc(0,0,R+5,Math.PI - power*Math.PI,Math.PI + power*Math.PI); c.stroke();
  c.restore();

  const end = Math.min(impacts[0]?.frame ?? Infinity, frames.length - 1, 43);
  c.save(); c.lineWidth = 3; c.lineCap = "round";
  c.strokeStyle = "#fffde7"; c.setLineDash([2, 8]); c.lineDashOffset = -now / 70;
  c.beginPath();
  for (let i = 0; i <= end; i++) {
    const q = frames[i][shot.piece]; c.lineTo(q.x,q.y);
  }
  c.stroke();
  const contact = frames[end][shot.piece];
  c.setLineDash([]); c.lineWidth = 1.5; c.strokeStyle = "#fffbdba0";
  circle(c, contact.x, contact.y, R);
  if (impacts[0]?.kind === "kick" && end === impacts[0].frame) {
    c.strokeStyle = tip; c.lineWidth = 3.5; c.setLineDash([4,7]);
    c.beginPath();
    let length = 0;
    for (let i = end; i < frames.length && length < (shot.turbo ? 320 : 138); i++) {
      const b = frames[i][0], a = frames[i-1][0];
      length += Math.hypot(a.x-b.x, a.y-b.y); c.lineTo(b.x,b.y);
      if (i === impacts[1]?.frame && impacts[1].kind !== "rail") break;
    }
    c.stroke();
  }
  c.restore();
}

function effects(c: Pen, { film, frame, boosted }: Scene) {
  if (!film) return;
  const i = Math.floor(frame);
  for (const hit of film.impacts) {
    const age = (frame - hit.frame) / 22;
    if (age < 0 || age >= 1) continue;
    c.save(); c.translate(hit.x,hit.y); c.globalAlpha = 1-age;
    c.strokeStyle = hit.kind === "kick" ? "#fff797" : "#fff";
    c.lineWidth = 2.8 * (1-age);
    circle(c,0,0,5+age*25);
    for (let j=0; j<9; j++) {
      c.rotate(tau/9);
      line(c, 13+age*17, 0, 17+age*(26+Math.sin(j*9)*9), 0);
    }
    c.restore();
  }
  for (let n=0; n<9; n++) {
    const b = film.frames[i][n];
    const a = film.frames[Math.max(0,i-4)][n];
    if (Math.hypot(b.x-a.x,b.y-a.y)<9) continue;
    const length = n && !boosted ? 7 : 13;
    for (let j=length;j>0;j--) {
      const q = film.frames[Math.max(0,i-j)][n];
      c.globalAlpha = (1-j/length)*.36;
      circle(c, q.x, q.y, (n ? R : BALL)*(1-j/length), boosted ? "#ffbf29" : n ? colors[teamOf(n)] : "#fff89d");
    }
    c.globalAlpha = 1;
  }
}

// Paint the textured pitch and each printed counter only once.
export function painter(canvas: HTMLCanvasElement, reduced: boolean) {
  const density = Math.min(window.devicePixelRatio || 1, 2.5);
  const scale = Math.max(1.5, density * canvas.clientWidth / width);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const c = canvas.getContext("2d")!;
  const field = document.createElement("canvas");
  field.width = canvas.width; field.height = canvas.height;
  const f = field.getContext("2d")!;
  f.scale(scale,scale); f.translate(padX,padY); turf(f);
  const pieces = Array.from({length:9},(_,i)=>{
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 168;
    const pen = sprite.getContext("2d")!;
    pen.scale(3,3); pen.translate(28,28);
    if (i) disc(pen,i); else football(pen);
    return sprite;
  });
  return (scene: Scene) => {
    const { board, active, aim, selected, frame, flip, boosted } = scene;
    const now = reduced ? 0 : scene.now;
    c.clearRect(0,0,canvas.width,canvas.height); c.save();
    if (flip) { c.translate(canvas.width,canvas.height); c.rotate(Math.PI); }
    if (!reduced && scene.film?.impacts.some(hit => hit.speed > 700 && frame >= hit.frame && frame < hit.frame + 5)) {
      c.translate(2*scale*Math.sin(frame*4),scale*Math.cos(frame*3));
    }
    c.drawImage(field,0,0); c.scale(scale,scale); c.translate(padX,padY);
    effects(c,scene);
    if (aim) guide(c,aim,now);
    for (let i = 8; i >= 0; i--) {
      const {x,y} = board[i];
      c.save(); c.translate(x,y);
      const focus = (aim?.shot.piece ?? selected) === i;
      if (i && active === teamOf(i) && (!aim || focus)) {
        const pulse = Math.sin(now / 238);
        c.strokeStyle = boosted ? "#ffab25" : gold;
        c.lineWidth = focus ? 3.8 : 1.9;
        c.globalAlpha = focus ? 1 : .79 + pulse * .2;
        circle(c,0,0,R+5+(focus ? 0 : pulse*1.6));
        c.globalAlpha = 1;
      }
      circle(c,2,4,i ? 22 : 13,"#00132665");
      circle(c,4,7,i ? 21 : 12,"#0013263b");
      if (flip) c.rotate(Math.PI);
      if (!i && scene.film) c.rotate(frame/6);
      c.drawImage(pieces[i],-28,-28,56,56);
      c.restore();
    }
    if (scene.tutorial && !reduced && !aim && !selected) {
      const phase = (now % 2100) / 2100;
      const y = board[1].y + 23 + phase*55;
      const x = board[1].x - phase*7;
      c.globalAlpha = Math.sin(phase*Math.PI)*.85;
      c.strokeStyle = "#fffce2"; c.lineWidth = 2.3;
      line(c,board[1].x,board[1].y+27,x,y);
      circle(c,x,y,8,"#fffdeb"); circle(c,x,y,12);
    }
    c.restore();
  };
}
