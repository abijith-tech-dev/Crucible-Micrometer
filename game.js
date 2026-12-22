const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

const keys = new Set();

const gameState = {
  currentLevel: 1,
  status: "playing", // "playing" | "paused" | "won" | "lost"
  marble: {
    x: 140,
    y: 288,
    radius: 12,
    speed: 220,
    color: "#e2e8f0",
  },
  levers: [
    { id: 1, x: 110, y: 300, bridgeId: 1, active: false },
    { id: 2, x: 390, y: 250, bridgeId: 2, active: false },
    { id: 3, x: 710, y: 290, bridgeId: 3, active: false },
    { id: 4, x: 560, y: 375, bridgeId: 5, active: false },
  ],
  player: {
    leverIndex: 0,
    x: 110,
    y: 300,
    moveSpeed: 520,
    color: "#38bdf8",
  },
  dial: {
    x: 890,
    y: 110,
    radius: 28,
    angle: 0,
    isDragging: false,
    isHovered: false,
  },
  bridgeSettings: [
    { id: 1, x: 60, y: 300, width: 220, height: 14, tilt: 0 },
    { id: 2, x: 350, y: 250, width: 240, height: 14, tilt: 0 },
    { id: 3, x: 660, y: 290, width: 230, height: 14, tilt: 0 },
    { id: 4, x: 230, y: 390, width: 190, height: 14, tilt: 0 },
    { id: 5, x: 520, y: 375, width: 210, height: 14, tilt: 0 },
  ],
  waterLevel: {
    y: 520,
    minY: 270,
    maxY: 525,
    speed: 14, // pixels per second
  },
};

// Molten slag pools at the bottom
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

  if (!event.repeat && gameState.status === "playing") {
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      gameState.player.leverIndex = Math.max(0, gameState.player.leverIndex - 1);
    } else if (event.code === "ArrowRight" || event.code === "KeyD") {
      gameState.player.leverIndex = Math.min(
        gameState.levers.length - 1,
        gameState.player.leverIndex + 1
      );
    }
  }

  keys.add(event.code);
}

function handleKeyUp(event) {
  keys.delete(event.code);
}

function getCanvasCoords(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
  };
}

function applyDialToSelectedBridge() {
  const activeLever = gameState.levers[gameState.player.leverIndex];
  if (!activeLever) return;
  const bridge = gameState.bridgeSettings.find((b) => b.id === activeLever.bridgeId);
  if (bridge) {
    bridge.tilt = Math.sin(gameState.dial.angle) * 0.25;
  }
}

function handleMouseDown(event) {
  if (gameState.status !== "playing") return;
  const pos = getCanvasCoords(event);
  const { dial } = gameState;
  const dist = Math.hypot(pos.x - dial.x, pos.y - dial.y);

  if (dist <= dial.radius + 8) {
    dial.isDragging = true;
    dial.angle = Math.atan2(pos.y - dial.y, pos.x - dial.x);
    applyDialToSelectedBridge();
  }
}

function handleMouseMove(event) {
  const pos = getCanvasCoords(event);
  const { dial } = gameState;
  const dist = Math.hypot(pos.x - dial.x, pos.y - dial.y);
  dial.isHovered = dist <= dial.radius + 8;

  if (dial.isDragging && gameState.status === "playing") {
    dial.angle = Math.atan2(pos.y - dial.y, pos.x - dial.x);
    applyDialToSelectedBridge();
  }
}

function handleMouseUp() {
  gameState.dial.isDragging = false;
}

function update(dt) {
  if (gameState.status !== "playing") return;

  const { player, levers, waterLevel } = gameState;
  const targetLever = levers[player.leverIndex];
  if (targetLever) {
    const dx = targetLever.x - player.x;
    const dy = targetLever.y - player.y;
    const dist = Math.hypot(dx, dy);
    const step = player.moveSpeed * dt;

    if (dist <= step) {
      player.x = targetLever.x;
      player.y = targetLever.y;
    } else {
      player.x += (dx / dist) * step;
      player.y += (dy / dist) * step;
    }
  }

  // Rise water continuously, then reset for continuous observation
  waterLevel.y -= waterLevel.speed * dt;
  if (waterLevel.y < waterLevel.minY) {
    waterLevel.y = waterLevel.maxY;
  }

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life += dt * 0.6;
    if (p.life >= 1 || p.y < 60) {
      p.life = 0;
      p.x = Math.random() * LOGICAL_WIDTH;
      p.y = Math.min(waterLevel.y, 490) - Math.random() * 20;
    }
  }
}

function drawFoundryHall(time) {
  const bgGrad = ctx.createLinearGradient(0, 0, 0, LOGICAL_HEIGHT);
  bgGrad.addColorStop(0, "#12161f");
  bgGrad.addColorStop(0.55, "#1b2230");
  bgGrad.addColorStop(1, "#2a1814");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  ctx.fillStyle = "#161b26";
  for (let x = 40; x < LOGICAL_WIDTH; x += 160) {
    ctx.fillRect(x, 0, 28, LOGICAL_HEIGHT);
    ctx.fillStyle = "#242c3d";
    ctx.fillRect(x + 4, 0, 6, LOGICAL_HEIGHT);
    ctx.fillStyle = "#161b26";
  }

  ctx.fillStyle = "#111622";
  ctx.fillRect(0, 24, LOGICAL_WIDTH, 26);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 50);
  ctx.lineTo(LOGICAL_WIDTH, 50);
  ctx.stroke();

  ctx.strokeStyle = "#273246";
  ctx.lineWidth = 3;
  for (let x = 0; x < LOGICAL_WIDTH; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 24);
    ctx.lineTo(x + 30, 50);
    ctx.lineTo(x + 60, 24);
    ctx.stroke();
  }

  for (const c of crucibles) {
    const glow = ctx.createRadialGradient(c.streamX, 340, 10, c.streamX, 340, 220);
    glow.addColorStop(0, "rgba(255, 115, 29, 0.16)");
    glow.addColorStop(1, "rgba(255, 115, 29, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(c.streamX - 220, 80, 440, 440);
  }

  for (const c of crucibles) {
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
  for (const b of gameState.bridgeSettings) {
    ctx.save();
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate(b.tilt);
    ctx.translate(-cx, -cy);

    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x + 14, b.y);
    ctx.lineTo(b.x + 14, 50);
    ctx.moveTo(b.x + b.width - 14, b.y);
    ctx.lineTo(b.x + b.width - 14, 50);
    ctx.stroke();

    ctx.fillStyle = "#334155";
    ctx.fillRect(b.x, b.y, b.width, b.height);

    ctx.fillStyle = "#64748b";
    ctx.fillRect(b.x, b.y, b.width, 3);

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
    ctx.restore();
  }
}

function drawRisingWater(time) {
  const { waterLevel } = gameState;
  const waterHeight = LOGICAL_HEIGHT - waterLevel.y;
  if (waterHeight <= 0) return;

  const waterGrad = ctx.createLinearGradient(0, waterLevel.y, 0, LOGICAL_HEIGHT);
  waterGrad.addColorStop(0, "rgba(56, 189, 248, 0.42)");
  waterGrad.addColorStop(0.5, "rgba(14, 116, 144, 0.55)");
  waterGrad.addColorStop(1, "rgba(8, 47, 73, 0.72)");

  ctx.fillStyle = waterGrad;
  ctx.beginPath();
  ctx.moveTo(0, LOGICAL_HEIGHT);
  ctx.lineTo(0, waterLevel.y);

  for (let x = 0; x <= LOGICAL_WIDTH; x += 24) {
    const wave = Math.sin(x * 0.03 + time * 3.2) * 3;
    ctx.lineTo(x, waterLevel.y + wave);
  }

  ctx.lineTo(LOGICAL_WIDTH, LOGICAL_HEIGHT);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(186, 230, 253, 0.75)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= LOGICAL_WIDTH; x += 24) {
    const wave = Math.sin(x * 0.03 + time * 3.2) * 3;
    if (x === 0) ctx.moveTo(x, waterLevel.y + wave);
    else ctx.lineTo(x, waterLevel.y + wave);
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

function drawLevers() {
  gameState.levers.forEach((lever, index) => {
    const isSelected = index === gameState.player.leverIndex;

    // Lever base
    ctx.fillStyle = isSelected ? "#38bdf8" : "#475569";
    ctx.fillRect(lever.x - 10, lever.y - 6, 20, 6);

    // Lever arm
    ctx.strokeStyle = isSelected ? "#bae6fd" : "#94a3b8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lever.x, lever.y - 6);
    ctx.lineTo(lever.x + (lever.active ? 10 : -10), lever.y - 24);
    ctx.stroke();

    // Lever handle
    ctx.fillStyle = lever.active ? "#22c55e" : "#f59e0b";
    ctx.beginPath();
    ctx.arc(lever.x + (lever.active ? 10 : -10), lever.y - 24, 4, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawPlayer() {
  const { player } = gameState;
  const px = player.x;
  const py = player.y - 18;

  // Player body
  ctx.fillStyle = player.color;
  ctx.beginPath();
  ctx.arc(px, py, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawMarble() {
  const { marble } = gameState;
  ctx.fillStyle = marble.color;
  ctx.beginPath();
  ctx.arc(marble.x, marble.y, marble.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawDial() {
  const { dial } = gameState;

  // Outer housing
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.beginPath();
  ctx.arc(dial.x, dial.y, dial.radius + 8, 0, Math.PI * 2);
  ctx.fill();

  // Tick marks around dial
  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(dial.x + Math.cos(a) * (dial.radius + 2), dial.y + Math.sin(a) * (dial.radius + 2));
    ctx.lineTo(dial.x + Math.cos(a) * (dial.radius + 6), dial.y + Math.sin(a) * (dial.radius + 6));
    ctx.stroke();
  }

  // Dial knob
  ctx.fillStyle = dial.isDragging ? "#38bdf8" : dial.isHovered ? "#334155" : "#1e293b";
  ctx.beginPath();
  ctx.arc(dial.x, dial.y, dial.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = dial.isDragging || dial.isHovered ? "#7dd3fc" : "#64748b";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Indicator line
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(dial.x, dial.y);
  ctx.lineTo(
    dial.x + Math.cos(dial.angle) * (dial.radius - 5),
    dial.y + Math.sin(dial.angle) * (dial.radius - 5)
  );
  ctx.stroke();

  // Label
  ctx.fillStyle = "#cbd5e1";
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Bridge Dial", dial.x, dial.y + dial.radius + 20);
  ctx.textAlign = "left";
}

function drawHUD() {
  const waterPct = Math.round(
    ((gameState.waterLevel.maxY - gameState.waterLevel.y) /
      (gameState.waterLevel.maxY - gameState.waterLevel.minY)) *
      100
  );

  ctx.fillStyle = "rgba(15, 23, 42, 0.75)";
  ctx.fillRect(12, 12, 290, 64);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "13px system-ui, sans-serif";
  ctx.fillText(`Level ${gameState.currentLevel}  |  Status: ${gameState.status}`, 22, 31);

  ctx.fillStyle = "#94a3b8";
  ctx.fillText(
    `Water: ${Math.max(0, Math.min(100, waterPct))}%  |  A/D or Arrows: Move between levers`,
    22,
    51
  );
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
  drawLevers();
  drawRisingWater(time);
  drawParticles();
  drawMarble();
  drawPlayer();
  drawDial();
  drawHUD();

  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("resize", resizeCanvas);
canvas.addEventListener("mousedown", handleMouseDown);
window.addEventListener("mousemove", handleMouseMove);
window.addEventListener("mouseup", handleMouseUp);

resizeCanvas();
requestAnimationFrame(gameLoop);
