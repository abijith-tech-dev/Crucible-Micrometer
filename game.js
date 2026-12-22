const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

const keys = new Set();

const gameState = {
  currentLevel: 1,
  status: "playing", // "playing" | "paused" | "won" | "lost"
  marble: {
    x: 275,
    y: 280,
    vx: 90,
    vy: 0,
    radius: 12,
    rollSpeed: 95,
    angle: 0,
    color: "#e2e8f0",
  },
  levers: [
    { id: 1, x: 300, y: 310, bridgeId: 1, active: false },
  ],
  player: {
    leverIndex: 0,
    x: 300,
    y: 310,
    moveSpeed: 520,
    color: "#38bdf8",
  },
  dial: {
    x: 845,
    y: 96,
    width: 150,
    height: 44,
    step: 0,
    minSteps: -10,
    maxSteps: 10,
    stepSize: 0.02, // radians per micrometer step
    isDragging: false,
    isHovered: false,
    dragStartX: 0,
    dragStartStep: 0,
  },
  bridgeSettings: [
    { id: 1, x: 260, y: 310, width: 420, height: 14, tilt: -0.06, targetTilt: 0, step: -3 },
  ],
  waterLevel: {
    y: 525,
    minY: 270,
    maxY: 525,
    interval: 10,
    countdown: 10,
    stepAmount: 28,
  },
  coolingCrusts: [
    { x: 245, y: 246, width: 34, height: 24 },
    { x: 525, y: 276, width: 34, height: 24 },
  ],
  collisions: {
    marbleBridge: null,
    marbleLever: null,
    marbleSlag: false,
    playerBridge: null,
    playerLever: null,
    playerSlag: false,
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

  if (!event.repeat && event.code === "KeyR") {
    loadLevel(gameState.currentLevel);
  }

  if (!event.repeat && gameState.status === "playing") {
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      gameState.player.leverIndex = Math.max(0, gameState.player.leverIndex - 1);
      syncDialFromSelectedBridge();
    } else if (event.code === "ArrowRight" || event.code === "KeyD") {
      gameState.player.leverIndex = Math.min(
        gameState.levers.length - 1,
        gameState.player.leverIndex + 1
      );
      syncDialFromSelectedBridge();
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

function isBridgeAligned(bridge) {
  return Math.abs(bridge.tilt - bridge.targetTilt) <= 0.025;
}

function isLeverSubmerged(lever) {
  return Boolean(lever && gameState.waterLevel.y <= lever.y - 6);
}

function getSelectedBridge() {
  const activeLever = gameState.levers[gameState.player.leverIndex];
  if (!activeLever) return null;
  return gameState.bridgeSettings.find((b) => b.id === activeLever.bridgeId) || null;
}

function syncDialFromSelectedBridge() {
function applyDialToSelectedBridge() {
  const bridge = getSelectedBridge();
  if (bridge) {
    gameState.dial.step = bridge.step;
  }
}

function circleRectIntersects(cx, cy, cr, rx, ry, rw, rh) {
  const closestX = Math.max(rx, Math.min(cx, rx + rw));
  const closestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy <= cr * cr;
}

function checkCollisions() {
  const { marble, player, bridgeSettings, levers, collisions } = gameState;
  const playerRadius = 9;
  const playerCenterY = player.y - 18;

  collisions.marbleBridge = null;
  collisions.playerBridge = null;
  for (const b of bridgeSettings) {
    if (circleRectIntersects(marble.x, marble.y, marble.radius, b.x, b.y, b.width, b.height)) {
      collisions.marbleBridge = b.id;
    }
    if (circleRectIntersects(player.x, playerCenterY, playerRadius, b.x, b.y, b.width, b.height)) {
      collisions.playerBridge = b.id;
    }
  }

  collisions.marbleLever = null;
  collisions.playerLever = null;
  for (const l of levers) {
    if (circleRectIntersects(marble.x, marble.y, marble.radius, l.x - 10, l.y - 24, 20, 24)) {
      collisions.marbleLever = l.id;
    }
    if (circleRectIntersects(player.x, playerCenterY, playerRadius, l.x - 10, l.y - 24, 20, 24)) {
      collisions.playerLever = l.id;
    }
  }

  collisions.marbleSlag = slagPools.some((s) =>
    circleRectIntersects(marble.x, marble.y, marble.radius, s.x, s.y, s.width, s.height)
  );
  collisions.playerSlag = slagPools.some((s) =>
    circleRectIntersects(player.x, playerCenterY, playerRadius, s.x, s.y, s.width, s.height)
  );
}
function applyDialToSelectedBridge() {
  const activeLever = gameState.levers[gameState.player.leverIndex];
  if (!activeLever || isLeverSubmerged(activeLever)) return;
  const bridge = getSelectedBridge();
  if (bridge) {
    bridge.step = gameState.dial.step;
    bridge.tilt = gameState.dial.step * gameState.dial.stepSize;
  }
}

function setMicrometerStep(newStep) {
  const { dial } = gameState;
  dial.step = Math.max(dial.minSteps, Math.min(dial.maxSteps, Math.round(newStep)));
  applyDialToSelectedBridge();
}

function isInsideMicrometer(pos) {
  const { dial } = gameState;
  return (
    pos.x >= dial.x - dial.width / 2 - 10 &&
    pos.x <= dial.x + dial.width / 2 + 10 &&
    pos.y >= dial.y - dial.height / 2 - 10 &&
    pos.y <= dial.y + dial.height / 2 + 10
  );
}

function handleMouseDown(event) {
  const pos = getCanvasCoords(event);

  if (gameState.status === "won" || gameState.status === "lost") {
    const btnX = LOGICAL_WIDTH / 2 - 70;
    const btnY = LOGICAL_HEIGHT / 2 + 18;
    const btnW = 140;
    const btnH = 36;
    if (pos.x >= btnX && pos.x <= btnX + btnW && pos.y >= btnY && pos.y <= btnY + btnH) {
      loadLevel(gameState.status === "won" ? 1 : gameState.currentLevel);
    }
    return;
  }

  if (gameState.status !== "playing") return;
  const { dial } = gameState;

  if (isInsideMicrometer(pos)) {
    dial.isDragging = true;
    dial.dragStartX = pos.x;
    dial.dragStartStep = dial.step;
  }
}

function handleMouseMove(event) {
  const pos = getCanvasCoords(event);
  const { dial } = gameState;
  dial.isHovered = isInsideMicrometer(pos);

  if (dial.isDragging && gameState.status === "playing") {
    const deltaSteps = (pos.x - dial.dragStartX) / 8;
    setMicrometerStep(dial.dragStartStep + deltaSteps);
  }
}

function handleMouseUp() {
  gameState.dial.isDragging = false;
}

function handleWheel(event) {
  if (gameState.status !== "playing") return;
  const pos = getCanvasCoords(event);
  if (isInsideMicrometer(pos)) {
    event.preventDefault();
    const dir = event.deltaY < 0 ? 1 : -1;
    setMicrometerStep(gameState.dial.step + dir);
  }
}

function loadLevel(levelNumber) {
  gameState.currentLevel = levelNumber;
  gameState.status = "playing";

  if (levelNumber === 1) {
    gameState.marble.x = 275;
    gameState.marble.y = 280;
    gameState.marble.vx = 90;
    gameState.marble.vy = 0;
    gameState.marble.rollSpeed = 95;
    gameState.bridgeSettings = [
      { id: 1, x: 260, y: 310, width: 420, height: 14, tilt: -0.06, targetTilt: 0, step: -3 },
    ];
    gameState.levers = [{ id: 1, x: 300, y: 310, bridgeId: 1, active: false }];
    gameState.coolingCrusts = [];
    gameState.waterLevel = { y: 525, minY: 270, maxY: 525, interval: 10, countdown: 10, stepAmount: 24 };
  } else {
    gameState.marble.x = 75;
    gameState.marble.y = 220;
    gameState.marble.vx = 100;
    gameState.marble.vy = 0;
    gameState.marble.rollSpeed = 105;
    gameState.bridgeSettings = [
      { id: 1, x: 60, y: 250, width: 200, height: 14, tilt: -0.04, targetTilt: 0, step: -2 },
      { id: 2, x: 290, y: 280, width: 200, height: 14, tilt: 0.04, targetTilt: 0, step: 2 },
      { id: 3, x: 520, y: 310, width: 200, height: 14, tilt: -0.04, targetTilt: 0, step: -2 },
      { id: 4, x: 740, y: 340, width: 170, height: 14, tilt: 0.04, targetTilt: 0, step: 2 },
    ];
    gameState.levers = [
      { id: 1, x: 100, y: 250, bridgeId: 1, active: false },
      { id: 2, x: 330, y: 280, bridgeId: 2, active: false },
      { id: 3, x: 560, y: 310, bridgeId: 3, active: false },
      { id: 4, x: 780, y: 340, bridgeId: 4, active: false },
    ];
    gameState.coolingCrusts = [
      { x: 465, y: 256, width: 24, height: 20 },
    ];
    gameState.waterLevel = { y: 525, minY: 260, maxY: 525, interval: 10, countdown: 10, stepAmount: 20 };
  }

  gameState.player.leverIndex = 0;
  gameState.player.x = gameState.levers[0].x;
  gameState.player.y = gameState.levers[0].y;
  syncDialFromSelectedBridge();
}

function update(dt) {
  if (gameState.status !== "playing") return;

  const { player, levers, waterLevel, coolingCrusts } = gameState;
  const targetLever = levers[player.leverIndex];
  if (targetLever) {
    const dx = targetLever.x - player.x;
    const dy = targetLever.y - player.y;
    const dist = Math.hypot(dx, dy);
    const step = player.moveSpeed * dt;

    let nextPx = player.x;
    let nextPy = player.y;
    if (dist <= step) {
      nextPx = targetLever.x;
      nextPy = targetLever.y;
    } else {
      nextPx = player.x + (dx / dist) * step;
      nextPy = player.y + (dy / dist) * step;
    }

    // Block player movement if a cooling slag crust is in the way, forcing reposition
    const blockedByCrust = coolingCrusts.some((c) =>
      circleRectIntersects(nextPx, nextPy - 18, 9, c.x, c.y, c.width, c.height)
    );
    if (!blockedByCrust) {
      player.x = nextPx;
      player.y = nextPy;
    } else {
      // Push player back slightly to force repositioning to another lever
      player.leverIndex = Math.max(0, player.leverIndex - 1);
    }
  }

  // Raise water level every 10 seconds
  waterLevel.countdown -= dt;
  if (waterLevel.countdown <= 0) {
    waterLevel.countdown += waterLevel.interval;
    waterLevel.y = Math.max(waterLevel.minY, waterLevel.y - waterLevel.stepAmount);
  }

  // Marble rolling & gravity across bridges
  const { marble, bridgeSettings } = gameState;
  const gravity = 420;
  marble.vy += gravity * dt;

  const nextX = marble.x + marble.vx * dt;
  const nextY = marble.y + marble.vy * dt;

  let onAlignedBridge = false;
  for (const b of bridgeSettings) {
    if (nextX >= b.x && nextX <= b.x + b.width) {
      const surfaceY = b.y - marble.radius;
      if (marble.y <= surfaceY + 6 && nextY >= surfaceY && marble.vy >= 0) {
        if (isBridgeAligned(b)) {
          marble.y = surfaceY;
          marble.vy = 0;
          marble.vx = marble.rollSpeed;
          onAlignedBridge = true;
          break;
        }
      }
    }
  }

  marble.x = nextX;
  if (!onAlignedBridge) {
    marble.y = nextY;
  }
  marble.angle += (marble.vx * dt) / marble.radius;

  // Advance to Level 2 when the marble crosses Bridge 1 in Level 1
  if (gameState.currentLevel === 1) {
    const b1 = bridgeSettings[0];
    if (b1 && marble.x >= b1.x + b1.width && isBridgeAligned(b1)) {
      loadLevel(2);
      return;
    }
  } else if (gameState.currentLevel === 2) {
    const lastBridge = bridgeSettings[bridgeSettings.length - 1];
    if (lastBridge && marble.x >= lastBridge.x + lastBridge.width && isBridgeAligned(lastBridge)) {
      gameState.status = "won";
      return;
    }
  }

  // Reset marble if it falls below the hall or crosses the far right
  if (marble.y > LOGICAL_HEIGHT + marble.radius || marble.x > LOGICAL_WIDTH + marble.radius) {
    marble.x = 275;
    marble.y = 280;
    marble.vx = marble.rollSpeed;
    marble.vy = 0;
  }

  checkCollisions();

  if (gameState.collisions.marbleSlag || gameState.levers.every(isLeverSubmerged)) {
    gameState.status = "lost";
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

function drawCoolingCrusts() {
  for (const c of gameState.coolingCrusts) {
    ctx.fillStyle = "#292524";
    ctx.fillRect(c.x, c.y, c.width, c.height);

    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(c.x, c.y, c.width, c.height);

    // Glowing cooling cracks
    ctx.beginPath();
    ctx.moveTo(c.x + 5, c.y + 5);
    ctx.lineTo(c.x + c.width * 0.5, c.y + c.height * 0.6);
    ctx.lineTo(c.x + c.width - 6, c.y + 8);
    ctx.stroke();
  }
}

function drawBridges() {
  for (const b of gameState.bridgeSettings) {
    const aligned = isBridgeAligned(b);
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

    ctx.fillStyle = aligned ? "#22c55e" : "#f59e0b";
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
    const submerged = isLeverSubmerged(lever);

    // Lever base
    ctx.fillStyle = submerged ? "#334155" : isSelected ? "#38bdf8" : "#475569";
    ctx.fillRect(lever.x - 10, lever.y - 6, 20, 6);

    // Lever arm
    ctx.strokeStyle = submerged ? "#475569" : isSelected ? "#bae6fd" : "#94a3b8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lever.x, lever.y - 6);
    ctx.lineTo(lever.x + (lever.active ? 10 : -10), lever.y - 24);
    ctx.stroke();

    // Lever handle
    ctx.fillStyle = submerged ? "#64748b" : lever.active ? "#22c55e" : "#f59e0b";
    ctx.beginPath();
    ctx.arc(lever.x + (lever.active ? 10 : -10), lever.y - 24, 4, 0, Math.PI * 2);
    ctx.fill();

    if (submerged) {
      ctx.fillStyle = "#f87171";
      ctx.font = "10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SUBMERGED", lever.x, lever.y - 30);
      ctx.textAlign = "left";
    }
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
  ctx.save();
  ctx.translate(marble.x, marble.y);
  ctx.rotate(marble.angle);

  ctx.fillStyle = marble.color;
  ctx.beginPath();
  ctx.arc(0, 0, marble.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Rolling indicator stripe
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-marble.radius + 3, 0);
  ctx.lineTo(marble.radius - 3, 0);
  ctx.stroke();

  ctx.restore();
}

function drawDial() {
  const { dial } = gameState;
  const left = dial.x - dial.width / 2;
  const top = dial.y - dial.height / 2;

  // Housing panel
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fillRect(left - 10, top - 16, dial.width + 20, dial.height + 38);
  ctx.strokeStyle = dial.isDragging || dial.isHovered ? "#38bdf8" : "#334155";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(left - 10, top - 16, dial.width + 20, dial.height + 38);

  // Micrometer sleeve (fixed barrel with linear scale)
  const sleeveW = dial.width * 0.52;
  ctx.fillStyle = "#1e293b";
  ctx.fillRect(left, dial.y - 10, sleeveW, 20);
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 1;
  ctx.strokeRect(left, dial.y - 10, sleeveW, 20);

  // Sleeve graduations
  ctx.strokeStyle = "#94a3b8";
  for (let i = 0; i <= 10; i++) {
    const gx = left + 6 + (i / 10) * (sleeveW - 12);
    const tickH = i % 5 === 0 ? 8 : 4;
    ctx.beginPath();
    ctx.moveTo(gx, dial.y - 10);
    ctx.lineTo(gx, dial.y - 10 + tickH);
    ctx.stroke();
  }

  // Sliding screw-thimble
  const norm = (dial.step - dial.minSteps) / (dial.maxSteps - dial.minSteps);
  const thimbleX = left + sleeveW - 10 + norm * 16;
  const thimbleW = 46;

  ctx.fillStyle = dial.isDragging ? "#0284c7" : dial.isHovered ? "#475569" : "#334155";
  ctx.fillRect(thimbleX, dial.y - 15, thimbleW, 30);
  ctx.strokeStyle = dial.isDragging || dial.isHovered ? "#7dd3fc" : "#94a3b8";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(thimbleX, dial.y - 15, thimbleW, 30);

  // Knurled thimble lines
  ctx.strokeStyle = "rgba(226, 232, 240, 0.35)";
  ctx.lineWidth = 1;
  for (let kx = thimbleX + 6; kx < thimbleX + thimbleW - 4; kx += 5) {
    ctx.beginPath();
    ctx.moveTo(kx, dial.y - 13);
    ctx.lineTo(kx, dial.y + 13);
    ctx.stroke();
  }

  // Label & step readout
  const activeLever = gameState.levers[gameState.player.leverIndex];
  const submerged = isLeverSubmerged(activeLever);
  const selectedBridge = getSelectedBridge();
  const aligned = selectedBridge ? isBridgeAligned(selectedBridge) : false;
  const alignVal = (dial.step * dial.stepSize).toFixed(2);
  ctx.fillStyle = submerged ? "#f87171" : aligned ? "#4ade80" : "#e2e8f0";
  ctx.font = "11px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(
    submerged
      ? `Lever ${activeLever?.id ?? "-"}: SUBMERGED`
      : aligned
      ? `Bridge ${selectedBridge.id}: ALIGNED`
      : `Bridge ${selectedBridge?.id ?? "-"}: ${alignVal} rad`,
    dial.x,
    top - 4
  );
  ctx.fillStyle = "#94a3b8";
  ctx.fillText("Drag or Scroll", dial.x, top + dial.height + 14);
  ctx.textAlign = "left";
}

function drawLevel1Guidance() {
  if (gameState.currentLevel !== 1) return;

  const bridge = getSelectedBridge();
  const aligned = bridge ? isBridgeAligned(bridge) : false;

  const boxW = 420;
  const boxH = 56;
  const boxX = (LOGICAL_WIDTH - boxW) / 2;
  const boxY = 66;

  ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = aligned ? "#22c55e" : "#38bdf8";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.textAlign = "center";
  ctx.fillStyle = aligned ? "#4ade80" : "#e2e8f0";
  ctx.font = "bold 13px system-ui, sans-serif";
  ctx.fillText(
    aligned
      ? "Bridge aligned! Watch the marble roll across."
      : "Level 1: Calibrate the Bridge",
    LOGICAL_WIDTH / 2,
    boxY + 22
  );

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "12px system-ui, sans-serif";
  ctx.fillText(
    aligned
      ? "Keep the bridge level until the marble reaches the other side."
      : "Drag or scroll the Micrometer Dial (top-right) until the bridge turns green.",
    LOGICAL_WIDTH / 2,
    boxY + 42
  );
  ctx.textAlign = "left";
}

function drawHUD() {
  const waterPct = Math.round(
    ((gameState.waterLevel.maxY - gameState.waterLevel.y) /
      (gameState.waterLevel.maxY - gameState.waterLevel.minY)) *
      100
  );
  const alignedCount = gameState.bridgeSettings.filter(isBridgeAligned).length;
  const totalBridges = gameState.bridgeSettings.length;
  const surgeSec = Math.ceil(Math.max(0, gameState.waterLevel.countdown));

  const anySubmerged = gameState.levers.some(isLeverSubmerged);
  let warningText = "Warnings: None";
  let warningColor = "#64748b";
  if (gameState.collisions.marbleSlag) {
    warningText = "WARNING: Marble hit molten slag!";
    warningColor = "#f87171";
  } else if (anySubmerged) {
    warningText = "WARNING: Lever submerged!";
    warningColor = "#f87171";
  } else if (surgeSec <= 3) {
    warningText = `WARNING: Water surge in ${surgeSec}s!`;
    warningColor = "#fbbf24";
  }

  ctx.fillStyle = "rgba(15, 23, 42, 0.8)";
  ctx.fillRect(12, 12, 360, 92);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 1;
  ctx.strokeRect(12, 12, 360, 92);

  ctx.fillStyle = "#e2e8f0";
  ctx.font = "13px system-ui, sans-serif";
  ctx.fillText(
    `Level ${gameState.currentLevel}  |  Aligned: ${alignedCount}/${totalBridges}  |  Status: ${gameState.status}`,
    22,
    31
  );

  ctx.fillStyle = "#94a3b8";
  ctx.fillText(
    `Water: ${Math.max(0, Math.min(100, waterPct))}% (Surge in ${surgeSec}s)  |  A/D: Levers`,
    22,
    51
  );

  const { collisions } = gameState;
  const marbleHit = collisions.marbleSlag
    ? "Slag"
    : collisions.marbleBridge
    ? `Bridge ${collisions.marbleBridge}`
    : collisions.marbleLever
    ? `Lever ${collisions.marbleLever}`
    : "None";
  const playerHit = collisions.playerLever
    ? `Lever ${collisions.playerLever}`
    : collisions.playerBridge
    ? `Bridge ${collisions.playerBridge}`
    : "None";

  ctx.fillStyle = "#38bdf8";
  ctx.fillText(`Marble: ${marbleHit}  |  Player: ${playerHit}`, 22, 71);

  ctx.fillStyle = warningColor;
  ctx.fillText(warningText, 22, 91);

  if (gameState.status === "won" || gameState.status === "lost") {
    const isWin = gameState.status === "won";
    const cardW = 380;
    const cardH = 140;
    const cardX = LOGICAL_WIDTH / 2 - cardW / 2;
    const cardY = LOGICAL_HEIGHT / 2 - cardH / 2;

    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.fillRect(cardX, cardY, cardW, cardH);
    ctx.strokeStyle = isWin ? "#22c55e" : "#ef4444";
    ctx.lineWidth = 2;
    ctx.strokeRect(cardX, cardY, cardW, cardH);

    ctx.textAlign = "center";
    ctx.fillStyle = isWin ? "#4ade80" : "#f87171";
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.fillText(isWin ? "Victory! Foundry Cleared" : "Foundry Lost!", LOGICAL_WIDTH / 2, cardY + 36);

    ctx.fillStyle = "#cbd5e1";
    ctx.font = "13px system-ui, sans-serif";
    ctx.fillText(
      isWin ? "All bridges calibrated and crossed." : "The marble fell into the molten slag.",
      LOGICAL_WIDTH / 2,
      cardY + 62
    );

    // Instant Restart button
    const btnX = LOGICAL_WIDTH / 2 - 70;
    const btnY = LOGICAL_HEIGHT / 2 + 18;
    const btnW = 140;
    const btnH = 36;
    ctx.fillStyle = isWin ? "#16a34a" : "#dc2626";
    ctx.fillRect(btnX, btnY, btnW, btnH);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 14px system-ui, sans-serif";
    ctx.fillText("Restart (R)", LOGICAL_WIDTH / 2, btnY + 23);
    ctx.textAlign = "left";
  }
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
  drawCoolingCrusts();
  drawLevers();
  drawRisingWater(time);
  drawParticles();
  drawMarble();
  drawPlayer();
  drawDial();
  drawLevel1Guidance();
  drawHUD();

  requestAnimationFrame(gameLoop);
}

window.addEventListener("keydown", handleKeyDown);
window.addEventListener("keyup", handleKeyUp);
window.addEventListener("resize", resizeCanvas);
canvas.addEventListener("mousedown", handleMouseDown);
canvas.addEventListener("wheel", handleWheel, { passive: false });
window.addEventListener("mousemove", handleMouseMove);
window.addEventListener("mouseup", handleMouseUp);

resizeCanvas();
syncDialFromSelectedBridge();
requestAnimationFrame(gameLoop);
