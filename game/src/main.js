// Wicklight: carry the last lantern, gather moon shards, outrun the Gloom.

import { generateMaze, buildTileGrid, tileSolid, cellAt, findPath, placeLandmarks, makeRng, openNeighbours } from "./maze.js";
import { drawScene, THEMES, VIEW } from "./render.js";
import { LanternAudio } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const audio = new LanternAudio();
const keys = new Set();

const state = {
  mode: "title",
  level: 1,
  theme: THEMES[0],
  maze: null,
  grid: null,
  player: { x: 1.5, y: 1.5, vx: 0, vy: 0, face: 1, invuln: 0, cellKey: -1 },
  sentries: [],
  shards: [],
  exit: null,
  gateOpen: false,
  explored: new Set(),
  chalk: new Set(),
  route: [],
  particles: [],
  floaters: [],
  time: 0,
  steps: 0,
  score: 0,
  hearts: 3,
  stamina: 1,
  pulseCd: 0,
  pulseFx: 0,
  shake: 0,
  message: "",
  msgT: 0,
  lastBonus: 0,
  muted: false,
  frozen: false,
  stepClock: 0,
  warnClock: 0,
};

function levelShape(level) {
  return {
    cols: Math.min(30, 15 + level * 2),
    rows: Math.min(22, 12 + level),
    shards: Math.min(5, 3 + Math.floor((level - 1) / 3)),
    sentries: Math.min(5, 1 + Math.floor(level / 2)),
  };
}

function cellCenter(cell) {
  return { x: cell.x * 2 + 1.5, y: cell.y * 2 + 1.5 };
}

function playerCell() {
  const cx = Math.max(0, Math.min(state.maze.cols - 1, Math.floor(state.player.x / 2)));
  const cy = Math.max(0, Math.min(state.maze.rows - 1, Math.floor(state.player.y / 2)));
  return cellAt(state.maze, cx, cy);
}

function buildLevel(level, seedOverride = null) {
  const shape = levelShape(level);
  const seed = seedOverride ?? (level * 7919 + Math.floor(Math.random() * 100000));
  state.level = level;
  state.theme = THEMES[(level - 1) % THEMES.length];
  state.maze = generateMaze(shape.cols, shape.rows, seed);
  state.grid = buildTileGrid(state.maze);
  const rng = makeRng(seed ^ 0x9e3779b9);
  const marks = placeLandmarks(state.maze, shape.shards, rng);
  state.exit = marks.exit;
  state.shards = marks.shards.map((cell) => ({ cell, taken: false }));
  state.gateOpen = false;
  state.explored = new Set();
  state.chalk = new Set();
  state.route = [];
  state.particles = [];
  state.floaters = [];
  state.time = 0;
  state.steps = 0;
  state.hearts = 3;
  state.stamina = 1;
  state.pulseCd = 0;
  state.pulseFx = 0;
  state.shake = 0;
  state.lastBonus = 0;
  const start = cellCenter(marks.start);
  state.player.x = start.x;
  state.player.y = start.y;
  state.player.vx = 0;
  state.player.vy = 0;
  state.player.face = 1;
  state.player.invuln = 0;
  state.player.cellKey = marks.start.y * shape.cols + marks.start.x;
  state.sentries = [];
  const farCells = [...state.maze.cells]
    .filter((c) => Math.abs(c.x - marks.start.x) + Math.abs(c.y - marks.start.y) > shape.cols * 0.55)
    .sort(() => rng() - 0.5);
  for (let i = 0; i < shape.sentries && i < farCells.length; i++) {
    const c = cellCenter(farCells[i * 7 % farCells.length]);
    state.sentries.push({
      x: c.x, y: c.y, path: [], repath: rng() * 0.5, stun: 0,
      phase: rng() * 7, speed: 2.55 + level * 0.16 + rng() * 0.3,
    });
  }
  revealAround(state.player.x, state.player.y, 3.2);
}

function revealAround(wx, wy, radiusCells) {
  const cx = Math.floor(wx / 2);
  const cy = Math.floor(wy / 2);
  const r = Math.ceil(radiusCells);
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      if (x < 0 || y < 0 || x >= state.maze.cols || y >= state.maze.rows) continue;
      if (Math.hypot(x - wx / 2 + 0.25, y - wy / 2 + 0.25) <= radiusCells) {
        state.explored.add(y * state.maze.cols + x);
      }
    }
  }
}

function say(text, seconds = 2.6) {
  state.message = text;
  state.msgT = seconds;
}

function burst(x, y, colors, count = 26, power = 3.2) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (0.4 + Math.random()) * power;
    state.particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 0.8,
      life: 0.55 + Math.random() * 0.7,
      maxLife: 1.25,
      size: 2 + Math.random() * 3.6,
      color: colors[i % colors.length],
    });
  }
}

function floater(x, y, text, color = "#fef9c3", size = 26) {
  state.floaters.push({ x, y, text, color, size, life: 1.5 });
}

function collides(x, y) {
  const r = 0.34;
  const corners = [
    [x - r, y - r], [x + r, y - r], [x - r, y + r], [x + r, y + r],
    [x, y - r], [x, y + r], [x - r, y], [x + r, y],
  ];
  return corners.some(([px, py]) => tileSolid(state.grid, Math.floor(px), Math.floor(py)));
}

function movePlayer(dt) {
  let ix = 0;
  let iy = 0;
  if (keys.has("arrowleft") || keys.has("a")) ix -= 1;
  if (keys.has("arrowright") || keys.has("d")) ix += 1;
  if (keys.has("arrowup") || keys.has("w")) iy -= 1;
  if (keys.has("arrowdown") || keys.has("s")) iy += 1;
  if (ix || iy) state.route = [];
  if (!ix && !iy && state.route.length) {
    const target = cellCenter(state.route[0]);
    const dx = target.x - state.player.x;
    const dy = target.y - state.player.y;
    if (Math.hypot(dx, dy) < 0.18) state.route.shift();
    else { ix = dx; iy = dy; }
  }
  const len = Math.hypot(ix, iy);
  const wantDash = (keys.has("shift")) && len > 0 && state.stamina > 0.03;
  if (wantDash) {
    state.stamina = Math.max(0, state.stamina - dt * 0.42);
    if (Math.random() < 0.65) {
      state.particles.push({
        x: state.player.x, y: state.player.y + 0.25,
        vx: -state.player.vx * 0.12, vy: 0.4,
        life: 0.4, maxLife: 0.4, size: 3.4, color: "#fbbf24",
      });
    }
  } else {
    state.stamina = Math.min(1, state.stamina + dt * 0.24);
  }
  const speed = wantDash ? 8.8 : 5.5;
  const tx = len ? (ix / len) * speed : 0;
  const ty = len ? (iy / len) * speed : 0;
  const blend = Math.min(1, dt * 14);
  state.player.vx += (tx - state.player.vx) * blend;
  state.player.vy += (ty - state.player.vy) * blend;
  if (Math.abs(state.player.vx) > 0.4) state.player.face = Math.sign(state.player.vx);
  const nx = state.player.x + state.player.vx * dt;
  const ny = state.player.y + state.player.vy * dt;
  const hitX = collides(nx, state.player.y);
  const hitY = collides(state.player.x, ny);
  if (!hitX) state.player.x = nx; else state.player.vx *= 0.25;
  if (!hitY) state.player.y = ny; else state.player.vy *= 0.25;
  if ((hitX || hitY) && len && Math.random() < 0.06) audio.bump();
  const cell = playerCell();
  const key = cell.y * state.maze.cols + cell.x;
  if (key !== state.player.cellKey) {
    state.player.cellKey = key;
    state.steps++;
    state.score += 2;
  }
  if (len) {
    state.stepClock -= dt * (wantDash ? 1.7 : 1);
    if (state.stepClock <= 0) {
      state.stepClock = 0.34;
      audio.step();
    }
  }
  revealAround(state.player.x, state.player.y, 3.2);
}

function moveSentries(dt) {
  const target = playerCell();
  for (const sentry of state.sentries) {
    if (sentry.stun > 0) { sentry.stun -= dt; continue; }
    sentry.repath -= dt;
    const scx = Math.max(0, Math.min(state.maze.cols - 1, Math.floor(sentry.x / 2)));
    const scy = Math.max(0, Math.min(state.maze.rows - 1, Math.floor(sentry.y / 2)));
    const here = cellAt(state.maze, scx, scy);
    const distCells = Math.hypot(target.x - scx, target.y - scy);
    if (sentry.repath <= 0 || !sentry.path.length) {
      sentry.repath = 0.55;
      if (distCells < 7.5) {
        sentry.path = findPath(state.maze, here, target).slice(1);
      } else {
        const options = openNeighbours(state.maze, here);
        const next = options[Math.floor(Math.random() * options.length)];
        sentry.path = next ? [next] : [];
      }
    }
    if (!sentry.path.length) continue;
    const goal = cellCenter(sentry.path[0]);
    const dx = goal.x - sentry.x;
    const dy = goal.y - sentry.y;
    const d = Math.hypot(dx, dy);
    const chaseBoost = distCells < 7.5 ? 1.22 : 0.8;
    const step = sentry.speed * chaseBoost * dt;
    if (d < Math.max(0.12, step)) {
      sentry.x = goal.x;
      sentry.y = goal.y;
      sentry.path.shift();
    } else {
      sentry.x += (dx / d) * step;
      sentry.y += (dy / d) * step;
    }
    const touch = Math.hypot(sentry.x - state.player.x, sentry.y - state.player.y);
    if (touch < 0.85 && state.player.invuln <= 0 && state.mode === "play") hurt(sentry);
  }
  state.warnClock -= dt;
  const nearest = Math.min(...state.sentries.map((s) =>
    Math.hypot(s.x - state.player.x, s.y - state.player.y)), 99);
  if (nearest < 5.5 && state.warnClock <= 0) {
    state.warnClock = 1.4;
    audio.sentryNear();
  }
}

function hurt(sentry) {
  state.hearts--;
  state.time += 5;
  state.shake = 1;
  state.player.invuln = 1.6;
  const dx = state.player.x - sentry.x;
  const dy = state.player.y - sentry.y;
  const d = Math.max(0.3, Math.hypot(dx, dy));
  const nx = state.player.x + (dx / d) * 1.1;
  const ny = state.player.y + (dy / d) * 1.1;
  if (!collides(nx, ny)) { state.player.x = nx; state.player.y = ny; }
  burst(state.player.x, state.player.y, ["#f0abfc", "#ef4444", "#fef9c3"], 30, 3.6);
  floater(state.player.x, state.player.y - 1.1, "GLOOM TOUCH  +5s", "#f0abfc", 25);
  audio.hurt();
  if (state.hearts <= 0) {
    state.mode = "over";
    audio.lose();
    say("The lantern went out", 3);
  } else {
    say("The Gloom touched you — " + state.hearts + (state.hearts === 1 ? " heart" : " hearts") + " left");
  }
}

function checkPickups() {
  for (const shard of state.shards) {
    if (shard.taken) continue;
    const c = cellCenter(shard.cell);
    if (Math.hypot(c.x - state.player.x, c.y - state.player.y) > 0.95) continue;
    shard.taken = true;
    const got = state.shards.filter((s) => s.taken).length;
    state.score += 250;
    burst(c.x, c.y, ["#a5f3fc", "#67e8f9", "#fef9c3"], 42, 4);
    floater(c.x, c.y - 1.2, "+250  SHARD " + got + "/" + state.shards.length, "#a5f3fc", 28);
    audio.shard(got);
    if (got === state.shards.length) {
      state.gateOpen = true;
      const gate = cellCenter(state.exit);
      burst(gate.x, gate.y, ["#fde047", "#fbbf24", "#fff7cc"], 60, 4.6);
      say("SUN GATE OPEN — run for the EXIT!", 3.4);
      audio.gateOpen();
    } else {
      say("Moon shard " + got + " of " + state.shards.length + " — the gate stirs");
    }
  }
  if (state.gateOpen) {
    const gate = cellCenter(state.exit);
    if (Math.hypot(gate.x - state.player.x, gate.y - state.player.y) < 0.85) {
      const exploredPct = state.explored.size / (state.maze.cols * state.maze.rows);
      state.lastBonus = Math.max(0, Math.round(1000 - state.time * 3 - state.steps * 0.6 + exploredPct * 400));
      state.score += state.lastBonus + 500;
      state.mode = "clear";
      burst(gate.x, gate.y, ["#fde047", "#a5f3fc", "#86efac", "#f0abfc"], 90, 5.2);
      audio.win();
    }
  }
}

function lanternPulse() {
  if (state.mode !== "play" || state.pulseCd > 0) return;
  state.pulseCd = 6;
  state.pulseFx = 1;
  revealAround(state.player.x, state.player.y, 6.2);
  let stunned = 0;
  for (const sentry of state.sentries) {
    if (Math.hypot(sentry.x - state.player.x, sentry.y - state.player.y) < 7.5) {
      sentry.stun = 3;
      stunned++;
      burst(sentry.x, sentry.y, ["#a5f3fc", "#e2e8f0"], 18, 2.6);
    }
  }
  state.score += stunned * 40;
  say(stunned ? "Pulse! " + stunned + " Gloom stunned, map revealed" : "Pulse — the map blooms open");
  audio.pulse();
}

function toggleChalk() {
  if (state.mode !== "play") return;
  const cell = playerCell();
  const key = cell.y * state.maze.cols + cell.x;
  if (state.chalk.has(key)) state.chalk.delete(key);
  else {
    state.chalk.add(key);
    floater(state.player.x, state.player.y - 1, "chalk ✕", "#f5eedd", 20);
  }
  audio.chalk();
}

function update(dt) {
  if (state.msgT > 0) state.msgT -= dt;
  state.shake = Math.max(0, state.shake - dt * 2.6);
  if (state.pulseFx > 0) state.pulseFx = Math.max(0, state.pulseFx - dt * 1.5);
  for (const part of state.particles) {
    part.x += part.vx * dt;
    part.y += part.vy * dt;
    part.vy += 2.2 * dt;
    part.life -= dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) {
    f.y -= dt * 0.85;
    f.life -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  if (state.mode !== "play") return;
  state.time += dt;
  state.pulseCd = Math.max(0, state.pulseCd - dt);
  state.player.invuln = Math.max(0, state.player.invuln - dt);
  movePlayer(dt);
  moveSentries(dt);
  checkPickups();
}

function startRun() {
  audio.wake();
  state.score = 0;
  buildLevel(1);
  state.mode = "play";
  say("Find " + state.shards.length + " moon shards — follow the cyan glow", 3.2);
}

function advance() {
  audio.wake();
  if (state.mode === "title" || state.mode === "over") { startRun(); return; }
  if (state.mode === "clear") {
    buildLevel(state.level + 1);
    state.mode = "play";
    say("Level " + state.level + " — " + state.theme.name + ", deeper hedge", 3);
    return;
  }
  if (state.mode === "pause") state.mode = "play";
}

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
  audio.wake();
  if (key === "enter") { advance(); return; }
  if (key === "p" && (state.mode === "play" || state.mode === "pause")) {
    state.mode = state.mode === "play" ? "pause" : "play";
    return;
  }
  if (key === "r" && state.mode !== "title") {
    const level = state.level;
    const score = state.score;
    buildLevel(level);
    state.score = score;
    state.mode = "play";
    say("Level restarted — lantern relit");
    return;
  }
  if (key === "m") {
    state.muted = audio.toggleMute();
    say(state.muted ? "Sound off" : "Sound on", 1.4);
    return;
  }
  if (key === " " || key === "spacebar") { lanternPulse(); return; }
  if (key === "c") { toggleChalk(); return; }
  keys.add(key === "shift" ? "shift" : key);
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.key.toLowerCase());
});

canvas.addEventListener("pointerdown", (event) => {
  audio.wake();
  if (state.mode !== "play") { advance(); return; }
  const rect = canvas.getBoundingClientRect();
  const sx = ((event.clientX - rect.left) / rect.width) * VIEW.w;
  const sy = ((event.clientY - rect.top) / rect.height) * VIEW.h;
  if (sx > VIEW.playW || sy < VIEW.top) return;
  // Same camera clamp as the renderer, inverted to a world tile.
  const viewTilesX = VIEW.playW / VIEW.tile;
  const viewTilesY = (VIEW.h - VIEW.top) / VIEW.tile;
  let cx = state.player.x - viewTilesX / 2;
  let cy = state.player.y - viewTilesY / 2;
  cx = Math.max(-1.5, Math.min(state.grid.w - viewTilesX + 1.5, cx));
  cy = Math.max(-1.5, Math.min(state.grid.h - viewTilesY + 1.5, cy));
  if (state.grid.w < viewTilesX) cx = (state.grid.w - viewTilesX) / 2;
  if (state.grid.h < viewTilesY) cy = (state.grid.h - viewTilesY) / 2;
  const wx = cx + sx / VIEW.tile;
  const wy = cy + (sy - VIEW.top) / VIEW.tile;
  const cell = cellAt(state.maze,
    Math.max(0, Math.min(state.maze.cols - 1, Math.floor(wx / 2))),
    Math.max(0, Math.min(state.maze.rows - 1, Math.floor(wy / 2))));
  if (!cell) return;
  state.route = findPath(state.maze, playerCell(), cell).slice(1);
  if (state.route.length) {
    const c = cellCenter(cell);
    burst(c.x, c.y, ["#fbbf24"], 10, 1.6);
  }
});

// --- Screenshot staging -------------------------------------------------
// Real states of the real game, arranged deterministically: a seeded level,
// a walked route revealed on the map, pickups and sentries where play puts
// them. Frozen so the captured frame is the frame that was inspected.
function revealRoute(cells, radius) {
  for (const cell of cells) {
    const c = cellCenter(cell);
    revealAround(c.x, c.y, radius);
  }
}

function stageParticles(x, y, colors, count, seed) {
  const rng = makeRng(seed);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const d = 0.3 + rng() * 1.7;
    state.particles.push({
      x: x + Math.cos(a) * d,
      y: y + Math.sin(a) * d - rng() * 0.5,
      vx: 0, vy: 0,
      life: 1, maxLife: 1.25,
      size: 2.4 + rng() * 3.4,
      color: colors[i % colors.length],
    });
  }
}

function placePlayerAt(cell) {
  const c = cellCenter(cell);
  state.player.x = c.x;
  state.player.y = c.y;
  state.player.vx = 1.6;
  state.player.vy = 0;
  state.player.face = 1;
  state.player.cellKey = cell.y * state.maze.cols + cell.x;
}

function stageShot(n) {
  state.frozen = true;
  if (n === 1) {
    buildLevel(2, 20261212);
    state.theme = THEMES[0];
    const start = cellAt(state.maze, 0, state.maze.rows - 1);
    const toExit = findPath(state.maze, start, state.exit);
    const heroCell = toExit[Math.max(0, toExit.length - 5)];
    revealRoute(toExit.slice(0, toExit.length - 3), 1.7);
    revealRoute(findPath(state.maze, start, state.shards[0].cell), 1.6);
    state.shards[0].taken = true;
    state.shards[1].taken = true;
    placePlayerAt(heroCell);
    const sentryCell = toExit[Math.max(0, toExit.length - 9)];
    const sc = cellCenter(sentryCell);
    state.sentries = [{ x: sc.x, y: sc.y, path: [], repath: 9, stun: 0, phase: 1.3, speed: 3 }];
    state.time = 83;
    state.steps = 148;
    state.score = 1240;
    state.hearts = 3;
    state.stamina = 0.72;
    const pc = cellCenter(heroCell);
    stageParticles(pc.x, pc.y, ["#fde047", "#a5f3fc", "#86efac"], 30, 41);
    floater(pc.x, pc.y - 1.3, "one shard to go", "#a5f3fc", 25);
    say("2 of 3 shards — the Sun Gate is close", 9);
  } else if (n === 2) {
    buildLevel(3, 7683);
    state.theme = THEMES[1];
    const start = cellAt(state.maze, 0, state.maze.rows - 1);
    const shard = state.shards[1];
    revealRoute(findPath(state.maze, start, shard.cell), 1.8);
    revealRoute(findPath(state.maze, start, state.shards[0].cell), 1.6);
    state.shards[0].taken = true;
    state.shards[1].taken = true;
    placePlayerAt(shard.cell);
    const near = findPath(state.maze, shard.cell, start);
    const sc = cellCenter(near[Math.min(4, near.length - 1)]);
    state.sentries = [
      { x: sc.x, y: sc.y, path: [], repath: 9, stun: 0, phase: 2.1, speed: 3 },
      { x: sc.x + 5, y: sc.y - 3, path: [], repath: 9, stun: 2, phase: 4, speed: 3 },
    ];
    state.time = 121;
    state.steps = 203;
    state.score = 1615;
    state.hearts = 2;
    state.pulseFx = 0.55;
    const pc = cellCenter(shard.cell);
    stageParticles(pc.x, pc.y, ["#a5f3fc", "#67e8f9", "#fef9c3"], 52, 97);
    floater(pc.x, pc.y - 1.4, "+250  SHARD 2/3", "#a5f3fc", 30);
    say("Moon shard gathered — Gloom stunned by the pulse!", 9);
  } else if (n === 3) {
    buildLevel(4, 424242);
    state.theme = THEMES[3];
    const start = cellAt(state.maze, 0, state.maze.rows - 1);
    for (const shard of state.shards) {
      shard.taken = true;
      revealRoute(findPath(state.maze, start, shard.cell), 1.7);
    }
    state.gateOpen = true;
    const toExit = findPath(state.maze, start, state.exit);
    revealRoute(toExit, 1.7);
    const heroCell = toExit[Math.max(0, toExit.length - 4)];
    placePlayerAt(heroCell);
    const sc = cellCenter(toExit[Math.max(0, toExit.length - 8)]);
    state.sentries = [{ x: sc.x, y: sc.y, path: [], repath: 9, stun: 0, phase: 0.6, speed: 3.4 }];
    state.time = 156;
    state.steps = 261;
    state.score = 2280;
    state.stamina = 0.45;
    const gate = cellCenter(state.exit);
    stageParticles(gate.x, gate.y, ["#fde047", "#fbbf24", "#fff7cc"], 46, 123);
    const pc = cellCenter(heroCell);
    stageParticles(pc.x, pc.y, ["#fbbf24", "#fef9c3"], 22, 55);
    say("SUN GATE OPEN — run for the EXIT!", 9);
  } else {
    buildLevel(5, 909090);
    state.theme = THEMES[2];
    const start = cellAt(state.maze, 0, state.maze.rows - 1);
    for (const shard of state.shards) {
      shard.taken = true;
      revealRoute(findPath(state.maze, start, shard.cell), 1.9);
    }
    state.gateOpen = true;
    revealRoute(findPath(state.maze, start, state.exit), 1.9);
    placePlayerAt(state.exit);
    state.time = 189;
    state.steps = 318;
    state.score = 3410;
    state.lastBonus = 612;
    state.hearts = 2;
    state.mode = "clear";
    const gate = cellCenter(state.exit);
    stageParticles(gate.x, gate.y, ["#fde047", "#a5f3fc", "#86efac", "#f0abfc"], 70, 201);
  }
  if (n !== 4) state.mode = "play";
  state.msgT = 9;
}

const shotMatch = /shot([1-4])/.exec(window.location.hash || "");
if (shotMatch) {
  stageShot(Number(shotMatch[1]));
} else {
  buildLevel(1, 20261212);
  revealRoute(findPath(state.maze, cellAt(state.maze, 0, state.maze.rows - 1), state.exit), 2.2);
  state.mode = "title";
}

window.__wicklight = state;

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (!state.frozen) update(dt);
  drawScene(ctx, state, state.frozen ? 12.34 : nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
