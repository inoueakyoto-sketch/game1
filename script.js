const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const timeEl = document.getElementById("time");
const scoreEl = document.getElementById("score");
const messageEl = document.getElementById("message");
const staminaBar = document.getElementById("stamina-bar");
const cooldownOverlay = document.getElementById("cooldown-overlay");

let isGameOver = false;
let timeLeft = 60;
let capturedCount = 0;

// 入力管理
const keys = {};
window.addEventListener("keydown", (e) => (keys[e.key] = true));
window.addEventListener("keyup", (e) => (keys[e.key] = false));

let touchX = 0,
  touchY = 0;
let isDashBtnPressed = false;
let isAttackBtnPressed = false;

// プレイヤー（向いている方向 `angle` を追加）
const player = {
  x: 400,
  y: 500,
  radius: 18,
  baseSpeed: 4,
  currentSpeed: 4,
  color: "#00d2ff",
  stamina: 100,
  isDashing: false,
  angle: -Math.PI / 2, // 最初は上向き
};

// プレイヤーの攻撃（スキル）データ
const attackSkill = {
  isActive: false,
  x: 0,
  y: 0,
  radius: 60, // 攻撃範囲の広さ
  duration: 10, // 攻撃が出ているフレーム数
  timer: 0,
  cooldown: 0, // 現在のクールダウン（0なら撃てる）
  maxCooldown: 300, // クールダウン時間（5秒 = 60fps * 5）
};

const flags = [
  { x: 150, y: 150, radius: 60, captured: false, progress: 0 },
  { x: 650, y: 150, radius: 60, captured: false, progress: 0 },
  { x: 400, y: 300, radius: 60, captured: false, progress: 0 },
];

// 敵（スタン状態 `stunTimer` を追加）
const enemies = [
  {
    x: 200,
    y: 200,
    radius: 18,
    vx: 2,
    vy: 2,
    speed: 2,
    color: "#ff003c",
    aggroRange: 220,
    stunTimer: 0,
  },
  {
    x: 600,
    y: 400,
    radius: 18,
    vx: -2,
    vy: 2,
    speed: 2,
    color: "#ff003c",
    aggroRange: 220,
    stunTimer: 0,
  },
];

// --- バーチャルジョイスティック ---
const joyBase = document.getElementById("joystick-base");
const joyStick = document.getElementById("joystick-stick");

function handleJoystick(e) {
  e.preventDefault();
  const touch = e.type.includes("mouse") ? e : e.targetTouches[0];
  if (!touch) return;
  const rect = joyBase.getBoundingClientRect();
  const dx = touch.clientX - (rect.left + rect.width / 2);
  const dy = touch.clientY - (rect.top + rect.height / 2);
  const maxDist = rect.width / 2;
  const dist = Math.hypot(dx, dy);
  const limitX = dist > maxDist ? (dx / dist) * maxDist : dx;
  const limitY = dist > maxDist ? (dy / dist) * maxDist : dy;
  joyStick.style.transform = `translate(${limitX}px, ${limitY}px)`;
  touchX = limitX / maxDist;
  touchY = limitY / maxDist;
}
joyBase.addEventListener("touchstart", handleJoystick, { passive: false });
joyBase.addEventListener("touchmove", handleJoystick, { passive: false });
joyBase.addEventListener("touchend", (e) => {
  e.preventDefault();
  joyStick.style.transform = `translate(0px, 0px)`;
  touchX = 0;
  touchY = 0;
});

// --- 各種ボタンイベント ---
const dashBtn = document.getElementById("dash-btn");
dashBtn.addEventListener("touchstart", (e) => {
  e.preventDefault();
  isDashBtnPressed = true;
});
dashBtn.addEventListener("touchend", (e) => {
  e.preventDefault();
  isDashBtnPressed = false;
});

const attackBtn = document.getElementById("attack-btn");
attackBtn.addEventListener("touchstart", (e) => {
  e.preventDefault();
  isAttackBtnPressed = true;
});
attackBtn.addEventListener("touchend", (e) => {
  e.preventDefault();
  isAttackBtnPressed = false;
});
// PCマウスクリックでも攻撃可能
canvas.addEventListener("mousedown", () => (isAttackBtnPressed = true));
canvas.addEventListener("mouseup", () => (isAttackBtnPressed = false));

function drawGlow(x, y, radius, color, blur) {
  ctx.shadowBlur = blur;
  ctx.shadowColor = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowBlur = 0;
}

function update() {
  if (isGameOver) return;

  // --- 1. クールダウンの更新 ---
  if (attackSkill.cooldown > 0) {
    attackSkill.cooldown--;
    cooldownOverlay.style.height = `${
      (attackSkill.cooldown / attackSkill.maxCooldown) * 100
    }%`;
  } else {
    cooldownOverlay.style.height = `0%`;
  }

  // --- 2. プレイヤーの移動とダッシュ ---
  player.isDashing =
    (keys["Shift"] || keys[" "] || isDashBtnPressed) && player.stamina > 0;
  if (player.isDashing) {
    player.currentSpeed = player.baseSpeed * 2.5;
    player.stamina -= 2;
  } else {
    player.currentSpeed = player.baseSpeed;
    if (player.stamina < 100) player.stamina += 0.5;
  }
  staminaBar.style.width = `${player.stamina}%`;
  staminaBar.style.background = player.stamina > 20 ? "#00ffcc" : "#ff003c";

  let inputX = touchX,
    inputY = touchY;
  if (keys["ArrowLeft"] || keys["a"]) inputX = -1;
  if (keys["ArrowRight"] || keys["d"]) inputX = 1;
  if (keys["ArrowUp"] || keys["w"]) inputY = -1;
  if (keys["ArrowDown"] || keys["s"]) inputY = 1;

  if (inputX !== 0 || inputY !== 0) {
    // 移動方向をラジアン角で保持（攻撃を出す方向になる）
    player.angle = Math.atan2(inputY, inputX);

    // 斜め移動の速度補正
    const length = Math.hypot(inputX, inputY);
    let nextX = player.x + (inputX / length) * player.currentSpeed;
    let nextY = player.y + (inputY / length) * player.currentSpeed;
    if (nextX - player.radius > 0 && nextX + player.radius < canvas.width)
      player.x = nextX;
    if (nextY - player.radius > 0 && nextY + player.radius < canvas.height)
      player.y = nextY;
  }

  // --- 3. 攻撃（スキル）の発動処理 ---
  if (
    (keys["e"] || isAttackBtnPressed) &&
    attackSkill.cooldown === 0 &&
    !attackSkill.isActive
  ) {
    attackSkill.isActive = true;
    attackSkill.timer = attackSkill.duration;
    attackSkill.cooldown = attackSkill.maxCooldown;

    // プレイヤーの少し前方に攻撃判定を発生させる
    attackSkill.x = player.x + Math.cos(player.angle) * 35;
    attackSkill.y = player.y + Math.sin(player.angle) * 35;
  }

  if (attackSkill.isActive) {
    attackSkill.timer--;
    if (attackSkill.timer <= 0) attackSkill.isActive = false;
  }

  // --- 4. 敵のAI移動・スタン・衝突判定 ---
  enemies.forEach((enemy) => {
    // 気絶（スタン）している場合
    if (enemy.stunTimer > 0) {
      enemy.stunTimer--;
      return; // 動かない
    }

    const dx = player.x - enemy.x;
    const dy = player.y - enemy.y;
    const distToPlayer = Math.hypot(dx, dy);

    // 攻撃判定が当たっているか（スキル発動中のみ）
    if (attackSkill.isActive) {
      const distToAttack = Math.hypot(
        attackSkill.x - enemy.x,
        attackSkill.y - enemy.y
      );
      if (distToAttack < attackSkill.radius + enemy.radius) {
        enemy.stunTimer = 180; // 3秒間よろけて動けなくなる (60fps * 3)
        // 攻撃が当たったら少し後ろにノックバック
        enemy.x -= (dx / distToPlayer) * 40;
        enemy.y -= (dy / distToPlayer) * 40;
        return;
      }
    }

    // 通常の追従移動
    if (distToPlayer < enemy.aggroRange) {
      enemy.vx = (dx / distToPlayer) * enemy.speed * 1.5;
      enemy.vy = (dy / distToPlayer) * enemy.speed * 1.5;
    }
    enemy.x += enemy.vx;
    enemy.y += enemy.vy;

    if (enemy.x - enemy.radius < 0 || enemy.x + enemy.radius > canvas.width)
      enemy.vx *= -1;
    if (enemy.y - enemy.radius < 0 || enemy.y + enemy.radius > canvas.height)
      enemy.vy *= -1;

    // プレイヤーとの衝突（敵がスタンしてない時だけダメージ・ノックバック）
    if (distToPlayer < player.radius + enemy.radius) {
      player.x += (dx / distToPlayer) * 35;
      player.y += (dy / distToPlayer) * 35;
      player.stamina = Math.max(0, player.stamina - 25);
    }
  });

  // --- 5. 陣取り判定 ---
  capturedCount = 0;
  flags.forEach((flag) => {
    if (flag.captured) {
      capturedCount++;
      return;
    }
    const dist = Math.hypot(player.x - flag.x, player.y - flag.y);
    if (dist < flag.radius) {
      flag.progress += 0.4;
      if (flag.progress >= 100) {
        flag.progress = 100;
        flag.captured = true;
      }
    } else if (flag.progress > 0) {
      flag.progress -= 0.2;
    }
  });

  scoreEl.innerText = `${capturedCount} / ${flags.length}`;
  if (capturedCount === flags.length) endGame("MISSION CLEAR!", "#00ffcc");
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // 背景グリッド
  ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
  ctx.lineWidth = 1;
  for (let i = 0; i < canvas.width; i += 40) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, canvas.height);
    ctx.stroke();
  }
  for (let i = 0; i < canvas.height; i += 40) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(canvas.width, i);
    ctx.stroke();
  }

  // 陣地の描画
  flags.forEach((flag) => {
    ctx.beginPath();
    ctx.arc(flag.x, flag.y, flag.radius, 0, Math.PI * 2);
    ctx.fillStyle = flag.captured
      ? "rgba(0, 210, 255, 0.2)"
      : "rgba(255, 255, 255, 0.05)";
    ctx.fill();
    ctx.strokeStyle = flag.captured ? "#00d2ff" : "#555";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(flag.x - 10, flag.y + 20);
    ctx.lineTo(flag.x - 10, flag.y - 30);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(flag.x - 10, flag.y - 30);
    ctx.lineTo(flag.x + 20, flag.y - 15);
    ctx.lineTo(flag.x - 10, flag.y);
    ctx.fillStyle = flag.captured ? "#00d2ff" : "#555";
    ctx.fill();

    if (!flag.captured && flag.progress > 0) {
      ctx.beginPath();
      ctx.arc(
        flag.x,
        flag.y,
        flag.radius + 5,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * (flag.progress / 100)
      );
      ctx.strokeStyle = "#f1c40f";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.stroke();
    }
  });

  // 攻撃エフェクトの描画
  if (attackSkill.isActive) {
    ctx.save();
    ctx.globalAlpha = attackSkill.timer / attackSkill.duration; // だんだん消える効果
    drawGlow(
      attackSkill.x,
      attackSkill.y,
      attackSkill.radius,
      "rgba(241, 196, 15, 0.4)",
      20
    );
    ctx.restore();
  }

  // 敵の描画
  enemies.forEach((enemy) => {
    // スンタン状態（よろけ）なら青白く光る、通常なら赤
    const eColor = enemy.stunTimer > 0 ? "#00ffcc" : enemy.color;
    drawGlow(enemy.x, enemy.y, enemy.radius, eColor, 15);
  });

  // プレイヤーの描画と向きのインジケーター（矢印っぽいやつ）
  const pColor = player.isDashing ? "#fff" : player.color;
  drawGlow(
    player.x,
    player.y,
    player.radius,
    pColor,
    player.isDashing ? 20 : 10
  );

  // プレイヤーの向いている方向にドットを描画
  ctx.beginPath();
  ctx.arc(
    player.x + Math.cos(player.angle) * 12,
    player.y + Math.sin(player.angle) * 12,
    4,
    0,
    Math.PI * 2
  );
  ctx.fillStyle = "#fff";
  ctx.fill();
}

function endGame(text, color) {
  isGameOver = true;
  messageEl.innerText = text;
  messageEl.style.color = color;
  messageEl.style.textShadow = `0 0 20px ${color}`;
  messageEl.style.display = "block";
}

function loop() {
  update();
  draw();
  if (!isGameOver) requestAnimationFrame(loop);
}

const timerInterval = setInterval(() => {
  if (isGameOver) {
    clearInterval(timerInterval);
    return;
  }
  timeLeft--;
  timeEl.innerText = timeLeft;
  if (timeLeft <= 0) endGame("TIME OVER...", "#ff003c");
}, 1000);

loop();
