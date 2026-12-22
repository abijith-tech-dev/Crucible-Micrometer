const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

const keys = new Set();

const player = {
  x: 140,
  y: 288,
  radius: 12,
  speed: 220,
  color: "#e2e8f0",
};

// Narrow bridges spanning the smelting hall
const bridges = [
  { x: 60, y: 300, width: 220, height: 14 },
  { x: 350, y: 250, width: 240, height: 14 },
  { x: 660, y: 290, width: 230, height: 14 },
  { x: 230, y: 390, width: 190, height: 14 },
  { x: 520, y: 375, width: 210, height: 14 },
];

// Molten slag pools at the bottom and elevated trough
const slagPools = [
  { x: 0, y: 492, width: 320, height: 48 },
  { x: 410, y: 498, width: 260, height: 42 },
  { x: 740, y: 490, width: 220, height: 50 },
];

// Overhead crucibles pouring molten slag
const crucibles = [
  { x: 180, y: 78, streamX: 180, targetY: 492 },
  { x: 530, y: 68, streamX: 530, targetY: 498 },
  { x: 830, y: 82, streamX: 830, targetY: 490 },
];

// Rising water state
const water = {
  y: 520,
  minY: 270,
  maxY: 525,
  speed: 14, // pixels per second
};

// Sparks & steam particles
const particles = Array.from({ length: 45 }, () => ({
  x: Math.random() * LOGICAL_WIDTH,
  y: 120 + Math.random() * 380,
  vx: (Math.random() - 0.5) * 35,
  vy: -20 - Math.random() * 45,
  size: 1.5 + Math.random() * 2.5,
  life: Math.random(),
  kind: Math.random() > 0.35 ? "spark" : "steam",
}));

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = LOGICAL_WIDTH * dpr;
  canvas.height = LOGICAL_HEIGHT * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function handleKeyDown(event) {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
    event.preventDefault();
  }
  keys.add(event.code);
}

function handleKeyUp(event) {
  keys.delete(event.code);
}

function update(dt) {
  let dx = 0;
  let dy = 0;

  if (keys.has("ArrowLeft") || keys.has("KeyA")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("KeyD")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("KeyW")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("KeyS")) dy += 1;

  if (dx !== 0 && dy !== 0) {
    const inv = 1 / Math.SQRT2;
    dx *= inv;
    dy *= inv;
  }

  player.x += dx * player.speed * dt;
  player.y += dy * player.speed * dt;

  player.x = Math.max(player.radius, Math.min(LOGICAL_WIDTH - player.radius, player.x));
  player.y = Math.max(player.radius, Math.min(LOGICAL_HEIGHT - player.radius, player.y));

  // Rise water continuously, then reset for continuous observation
  water.y -= water.speed * dt;
  if (water.y < water.minY) {
    water.y = water.maxY;
  }

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life += dt * 0.6;
    if (p.life >= 1 || p.y < 60) {
      p.life = 0;
      p.x = Math.random() * LOGICAL_WIDTH;
      p.y = Math.min(water.y, 490) - Math.random() * 20;
    }
  }
}

function drawFoundryHall(time) {
  // Background wall gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  bgGrad.addColorStop(0, "#12161f");
  bgGrad.addColorStop(0.55, "#1b2230");
  bgGrad.addColorStop(1, "#2a1814");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Back wall vertical steel columns
  ctx.fillStyle = "#161b26";
  for (let x = 40; x < LOGICAL_WIDTH; x += 160) {
    ctx.fillRect(x, 0, 28, LOGICAL_HEIGHT);
    ctx.fillStyle = "#242c3d";
    ctx.fillRect(x + 4, 0, 6, LOGICAL_HEIGHT);
    ctx.fillStyle = "#161b26";
  }

  // Overhead gantry beams
  ctx.fillStyle = "#111622";
  ctx.fillRect(0, 24, LOGICAL_WIDTH, 26);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 50);
  ctx.lineTo(LOGICAL_WIDTH, 50);
  ctx.stroke();

  // Diagonal truss bracing
  ctx.strokeStyle = "#273246";
  ctx.lineWidth = 3;
  for (let x = 0; x < LOGICAL_WIDTH; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 24);
    ctx.lineTo(x + 30, 50);
    ctx.lineTo(x + 60, 24);
    ctx.stroke();
  }

  // Warm furnace glow on walls
  for (const c of crucibles) {
    const glow = ctx.createRadialGradient(c.streamX, 340, 10, c.streamX, 340, 220);
    glow.addColorStop(0, "rgba(255, 115, 29, 0.16)");
    glow.addColorStop(1, "rgba(255, 115, 29, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(c.streamX - 220, 80, 440, 440);
  }

  // Crucibles & pouring molten slag streams
  for (const c of crucibles) {
    // Crucible body
    ctx.fillStyle = "#293245";
    ctx.beginPath();
    ctx.moveTo(c.x - 30, c.y - 24);
    ctx.lineTo(c.x + 30, c.y - 24);
    ctx.lineTo(c.x + 20, c.y + 16);
    ctx.lineTo(c.x - 20, c.y + 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Molten slag stream
    const wobble = Math.sin(time * 6 + c.x) * 2.5;
    const streamGrad = ctx.createLinearGradient(c.streamX, c.y + 16, c.streamX, c.targetY);
    streamGrad.addColorStop(0, "#fef08a");
    streamGrad.addColorStop(0.35, "#fb923c");
    streamGrad.addColorStop(1, "#ea580c");

    ctx.strokeStyle = streamGrad;
    ctx.lineWidth = 8 + Math.sin(time * 9 + c.x) * 1.5;
    ctx.beginPath();
    ctx.moveTo(c.streamX, c.y + 16);
    ctx.quadraticCurveTo(c.streamX + wobble, (c.y + c.targetY) * 0.5, c.streamX, c.targetY);
    ctx.stroke();
  }
}

function drawMoltenSlag(time) {
  for (const pool of slagPools) {
    const grad = ctx.createLinearGradient(0, pool.y, 0, pool.y + pool.height);
    grad.addColorStop(0, "#fde047");
    grad.addColorStop(0.25, "#f97316");
    grad.addColorStop(0.75, "#c2410c");
    grad.addColorStop(1, "#7c2d12");

    ctx.fillStyle = grad;
    ctx.fillRect(pool.x, pool.y, pool.width, pool.height);

    // Animated slag crust/bubbles
    ctx.fillStyle = "rgba(254, 240, 138, 0.75)";
    for (let bx = pool.x + 18; bx < pool.x + pool.width - 15; bx += 38) {
      const pulse = Math.sin(time * 3.5 + bx * 0.1) * 2.5;
      ctx.beginPath();
      ctx.arc(bx, pool.y + 8, Math.max(2, 4 + pulse), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBridges() {
  for (const b of bridges) {
    // Support cables/struts
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x + 14, b.y);
    ctx.lineTo(b.x + 14, 50);
    ctx.moveTo(b.x + b.width - 14, b.y);
    ctx.lineTo(b.x + b.width - 14, 50);
    ctx.stroke();

    // Bridge deck
    ctx.fillStyle = "#334155";
    ctx.fillRect(b.x, b.y, b.width, b.height);

    // Top grate highlight
    ctx.fillStyle = "#64748b";
    ctx.fillRect(b.x, b.y, b.width, 3);

    // Safety railing
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y - 16);
    ctx.lineTo(b.x + b.width, b.y - 16);
    for (let rx = b.x; rx <= b.x + b.width; rx += 28) {
      ctx.moveTo(rx, b.y);
      ctx.lineTo(rx, b.y - 16);
    }
    ctx.stroke();
  }
}

function drawRisingWater(time) {
  const waterHeight = LOGICAL_HEIGHT - water.y;
  if (waterHeight <= 0) return;

  const waterGrad = ctx.createLinearGradient(0, water.y, 0, LOGICAL_HEIGHT);
  waterGrad.addColorStop(0, "rgba(56, 189, 248, 0.42)");
  waterGrad.addColorStop(0.5, "rgba(14, 116, 144, 0.55)");
  waterGrad.addColorStop(1, "rgba(8, 47, 73, 0.72)");

  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.moveTo(0, LOGICAL_HEIGHT);
  ctx.lineTo(0, water.y);

  for (let x = 0; x <= LOGICAL_WIDTH; x += 24) {
    const wave = Math.sin(x * 0.03 + time * 3.2) * 3;
    ctx.lineTo(x, water.y + wave);
  }

  ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Water surface foam/highlight
  ctx.strokeStyle = "rgba(186, 230, 253, 0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= LOGICAL_WIDTH; x += 24) {
    const wave = Math.sin(x * 0.03 + time * 3.2) * 3;
    if (x === 0) ctx.moveTo(x, water.y + wave);
    else ctx.lineTo(x, water.y + wave);
  }
  ctx.stroke();
}

function drawParticles() {
  for (const p of particles) {
    const alpha = 1 - p.life;
    if (p.kind === "spark") {
      ctx.fillStyle = `rgba(253, 186, 116, ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(203, 213, 225, ${alpha * 0.25})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPlayer() {
  ctx.fillStyle = player.color;
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawHUD() {
  ctx.fillStyle = "rgba(15, 23, 42, 0.7)";
  ctx.fillRect(12, 12, 260, 48);
  ctx.fillStyle = "#e2e8f0";
  ctx.font = "13px system-ui, sans-serif";
  ctx.fillText("Foundry Smelting Hall", 22, 31);
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("Move: WASD / Arrow Keys", 22, 49);
}

let lastTime = performance.now();

function gameLoop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const time = now / 1000;

  update(dt);

  ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  drawFoundryHall(time);
  drawMoltenSlag(time);
  drawBridges();
  drawRisingWater(time);
  drawParticles();
  drawPlayer();
  drawHUD();

  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("resize", resizeCanvas);

resizeCanvas();
requestAnimationFrame(gameLoop);
