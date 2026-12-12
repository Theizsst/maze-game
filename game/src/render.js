// Wicklight rendering: hedge, lantern light, HUD and the filling map.

export const VIEW = { w: 1280, h: 720, top: 64, playW: 952, panelX: 952, tile: 36 };

export const THEMES = [
  { name: "Moonlit Hedge", sky: "#0a1424", floorA: "#3d5a43", floorB: "#334e3a", unseen: "#16233a",
    wall: "#14532d", wallTop: "#22c55e", wallEdge: "#052e16", accent: "#fbbf24", fog: "4,10,20" },
  { name: "Ember Hollow", sky: "#1a0f0a", floorA: "#5a4030", floorB: "#4c3628", unseen: "#241612",
    wall: "#7c2d12", wallTop: "#f97316", wallEdge: "#431407", accent: "#fde68a", fog: "18,8,4" },
  { name: "Frost Garden", sky: "#0a1626", floorA: "#3a5a76", floorB: "#304e68", unseen: "#12243c",
    wall: "#155e75", wallTop: "#67e8f9", wallEdge: "#083344", accent: "#fbbf24", fog: "6,14,26" },
  { name: "Violet Dusk", sky: "#150e26", floorA: "#4a3870", floorB: "#3f3062", unseen: "#1c1436",
    wall: "#581c87", wallTop: "#c084fc", wallEdge: "#2e1065", accent: "#fde68a", fog: "12,6,26" },
];

const INK = "#f5eedd";
const DIM = "#a8b8a4";

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) | 0;
  n = (n ^ (n >> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function cameraFor(state) {
  const t = VIEW.tile;
  const viewTilesX = VIEW.playW / t;
  const viewTilesY = (VIEW.h - VIEW.top) / t;
  let cx = state.player.x - viewTilesX / 2;
  let cy = state.player.y - viewTilesY / 2;
  cx = Math.max(-1.5, Math.min(state.grid.w - viewTilesX + 1.5, cx));
  cy = Math.max(-1.5, Math.min(state.grid.h - viewTilesY + 1.5, cy));
  if (state.grid.w < viewTilesX) cx = (state.grid.w - viewTilesX) / 2;
  if (state.grid.h < viewTilesY) cy = (state.grid.h - viewTilesY) / 2;
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;
  return { cx, cy, shakeX, shakeY };
}

function toScreen(cam, wx, wy) {
  return {
    x: (wx - cam.cx) * VIEW.tile + cam.shakeX,
    y: VIEW.top + (wy - cam.cy) * VIEW.tile + cam.shakeY,
  };
}

function cellExplored(state, cx, cy) {
  return state.explored.has(cy * state.maze.cols + cx);
}

function drawMaze(ctx, state, cam, now) {
  const t = VIEW.tile;
  const theme = state.theme;
  const x0 = Math.max(0, Math.floor(cam.cx) - 1);
  const y0 = Math.max(0, Math.floor(cam.cy) - 1);
  const x1 = Math.min(state.grid.w - 1, Math.ceil(cam.cx + VIEW.playW / t) + 1);
  const y1 = Math.min(state.grid.h - 1, Math.ceil(cam.cy + (VIEW.h - VIEW.top) / t) + 1);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const p = toScreen(cam, tx, ty);
      const solid = state.grid.solid[ty * state.grid.w + tx] === 1;
      const cellX = Math.floor(tx / 2);
      const cellY = Math.floor(ty / 2);
      const seen = cellExplored(state, cellX, cellY);
      if (!solid) {
        ctx.fillStyle = seen ? ((tx + ty) % 2 ? theme.floorA : theme.floorB) : theme.unseen;
        ctx.fillRect(p.x, p.y, t + 1, t + 1);
        if (seen && hash2(tx, ty) > 0.72) {
          ctx.fillStyle = "rgba(245,238,221,0.10)";
          ctx.beginPath();
          ctx.arc(p.x + 8 + hash2(ty, tx) * 20, p.y + 8 + hash2(tx + 9, ty) * 20, 2.2, 0, 7);
          ctx.fill();
        }
        continue;
      }
      // Hedge block: dark body, lit crown, leaf speckles.
      ctx.fillStyle = theme.wallEdge;
      ctx.fillRect(p.x, p.y, t + 1, t + 1);
      const inset = 2;
      ctx.fillStyle = theme.wall;
      roundRect(ctx, p.x + inset, p.y + inset, t - inset * 2, t - inset * 2, 7);
      ctx.fill();
      ctx.fillStyle = theme.wallTop;
      ctx.globalAlpha = seen ? 0.34 : 0.16;
      roundRect(ctx, p.x + 5, p.y + 4, t - 10, 8, 4);
      ctx.fill();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 3; i++) {
        const lx = p.x + 6 + hash2(tx * 3 + i, ty) * (t - 12);
        const ly = p.y + 7 + hash2(tx, ty * 3 + i) * (t - 14);
        ctx.fillStyle = i ? "rgba(255,255,255,0.13)" : "rgba(0,0,0,0.22)";
        ctx.beginPath();
        ctx.arc(lx, ly, 2.4, 0, 7);
        ctx.fill();
      }
    }
  }
  // Chalk marks the keeper scratched at junctions.
  ctx.strokeStyle = "rgba(245,238,221,0.9)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (const key of state.chalk) {
    const cx = key % state.maze.cols;
    const cy = Math.floor(key / state.maze.cols);
    const p = toScreen(cam, cx * 2 + 1.5, cy * 2 + 1.5);
    ctx.beginPath();
    ctx.moveTo(p.x - 8, p.y - 8); ctx.lineTo(p.x + 8, p.y + 8);
    ctx.moveTo(p.x + 8, p.y - 8); ctx.lineTo(p.x - 8, p.y + 8);
    ctx.stroke();
  }
  // Mouse waypoint route, dotted like dropped breadcrumbs.
  if (state.route && state.route.length > 1) {
    ctx.fillStyle = "rgba(251,191,36,0.85)";
    for (const cell of state.route) {
      const p = toScreen(cam, cell.x * 2 + 1.5, cell.y * 2 + 1.5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4, 0, 7);
      ctx.fill();
    }
  }
  void now;
}

function drawGate(ctx, state, cam, now) {
  const exit = state.exit;
  const p = toScreen(cam, exit.x * 2 + 1.5, exit.y * 2 + 1.5);
  if (p.x < -90 || p.x > VIEW.playW + 90 || p.y < VIEW.top - 90 || p.y > VIEW.h + 90) return;
  const open = state.gateOpen;
  const glow = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 92);
  glow.addColorStop(0, open ? "rgba(253,224,71,0.55)" : "rgba(251,191,36,0.28)");
  glow.addColorStop(1, "rgba(251,191,36,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - 92, p.y - 92, 184, 184);
  // Stone arch with a sun disc; bars melt away once every shard is home.
  ctx.fillStyle = "#3f3a30";
  roundRect(ctx, p.x - 30, p.y - 34, 12, 62, 5); ctx.fill();
  roundRect(ctx, p.x + 18, p.y - 34, 12, 62, 5); ctx.fill();
  ctx.strokeStyle = "#57503f";
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 26, 27, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = open ? "#fde047" : "#b45309";
  ctx.beginPath();
  ctx.arc(p.x, p.y - 40, 11 + Math.sin(now * 3) * 1.2, 0, 7);
  ctx.fill();
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + now * 0.4;
    ctx.beginPath();
    ctx.moveTo(p.x + Math.cos(a) * 15, p.y - 40 + Math.sin(a) * 15);
    ctx.lineTo(p.x + Math.cos(a) * 21, p.y - 40 + Math.sin(a) * 21);
    ctx.stroke();
  }
  if (open) {
    const beam = ctx.createLinearGradient(p.x, p.y - 30, p.x, p.y + 34);
    beam.addColorStop(0, "rgba(254,249,195,0.95)");
    beam.addColorStop(1, "rgba(251,191,36,0.25)");
    ctx.fillStyle = beam;
    roundRect(ctx, p.x - 17, p.y - 28, 34, 60, 14);
    ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(120,113,108,0.95)";
    ctx.lineWidth = 5;
    for (const dx of [-12, 0, 12]) {
      ctx.beginPath();
      ctx.moveTo(p.x + dx, p.y - 26);
      ctx.lineTo(p.x + dx, p.y + 30);
      ctx.stroke();
    }
    ctx.fillStyle = "#fbbf24";
    roundRect(ctx, p.x - 9, p.y - 4, 18, 16, 4);
    ctx.fill();
    ctx.fillStyle = "#451a03";
    ctx.beginPath();
    ctx.arc(p.x, p.y + 3, 3.4, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.font = "700 15px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(open ? "SUN GATE — OPEN!" : "SUN GATE", p.x, p.y + 52);
}

function drawShard(ctx, state, cam, shard, now) {
  if (shard.taken) return;
  const p = toScreen(cam, shard.cell.x * 2 + 1.5, shard.cell.y * 2 + 1.5);
  if (p.x < -60 || p.x > VIEW.playW + 60 || p.y < VIEW.top - 60 || p.y > VIEW.h + 60) return;
  const bob = Math.sin(now * 2.6 + shard.cell.x) * 4;
  const glow = ctx.createRadialGradient(p.x, p.y + bob, 2, p.x, p.y + bob, 54);
  glow.addColorStop(0, "rgba(103,232,249,0.6)");
  glow.addColorStop(1, "rgba(103,232,249,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(p.x - 54, p.y + bob - 54, 108, 108);
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.rotate(Math.sin(now * 1.8 + shard.cell.y) * 0.25);
  ctx.fillStyle = "#a5f3fc";
  ctx.beginPath();
  ctx.moveTo(0, -19); ctx.lineTo(12, 0); ctx.lineTo(0, 19); ctx.lineTo(-12, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#0891b2";
  ctx.beginPath();
  ctx.moveTo(0, -19); ctx.lineTo(12, 0); ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ecfeff";
  ctx.beginPath();
  ctx.arc(-3, -6, 3, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "#cffafe";
  ctx.font = "700 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("MOON SHARD", p.x, p.y + 38);
}

function drawSentry(ctx, state, cam, sentry, now) {
  const p = toScreen(cam, sentry.x, sentry.y);
  if (p.x < -70 || p.x > VIEW.playW + 70 || p.y < VIEW.top - 70 || p.y > VIEW.h + 70) return;
  const wob = Math.sin(now * 5 + sentry.phase) * 2.5;
  const aura = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 58);
  aura.addColorStop(0, sentry.stun > 0 ? "rgba(148,163,184,0.4)" : "rgba(217,70,239,0.42)");
  aura.addColorStop(1, "rgba(217,70,239,0)");
  ctx.fillStyle = aura;
  ctx.fillRect(p.x - 58, p.y - 58, 116, 116);
  ctx.fillStyle = sentry.stun > 0 ? "#475569" : "#2e1065";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + wob * 0.4, 19, 23, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = sentry.stun > 0 ? "#64748b" : "#4c1d95";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 7 + wob * 0.4, 14, 15, 0, 0, 7);
  ctx.fill();
  // Tattered hem.
  ctx.fillStyle = sentry.stun > 0 ? "#475569" : "#2e1065";
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(p.x + i * 8 - 4, p.y + 16);
    ctx.lineTo(p.x + i * 8, p.y + 27 + Math.sin(now * 7 + i) * 3);
    ctx.lineTo(p.x + i * 8 + 4, p.y + 16);
    ctx.closePath();
    ctx.fill();
  }
  const lookX = Math.max(-4, Math.min(4, (state.player.x - sentry.x) * 1.6));
  ctx.fillStyle = sentry.stun > 0 ? "#cbd5e1" : "#f0abfc";
  for (const dx of [-6, 6]) {
    ctx.beginPath();
    ctx.arc(p.x + dx + lookX, p.y - 8 + wob * 0.4, 3.6, 0, 7);
    ctx.fill();
  }
  if (sentry.stun > 0) {
    ctx.fillStyle = "#e2e8f0";
    ctx.font = "700 16px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("* * *", p.x, p.y - 32);
  }
}

function drawKeeper(ctx, state, cam, now) {
  const p = toScreen(cam, state.player.x, state.player.y);
  const moving = Math.hypot(state.player.vx, state.player.vy) > 0.25;
  const bob = moving ? Math.abs(Math.sin(now * 11)) * 3 : Math.sin(now * 2.2) * 1.2;
  const blink = state.player.invuln > 0 && Math.floor(now * 12) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y + 20);
  ctx.scale(1.28, 1.28);
  ctx.translate(-p.x, -(p.y + 20));
  if (blink) ctx.globalAlpha = 0.45;
  // Lantern light pool.
  const flicker = 118 + Math.sin(now * 9) * 5 + Math.sin(now * 23) * 3;
  const light = ctx.createRadialGradient(p.x, p.y - 6, 8, p.x, p.y - 6, flicker);
  light.addColorStop(0, "rgba(253,224,71,0.34)");
  light.addColorStop(0.55, "rgba(251,191,36,0.13)");
  light.addColorStop(1, "rgba(251,191,36,0)");
  ctx.fillStyle = light;
  ctx.fillRect(p.x - flicker, p.y - flicker, flicker * 2, flicker * 2);
  // Shadow, cloak, hood, scarf.
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 20, 16, 6, 0, 0, 7);
  ctx.fill();
  const sway = moving ? Math.sin(now * 11) * 2.4 : 0;
  ctx.fillStyle = "#0f766e";
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 22 - bob);
  ctx.quadraticCurveTo(p.x + 17, p.y - 4 - bob, p.x + 14 + sway, p.y + 20);
  ctx.quadraticCurveTo(p.x, p.y + 25, p.x - 14 + sway, p.y + 20);
  ctx.quadraticCurveTo(p.x - 17, p.y - 4 - bob, p.x, p.y - 22 - bob);
  ctx.fill();
  ctx.fillStyle = "#115e59";
  ctx.beginPath();
  ctx.arc(p.x, p.y - 17 - bob, 12.5, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#fde68a";
  ctx.beginPath();
  ctx.arc(p.x + state.player.face * 2.5, p.y - 15 - bob, 8, 0, 7);
  ctx.fill();
  ctx.fillStyle = "#292524";
  for (const dx of [-3, 3.4]) {
    ctx.beginPath();
    ctx.arc(p.x + dx + state.player.face * 2.5, p.y - 16 - bob, 1.5, 0, 7);
    ctx.fill();
  }
  ctx.strokeStyle = "#b45309";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x + state.player.face * 2.5, p.y - 12.5 - bob, 3.4, 0.25, Math.PI - 0.25);
  ctx.stroke();
  ctx.fillStyle = "#dc2626";
  roundRect(ctx, p.x - 10, p.y - 7 - bob, 20, 6, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(p.x - 8, p.y - 2 - bob);
  ctx.lineTo(p.x - 15 - sway, p.y + 13);
  ctx.lineTo(p.x - 3, p.y + 4 - bob);
  ctx.closePath();
  ctx.fill();
  // Swinging lantern on the facing side.
  const swing = Math.sin(now * (moving ? 8 : 2.6)) * 5;
  const lx = p.x + state.player.face * 19 + swing * 0.5;
  const ly = p.y + 4 - bob + Math.abs(swing) * 0.35;
  ctx.strokeStyle = "#d6d3d1";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(p.x + state.player.face * 9, p.y - 4 - bob);
  ctx.lineTo(lx, ly - 9);
  ctx.stroke();
  const lampGlow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 34);
  lampGlow.addColorStop(0, "rgba(254,249,195,0.9)");
  lampGlow.addColorStop(1, "rgba(251,191,36,0)");
  ctx.fillStyle = lampGlow;
  ctx.fillRect(lx - 34, ly - 34, 68, 68);
  ctx.fillStyle = "#44403c";
  roundRect(ctx, lx - 7, ly - 10, 14, 19, 4);
  ctx.fill();
  ctx.fillStyle = "#fde047";
  roundRect(ctx, lx - 4.5, ly - 6.5, 9, 12, 3);
  ctx.fill();
  ctx.fillStyle = "#fff7cc";
  ctx.beginPath();
  ctx.ellipse(lx, ly, 2.6, 4.4 + Math.sin(now * 13) * 0.7, 0, 0, 7);
  ctx.fill();
  ctx.restore();
}

function drawFx(ctx, state, cam) {
  for (const part of state.particles) {
    const p = toScreen(cam, part.x, part.y);
    ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
    ctx.fillStyle = part.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, part.size, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (state.pulseFx > 0) {
    const p = toScreen(cam, state.player.x, state.player.y);
    const r = (1 - state.pulseFx) * 300 + 24;
    ctx.strokeStyle = "rgba(165,243,252," + (state.pulseFx * 0.85).toFixed(3) + ")";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, 7);
    ctx.stroke();
    ctx.strokeStyle = "rgba(253,224,71," + (state.pulseFx * 0.5).toFixed(3) + ")";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.72, 0, 7);
    ctx.stroke();
  }
  ctx.textAlign = "center";
  for (const f of state.floaters) {
    const p = toScreen(cam, f.x, f.y);
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.font = "800 " + f.size + "px Georgia, serif";
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillText(f.text, p.x + 2, p.y + 2);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

function drawFog(ctx, state, cam) {
  const p = toScreen(cam, state.player.x, state.player.y);
  const fog = ctx.createRadialGradient(p.x, p.y, 150, p.x, p.y, 560);
  fog.addColorStop(0, "rgba(" + state.theme.fog + ",0)");
  fog.addColorStop(0.62, "rgba(" + state.theme.fog + ",0.18)");
  fog.addColorStop(1, "rgba(" + state.theme.fog + ",0.62)");
  ctx.fillStyle = fog;
  ctx.fillRect(0, VIEW.top, VIEW.playW, VIEW.h - VIEW.top);
}

function drawCompass(ctx, state, cam) {
  const target = state.gateOpen
    ? { x: state.exit.x * 2 + 1.5, y: state.exit.y * 2 + 1.5, label: "SUN GATE", color: "#fbbf24" }
    : nearestShardTarget(state);
  if (!target) return;
  const p = toScreen(cam, target.x, target.y);
  const margin = 54;
  const inside = p.x > margin && p.x < VIEW.playW - margin && p.y > VIEW.top + margin && p.y < VIEW.h - margin;
  if (inside) return;
  const cx = VIEW.playW / 2;
  const cy = VIEW.top + (VIEW.h - VIEW.top) / 2;
  const angle = Math.atan2(p.y - cy, p.x - cx);
  const ex = Math.max(48, Math.min(VIEW.playW - 48, cx + Math.cos(angle) * 999));
  const ey = Math.max(VIEW.top + 48, Math.min(VIEW.h - 72, cy + Math.sin(angle) * 999));
  ctx.save();
  ctx.translate(ex, ey);
  ctx.fillStyle = "rgba(7,11,20,0.82)";
  ctx.beginPath();
  ctx.arc(0, 0, 31, 0, 7);
  ctx.fill();
  ctx.strokeStyle = target.color;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.rotate(angle);
  ctx.fillStyle = target.color;
  ctx.beginPath();
  ctx.moveTo(17, 0); ctx.lineTo(-7, -10); ctx.lineTo(-2, 0); ctx.lineTo(-7, 10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = target.color;
  ctx.font = "800 13px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(target.label, ex, ey + 47);
}

function nearestShardTarget(state) {
  let best = null;
  let bestD = Infinity;
  for (const shard of state.shards) {
    if (shard.taken) continue;
    const x = shard.cell.x * 2 + 1.5;
    const y = shard.cell.y * 2 + 1.5;
    const d = Math.hypot(x - state.player.x, y - state.player.y);
    if (d < bestD) { bestD = d; best = { x, y, label: "MOON SHARD", color: "#67e8f9" }; }
  }
  return best;
}

function drawTopBar(ctx, state) {
  ctx.fillStyle = "#0b1120";
  ctx.fillRect(0, 0, VIEW.w, VIEW.top);
  ctx.fillStyle = state.theme.accent;
  ctx.fillRect(0, VIEW.top - 3, VIEW.w, 3);
  ctx.textAlign = "left";
  ctx.fillStyle = "#fde68a";
  ctx.font = "800 27px Georgia, serif";
  ctx.fillText("WICKLIGHT", 22, 32);
  ctx.fillStyle = DIM;
  ctx.font = "700 14px Georgia, serif";
  ctx.fillText("THE LANTERN MAZE", 23, 53);
  const stats = [
    ["LEVEL", String(state.level) + " · " + state.theme.name.split(" ")[0].toUpperCase()],
    ["TIME", formatTime(state.time)],
    ["STEPS", String(state.steps)],
    ["SCORE", String(state.score)],
  ];
  let x = 252;
  for (const [label, value] of stats) {
    ctx.fillStyle = DIM;
    ctx.font = "700 12px Georgia, serif";
    ctx.fillText(label, x, 22);
    ctx.fillStyle = INK;
    ctx.font = "800 24px Georgia, serif";
    ctx.fillText(value, x, 50);
    x += label === "LEVEL" ? 252 : 128;
  }
  // Hearts and shard pips, right-aligned before the panel edge.
  for (let i = 0; i < 3; i++) {
    const hx = 1092 + i * 34;
    ctx.fillStyle = i < state.hearts ? "#ef4444" : "#334155";
    ctx.beginPath();
    ctx.moveTo(hx, 42);
    ctx.bezierCurveTo(hx - 15, 28, hx - 7, 13, hx, 22);
    ctx.bezierCurveTo(hx + 7, 13, hx + 15, 28, hx, 42);
    ctx.fill();
  }
  const got = state.shards.filter((s) => s.taken).length;
  for (let i = 0; i < state.shards.length; i++) {
    const sx = 1206 + i * 26;
    ctx.fillStyle = i < got ? "#67e8f9" : "#1e3a4c";
    ctx.beginPath();
    ctx.moveTo(sx, 14); ctx.lineTo(sx + 9, 29); ctx.lineTo(sx, 44); ctx.lineTo(sx - 9, 29);
    ctx.closePath();
    ctx.fill();
  }
}

function drawMinimap(ctx, state, x, y, w, h) {
  ctx.fillStyle = "#0b1120";
  roundRect(ctx, x - 8, y - 8, w + 16, h + 16, 12);
  ctx.fill();
  ctx.strokeStyle = "rgba(251,191,36,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();
  const cw = w / state.maze.cols;
  const ch = h / state.maze.rows;
  for (const cell of state.maze.cells) {
    const seen = cellExplored(state, cell.x, cell.y);
    const px = x + cell.x * cw;
    const py = y + cell.y * ch;
    ctx.fillStyle = seen ? "#24382a" : "#0e1626";
    ctx.fillRect(px, py, cw, ch);
    if (!seen) continue;
    ctx.fillStyle = "#d9f99d";
    ctx.globalAlpha = 0.13;
    ctx.fillRect(px + 1, py + 1, cw - 2, ch - 2);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#84cc16";
    ctx.lineWidth = Math.max(1.4, cw * 0.14);
    ctx.beginPath();
    if (cell.walls & 1) { ctx.moveTo(px, py); ctx.lineTo(px + cw, py); }
    if (cell.walls & 8) { ctx.moveTo(px, py); ctx.lineTo(px, py + ch); }
    if (cell.walls & 2) { ctx.moveTo(px + cw, py); ctx.lineTo(px + cw, py + ch); }
    if (cell.walls & 4) { ctx.moveTo(px, py + ch); ctx.lineTo(px + cw, py + ch); }
    ctx.stroke();
  }
  for (const key of state.chalk) {
    const cx = key % state.maze.cols;
    const cy = Math.floor(key / state.maze.cols);
    ctx.strokeStyle = "#f5eedd";
    ctx.lineWidth = 2;
    const px = x + (cx + 0.5) * cw;
    const py = y + (cy + 0.5) * ch;
    ctx.beginPath();
    ctx.moveTo(px - 4, py - 4); ctx.lineTo(px + 4, py + 4);
    ctx.moveTo(px + 4, py - 4); ctx.lineTo(px - 4, py + 4);
    ctx.stroke();
  }
  for (const shard of state.shards) {
    if (shard.taken) continue;
    const px = x + (shard.cell.x + 0.5) * cw;
    const py = y + (shard.cell.y + 0.5) * ch;
    ctx.fillStyle = "#67e8f9";
    ctx.beginPath();
    ctx.moveTo(px, py - 7); ctx.lineTo(px + 5, py); ctx.lineTo(px, py + 7); ctx.lineTo(px - 5, py);
    ctx.closePath();
    ctx.fill();
  }
  // Exit always marked: the way out is worth finding, never hidden.
  const ex = x + (state.exit.x + 0.5) * cw;
  const ey = y + (state.exit.y + 0.5) * ch;
  ctx.fillStyle = state.gateOpen ? "#fde047" : "#f59e0b";
  ctx.beginPath();
  ctx.arc(ex, ey, 8, 0, 7);
  ctx.fill();
  ctx.strokeStyle = "#fff7cc";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#451a03";
  ctx.font = "800 10px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("EXIT", ex, ey + 3.5);
  for (const sentry of state.sentries) {
    const px = x + (sentry.x / 2) * cw;
    const py = y + (sentry.y / 2) * ch;
    ctx.fillStyle = "#e879f9";
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, 7);
    ctx.fill();
  }
  const px = x + (state.player.x / 2) * cw;
  const py = y + (state.player.y / 2) * ch;
  ctx.fillStyle = "#fef9c3";
  ctx.beginPath();
  ctx.arc(px, py, 6.5, 0, 7);
  ctx.fill();
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 2.5;
  ctx.stroke();
}

function meter(ctx, x, y, w, label, frac, color, note) {
  ctx.textAlign = "left";
  ctx.fillStyle = DIM;
  ctx.font = "700 13px Georgia, serif";
  ctx.fillText(label, x, y);
  ctx.fillStyle = "#1e293b";
  roundRect(ctx, x, y + 7, w, 13, 6);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.02) {
    roundRect(ctx, x, y + 7, Math.max(13, w * Math.min(1, frac)), 13, 6);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.font = "700 13px Georgia, serif";
  ctx.textAlign = "right";
  ctx.fillText(note, x + w, y);
  ctx.textAlign = "left";
}

function drawPanel(ctx, state) {
  const x = VIEW.panelX;
  ctx.fillStyle = "#0d1526";
  ctx.fillRect(x, VIEW.top, VIEW.w - x, VIEW.h - VIEW.top);
  ctx.fillStyle = "rgba(251,191,36,0.5)";
  ctx.fillRect(x, VIEW.top, 3, VIEW.h - VIEW.top);
  const px = x + 26;
  const pw = VIEW.w - x - 52;
  ctx.textAlign = "left";
  ctx.fillStyle = "#fde68a";
  ctx.font = "800 21px Georgia, serif";
  ctx.fillText("MAP — FILLS AS YOU WALK", px, VIEW.top + 36);
  const mapH = 252;
  drawMinimap(ctx, state, px, VIEW.top + 52, pw, mapH);
  const exploredPct = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
  meter(ctx, px, VIEW.top + 52 + mapH + 34, pw, "EXPLORED", exploredPct / 100, "#84cc16", exploredPct + "%");
  const got = state.shards.filter((s) => s.taken).length;
  ctx.fillStyle = state.gateOpen ? "#fde047" : "#cffafe";
  ctx.font = "800 20px Georgia, serif";
  const objective = state.gateOpen
    ? "Gate open — run for the EXIT!"
    : "Find " + state.shards.length + " moon shards (" + got + "/" + state.shards.length + ")";
  ctx.fillText(objective, px, VIEW.top + 52 + mapH + 92);
  ctx.fillStyle = DIM;
  ctx.font = "16px Georgia, serif";
  ctx.fillText(state.gateOpen ? "The gold sun on the map is your way out." : "Shards unseal the gold Sun Gate.", px, VIEW.top + 52 + mapH + 118);
  meter(ctx, px, VIEW.top + 52 + mapH + 146, pw, "DASH  (SHIFT)", state.stamina, "#f59e0b", state.stamina > 0.25 ? "ready" : "resting");
  meter(ctx, px, VIEW.top + 52 + mapH + 192, pw, "LANTERN PULSE  (SPACE)", 1 - state.pulseCd / 6, "#67e8f9",
    state.pulseCd <= 0 ? "ready" : Math.ceil(state.pulseCd) + "s");
  ctx.fillStyle = DIM;
  ctx.font = "14px Georgia, serif";
  const controls = [
    "WASD / arrows walk · Click pathfinds",
    "C chalk · P pause · R restart",
    "M sound " + (state.muted ? "off" : "on") + " · Gloom touch: −1 heart, +5s",
  ];
  controls.forEach((line, i) => ctx.fillText(line, px, VIEW.h - 62 + i * 22));
}

function drawMessage(ctx, state) {
  if (!state.message || state.msgT <= 0) return;
  ctx.globalAlpha = Math.min(1, state.msgT);
  ctx.font = "800 30px Georgia, serif";
  const w = ctx.measureText(state.message).width + 56;
  const x = (VIEW.playW - w) / 2;
  ctx.fillStyle = "rgba(7,11,20,0.86)";
  roundRect(ctx, x, VIEW.top + 22, w, 52, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(251,191,36,0.7)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#fef9c3";
  ctx.textAlign = "center";
  ctx.fillText(state.message, VIEW.playW / 2, VIEW.top + 58);
  ctx.globalAlpha = 1;
}

function drawOverlay(ctx, state) {
  if (state.mode === "play") return;
  ctx.fillStyle = "rgba(4,8,16,0.55)";
  ctx.fillRect(0, VIEW.top, VIEW.playW, VIEW.h - VIEW.top);
  const w = 620;
  const h = state.mode === "title" ? 430 : 360;
  const x = (VIEW.playW - w) / 2;
  const y = VIEW.top + (VIEW.h - VIEW.top - h) / 2;
  ctx.fillStyle = "rgba(10,17,32,0.94)";
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = "#f59e0b";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = "center";
  const cx = VIEW.playW / 2;
  if (state.mode === "title") {
    ctx.fillStyle = "#fde68a";
    ctx.font = "800 64px Georgia, serif";
    ctx.fillText("WICKLIGHT", cx, y + 88);
    ctx.fillStyle = "#a5f3fc";
    ctx.font = "700 22px Georgia, serif";
    ctx.fillText("THE LANTERN MAZE", cx, y + 124);
    ctx.fillStyle = INK;
    ctx.font = "20px Georgia, serif";
    const lines = [
      "Carry the last lantern through the hedge.",
      "Gather every moon shard to unseal the Sun Gate,",
      "then run for the EXIT before the Gloom catches you.",
      "",
      "WASD / arrows or click to walk · Shift dash",
      "Space lantern pulse · C chalk mark",
    ];
    lines.forEach((line, i) => ctx.fillText(line, cx, y + 172 + i * 30));
    ctx.fillStyle = "#fbbf24";
    ctx.font = "800 26px Georgia, serif";
    ctx.fillText("Press ENTER or click to light the lantern", cx, y + h - 38);
    return;
  }
  if (state.mode === "pause") {
    ctx.fillStyle = "#fde68a";
    ctx.font = "800 52px Georgia, serif";
    ctx.fillText("PAUSED", cx, y + 110);
    ctx.fillStyle = INK;
    ctx.font = "21px Georgia, serif";
    ctx.fillText("The hedge holds its breath.", cx, y + 160);
    ctx.fillStyle = "#fbbf24";
    ctx.font = "800 24px Georgia, serif";
    ctx.fillText("P or ENTER to keep walking", cx, y + h - 52);
    return;
  }
  const clear = state.mode === "clear";
  ctx.fillStyle = clear ? "#fde047" : "#f0abfc";
  ctx.font = "800 54px Georgia, serif";
  ctx.fillText(clear ? "LEVEL " + state.level + " CLEAR!" : "THE LIGHT WENT OUT", cx, y + 92);
  ctx.fillStyle = INK;
  ctx.font = "22px Georgia, serif";
  const exploredPct = Math.round((state.explored.size / (state.maze.cols * state.maze.rows)) * 100);
  const rows = [
    "Time  " + formatTime(state.time) + "      Steps  " + state.steps,
    "Explored  " + exploredPct + "%      Shards  " +
      state.shards.filter((s) => s.taken).length + "/" + state.shards.length,
    "Score  " + state.score + (state.lastBonus ? "   (time bonus +" + state.lastBonus + ")" : ""),
  ];
  rows.forEach((row, i) => ctx.fillText(row, cx, y + 152 + i * 38));
  ctx.fillStyle = "#fbbf24";
  ctx.font = "800 26px Georgia, serif";
  ctx.fillText(clear ? "ENTER — deeper into the hedge" : "ENTER — light it again", cx, y + h - 46);
}

export function drawScene(ctx, state, now) {
  ctx.fillStyle = state.theme.sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const cam = cameraFor(state);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, VIEW.top, VIEW.playW, VIEW.h - VIEW.top);
  ctx.clip();
  drawMaze(ctx, state, cam, now);
  drawGate(ctx, state, cam, now);
  for (const shard of state.shards) drawShard(ctx, state, cam, shard, now);
  for (const sentry of state.sentries) drawSentry(ctx, state, cam, sentry, now);
  drawKeeper(ctx, state, cam, now);
  drawFx(ctx, state, cam);
  drawFog(ctx, state, cam);
  drawCompass(ctx, state, cam);
  ctx.restore();
  drawTopBar(ctx, state);
  drawPanel(ctx, state);
  drawMessage(ctx, state);
  drawOverlay(ctx, state);
}
