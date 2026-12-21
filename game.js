(() => {
  "use strict";

  const LEVELS = [
    {
      title: "Basic Alignment",
      kicker: "STUDY 01 · THE FIRST STRING",
      strings: [{ target: [2, 3], start: 0.3 }],
      duration: 120,
      hold: 1.2,
      temperature: 22,
      swing: 0,
      cycle: 0,
      spills: []
    },
    {
      title: "Dual String Challenge",
      kicker: "STUDY 02 · THE SHIFTING AIR",
      strings: [{ target: [2, 3], start: 0.25 }, { target: [3, 2], start: 0.73 }],
      duration: 105,
      hold: 1.2,
      temperature: 22,
      swing: 0.12,
      cycle: 15,
      spills: [{ string: 0, position: 0.51, radius: 0.05, phase: 0.3, cycle: 5.2, drift: 0.012 }]
    },
    {
      title: "Advanced Monochord",
      kicker: "STUDY 03 · THE MASTER'S SCROLL",
      strings: [
        { target: [1, 3], start: 0.61 },
        { target: [3, 2], start: 0.32 },
        { target: [2, 5], start: 0.73 }
      ],
      duration: 75,
      hold: 1.2,
      temperature: 22,
      swing: 0.19,
      cycle: 7,
      spills: [
        { string: 0, position: 0.5, radius: 0.065, phase: 0.1, cycle: 4.1, drift: 0.22 },
        { string: 1, position: 0.5, radius: 0.062, phase: 2.2, cycle: 4.8, drift: 0.2 },
        { string: 2, position: 0.5, radius: 0.06, phase: 4, cycle: 3.9, drift: 0.23 }
      ]
    }
  ];

  const screens = {
    menu: document.getElementById("menu-screen"),
    selection: document.getElementById("selection-screen"),
    instructions: document.getElementById("instructions-screen"),
    game: document.getElementById("game-screen"),
    complete: document.getElementById("complete-screen"),
    over: document.getElementById("over-screen")
  };
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    document.getElementById("game-title").textContent = "Canvas is unavailable in this browser.";
    return;
  }

  const ui = {
    title: document.getElementById("game-title"),
    kicker: document.getElementById("hud-level-kicker"),
    score: document.getElementById("score-value"),
    timer: document.getElementById("timer-value"),
    temperature: document.getElementById("temperature-value"),
    progress: document.getElementById("progress-value"),
    readouts: document.getElementById("string-readouts"),
    completeScore: document.getElementById("complete-score"),
    overScore: document.getElementById("over-score"),
    completeCopy: document.getElementById("complete-copy"),
    nextLevel: document.getElementById("next-level-button")
  };
  const COLORS = {
    paper: "#d8c398",
    paperLight: "#e5d3aa",
    ink: "#32271d",
    inkSoft: "rgba(54, 42, 30, .65)",
    gold: "#9b713f",
    bridge: "#90653b",
    success: "#52714b",
    danger: "#9a4938"
  };

  let activeScreen = "menu";
  let levelIndex = 0;
  let strings = [];
  let score = 0;
  let timeLeft = 0;
  let stableFor = 0;
  let selectedString = 0;
  let dragging = -1;
  let heldDirection = 0;
  let lastFrame = 0;
  let lastHudUpdate = 0;
  let soundEnabled = false;
  let audioContext = null;
  let collisionFlash = 0;
  let lastCollisionAt = -Infinity;
  let alignmentSoundPlayed = false;

  function showScreen(name) {
    Object.keys(screens).forEach(key => screens[key].classList.toggle("is-hidden", key !== name));
    activeScreen = name;
    if (name === "game") {
      resizeCanvas();
      canvas.focus({ preventScroll: true });
    }
  }

  function formatTime(seconds) {
    const whole = Math.max(0, Math.ceil(seconds));
    return `${String(Math.floor(whole / 60)).padStart(2, "0")}:${String(whole % 60).padStart(2, "0")}`;
  }

  function formatScore(value) {
    return String(Math.max(0, Math.floor(value))).padStart(4, "0");
  }

  function ratioFor(string, scale) {
    const left = Math.max(0.001, string.position);
    const right = Math.max(0.001, scale - left);
    return left / right;
  }

  function targetFraction(string) {
    return string.target[0] / (string.target[0] + string.target[1]);
  }

  function currentSpills(now) {
    const level = LEVELS[levelIndex];
    return level.spills.map(spill => {
      const cyclePosition = ((now / 1000 + spill.phase) % spill.cycle) / spill.cycle;
      const visible = levelIndex === 2 || cyclePosition < 0.68;
      const wave = Math.sin((now / 1000 + spill.phase) * (Math.PI * 2 / spill.cycle));
      const position = spill.position + wave * spill.drift;
      return { ...spill, position, visible };
    });
  }

  function canPlace(stringIndex, position, now, previousPosition) {
    const minPosition = previousPosition === undefined ? position : Math.min(position, previousPosition);
    const maxPosition = previousPosition === undefined ? position : Math.max(position, previousPosition);
    return !currentSpills(now).some(spill =>
      spill.visible &&
      spill.string === stringIndex &&
      spill.position >= minPosition - spill.radius - 0.018 &&
      spill.position <= maxPosition + spill.radius + 0.018
    );
  }

  function makeReadouts() {
    ui.readouts.replaceChildren();
    strings.forEach((string, index) => {
      const card = document.createElement("div");
      card.className = "string-readout";
      card.dataset.string = String(index);
      card.innerHTML = `<span class="readout-dot"></span><span class="string-readout-label">STRING ${index + 1} · TARGET ${string.target[0]}:${string.target[1]}</span><strong>—</strong>`;
      ui.readouts.append(card);
    });
  }

  function startLevel(index) {
    levelIndex = Math.max(0, Math.min(LEVELS.length - 1, index));
    const level = LEVELS[levelIndex];
    strings = level.strings.map(item => ({
      target: item.target,
      position: item.start,
      aligned: false
    }));
    timeLeft = level.duration;
    stableFor = 0;
    selectedString = 0;
    dragging = -1;
    heldDirection = 0;
    collisionFlash = 0;
    lastCollisionAt = -Infinity;
    alignmentSoundPlayed = false;
    ui.title.innerHTML = `${level.title.split(" ").slice(0, -1).join(" ")} <em>${level.title.split(" ").slice(-1)[0]}</em>`;
    ui.kicker.textContent = level.kicker;
    makeReadouts();
    updateHud(performance.now());
    showScreen("game");
  }

  function getScale(now) {
    const level = LEVELS[levelIndex];
    if (level.swing === 0) return 1;
    return 1 + level.swing * Math.sin((now / 1000) * (Math.PI * 2 / level.cycle));
  }

  function updateHud(now) {
    const scale = getScale(now);
    ui.score.textContent = formatScore(score);
    ui.timer.textContent = formatTime(timeLeft);
    ui.temperature.textContent = (LEVELS[levelIndex].temperature + (scale - 1) * 75).toFixed(1);
    const alignedCount = strings.filter(string => {
      const delta = Math.abs(string.position / scale - targetFraction(string));
      return delta <= 0.014;
    }).length;
    const percent = strings.length ? Math.round((alignedCount / strings.length) * 100) : 0;
    ui.progress.textContent = `${percent}%`;
    ui.readouts.querySelectorAll(".string-readout").forEach((card, index) => {
      const string = strings[index];
      const ratio = ratioFor(string, scale);
      const target = targetFraction(string);
      const matches = Math.abs(string.position / scale - target) <= 0.014;
      string.aligned = matches;
      card.classList.toggle("is-aligned", matches);
      card.querySelector("strong").textContent = `${ratio.toFixed(2)}:1`;
      card.querySelector(".string-readout-label").textContent =
        `STRING ${index + 1} · TARGET ${string.target[0]}:${string.target[1]}`;
    });
    if (percent === 100) {
      if (!alignmentSoundPlayed) playTone(680, 0.1);
      alignmentSoundPlayed = true;
    } else {
      alignmentSoundPlayed = false;
    }
  }

  function playTone(frequency, duration = 0.12, type = "sine") {
    if (!soundEnabled) return;
    try {
      audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === "suspended") audioContext.resume();
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.045, audioContext.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(audioContext.destination);
      oscillator.start();
      oscillator.stop(audioContext.currentTime + duration);
    } catch (error) {
      console.warn("Sound could not be played:", error);
    }
  }

  function completeLevel() {
    const bonus = Math.round(timeLeft * 10);
    score += 500 + bonus;
    ui.completeScore.textContent = formatScore(score);
    ui.completeCopy.textContent = `All ${strings.length} ${strings.length === 1 ? "string has" : "strings have"} settled into a ${strings.length === 1 ? "clear interval" : "quiet harmony"}. Time bonus: ${bonus} points.`;
    ui.nextLevel.textContent = levelIndex === LEVELS.length - 1 ? "Return to the studio" : "Continue to next study";
    ui.nextLevel.dataset.final = levelIndex === LEVELS.length - 1 ? "true" : "false";
    playTone(880, 0.35);
    showScreen("complete");
  }

  function endGame(reason) {
    document.getElementById("over-copy").textContent = reason;
    ui.overScore.textContent = formatScore(score);
    showScreen("over");
  }

  function update(delta, now) {
    if (activeScreen !== "game") return;
    const level = LEVELS[levelIndex];
    timeLeft -= delta;
    collisionFlash = Math.max(0, collisionFlash - delta);
    if (timeLeft <= 0) {
      timeLeft = 0;
      endGame("The studio clock has run out. Take a breath, then try the study again.");
      return;
    }

    if (heldDirection !== 0 && strings[selectedString]) {
      const { scale } = stringGeometry(selectedString);
      moveBridge(selectedString, strings[selectedString].position + heldDirection * delta * 0.16 * scale, now);
    }

    const allAligned = strings.every(string =>
      Math.abs(string.position / getScale(now) - targetFraction(string)) <= 0.014
    );
    if (allAligned) {
      stableFor += delta;
      if (stableFor >= level.hold) {
        completeLevel();
        return;
      }
    } else {
      stableFor = 0;
    }

    if (now - lastHudUpdate > 100) {
      updateHud(now);
      lastHudUpdate = now;
    }
  }

  function drawPaper() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#ddc99e");
    gradient.addColorStop(0.5, "#d5be91");
    gradient.addColorStop(1, "#c8ad7b");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    const edge = ctx.createRadialGradient(width * 0.5, height * 0.45, height * 0.12, width * 0.5, height * 0.45, width * 0.8);
    edge.addColorStop(0, "rgba(255,244,211,.13)");
    edge.addColorStop(1, "rgba(79,48,25,.22)");
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.globalAlpha = 0.075;
    ctx.strokeStyle = "#735938";
    ctx.lineWidth = 1;
    for (let i = 0; i < 15; i++) {
      const x = 25 + i * (width - 50) / 14;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + Math.sin(i * 3.1) * 7, height);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = "rgba(74,54,33,.24)";
    ctx.lineWidth = 1;
    ctx.strokeRect(21.5, 17.5, width - 43, height - 35);
  }

  function draw(now) {
    if (activeScreen !== "game") return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    drawPaper();

    const level = LEVELS[levelIndex];
    const scale = getScale(now);
    const left = Math.max(48, width * 0.1);
    const baseWidth = Math.max(90, (width - left - 40) / 1.22);
    const top = 60;
    const gap = Math.min(110, (height - 110) / Math.max(1, strings.length));

    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(65,49,32,.68)";
    ctx.font = "10px 'DM Mono', monospace";
    ctx.fillText("一弦一音   ·   ONE STRING, ONE NOTE", left, 31);

    strings.forEach((string, index) => {
      const y = top + index * gap + (strings.length === 1 ? gap * 0.38 : 0);
      const end = left + baseWidth * scale;
      const bridgeX = left + baseWidth * string.position;
      const targetX = left + baseWidth * targetFraction(string) * scale;
      const isSelected = selectedString === index;
      const isAligned = string.aligned;
      const amplitude = isSelected ? 2.2 : 1.1;

      ctx.fillStyle = isSelected ? "rgba(74,51,29,.7)" : "rgba(74,51,29,.48)";
      ctx.font = "11px 'DM Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(`0${index + 1}`, left - 17, y + 4);

      ctx.strokeStyle = "rgba(104,75,42,.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, y + 20);
      ctx.lineTo(end, y + 20);
      ctx.stroke();

      ctx.fillStyle = COLORS.inkSoft;
      ctx.fillRect(left - 4, y - 10, 8, 24);
      ctx.fillRect(end - 4, y - 10, 8, 24);

      const vibrate = Math.sin(now / 83 + index * 1.8) * amplitude;
      const points = 45;
      ctx.beginPath();
      for (let point = 0; point <= points; point++) {
        const x = left + (end - left) * point / points;
        const wave = Math.sin((point / points) * Math.PI * 2 + now / 165 + index) * vibrate;
        if (point === 0) ctx.moveTo(x, y + wave);
        else ctx.lineTo(x, y + wave);
      }
      ctx.strokeStyle = isAligned ? COLORS.success : isSelected ? "#513a25" : "#6a5032";
      ctx.lineWidth = isSelected ? 2.5 : 1.8;
      ctx.shadowColor = isAligned ? "rgba(82,113,75,.38)" : "rgba(72,52,30,.18)";
      ctx.shadowBlur = isSelected ? 5 : 2;
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.save();
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = isAligned ? "rgba(73,105,66,.72)" : "rgba(120,87,49,.42)";
      ctx.beginPath();
      ctx.moveTo(targetX, y - 30);
      ctx.lineTo(targetX, y + 31);
      ctx.stroke();
      ctx.restore();

      const spills = currentSpills(now).filter(spill => spill.string === index);
      spills.forEach(spill => {
        if (!spill.visible) return;
        drawInkSpill(left + spill.position * baseWidth, y + 4, Math.max(13, spill.radius * baseWidth * 1.15), now, index);
      });

      drawBridge(bridgeX, y, isSelected, isAligned, index);

      const segmentY = y + 37;
      ctx.strokeStyle = "rgba(88,63,38,.44)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, segmentY);
      ctx.lineTo(end, segmentY);
      ctx.stroke();
      ctx.strokeStyle = isAligned ? COLORS.success : COLORS.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(left, segmentY);
      ctx.lineTo(bridgeX, segmentY);
      ctx.stroke();
      ctx.fillStyle = "rgba(68,49,29,.68)";
      ctx.font = "9px 'DM Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${string.target[0]} : ${string.target[1]}`, (left + end) / 2, segmentY + 15);

      ctx.fillStyle = isAligned ? COLORS.success : "rgba(67,50,33,.7)";
      ctx.font = "10px 'DM Mono', monospace";
      ctx.textAlign = "right";
      ctx.fillText(isAligned ? "IN TUNE" : isSelected ? "SELECTED" : "LISTEN", width - 34, y + 4);
    });

    const progress = Math.min(1, stableFor / level.hold);
    const meterWidth = Math.min(170, width * 0.34);
    const meterX = width - meterWidth - 35;
    const meterY = height - 25;
    ctx.fillStyle = "rgba(70,50,31,.27)";
    ctx.fillRect(meterX, meterY, meterWidth, 3);
    ctx.fillStyle = progress === 1 ? COLORS.success : COLORS.gold;
    ctx.fillRect(meterX, meterY, meterWidth * progress, 3);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(63,47,31,.6)";
    ctx.font = "8px 'DM Mono', monospace";
    ctx.fillText("HOLD THE NOTE", meterX, meterY - 7);

    if (collisionFlash > 0) {
      ctx.fillStyle = `rgba(154,73,56,${Math.min(0.2, collisionFlash * 0.13)})`;
      ctx.fillRect(0, 0, width, height);
    }
  }

  function drawBridge(x, y, selected, aligned, index) {
    const width = 17;
    const height = 37;
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = selected ? "rgba(49,33,18,.55)" : "rgba(49,33,18,.32)";
    ctx.shadowBlur = selected ? 9 : 5;
    ctx.shadowOffsetY = 3;
    const gradient = ctx.createLinearGradient(-width / 2, 0, width / 2, 0);
    gradient.addColorStop(0, "#79532f");
    gradient.addColorStop(0.32, aligned ? "#a5a36d" : "#c49b60");
    gradient.addColorStop(0.55, aligned ? "#6d8057" : "#e0bd7c");
    gradient.addColorStop(1, "#78512e");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(-width / 2, -height / 2 + 3);
    ctx.lineTo(0, -height / 2);
    ctx.lineTo(width / 2, -height / 2 + 3);
    ctx.lineTo(width / 2 - 2, height / 2 - 2);
    ctx.lineTo(-width / 2 + 2, height / 2 - 2);
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.strokeStyle = selected ? "rgba(59,38,19,.78)" : "rgba(59,38,19,.44)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  function drawInkSpill(x, y, radius, now, index) {
    const wobble = 1 + Math.sin(now / 220 + index) * 0.055;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(now / 500 + index) * 0.13);
    ctx.scale(wobble, 1 / wobble);
    const gradient = ctx.createRadialGradient(-radius * 0.25, -radius * 0.3, 1, 0, 0, radius);
    gradient.addColorStop(0, "rgba(34,27,24,.98)");
    gradient.addColorStop(0.67, "rgba(35,27,23,.94)");
    gradient.addColorStop(1, "rgba(35,27,23,.28)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 1.28, radius * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(radius * 0.75, -radius * 0.15, radius * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(33,26,22,.86)";
    ctx.fill();
    ctx.restore();
  }

  function resizeCanvas() {
    if (activeScreen === "game") draw(performance.now());
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * canvas.clientWidth / rect.width,
      y: (event.clientY - rect.top) * canvas.clientHeight / rect.height
    };
  }

  function stringGeometry(index) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const scale = getScale(performance.now());
    const left = Math.max(48, width * 0.1);
    const baseWidth = Math.max(90, (width - left - 40) / 1.22);
    const gap = Math.min(110, (height - 110) / Math.max(1, strings.length));
    const y = 60 + index * gap + (strings.length === 1 ? gap * 0.38 : 0);
    return { left, baseWidth, y, scale };
  }

  function moveBridge(index, position, now) {
    const { scale } = stringGeometry(index);
    const clamped = Math.max(0.12, Math.min(scale - 0.12, position));
    if (!canPlace(index, clamped, now, strings[index].position)) {
      collisionFlash = 1.1;
      if (now - lastCollisionAt > 750) {
        lastCollisionAt = now;
        timeLeft = Math.max(0, timeLeft - 1.1);
        playTone(145, 0.16, "triangle");
        if (timeLeft <= 0) endGame("The ink has swallowed the remaining time. Return when the scroll is clear.");
      }
      return;
    }
    strings[index].position = clamped;
  }

  canvas.addEventListener("pointerdown", event => {
    if (activeScreen !== "game") return;
    const point = canvasPoint(event);
    let nearest = -1;
    let nearestDistance = Infinity;
    strings.forEach((string, index) => {
      const geometry = stringGeometry(index);
      const bridgeX = geometry.left + geometry.baseWidth * string.position;
      const distance = Math.abs(point.y - geometry.y);
      if (distance < nearestDistance && distance < 31) {
        nearestDistance = distance;
        nearest = index;
        if (Math.abs(point.x - bridgeX) > 40) nearestDistance = distance + 2;
      }
    });
    if (nearest === -1) return;
    selectedString = nearest;
    dragging = nearest;
    canvas.setPointerCapture(event.pointerId);
    const geometry = stringGeometry(nearest);
    moveBridge(nearest, (point.x - geometry.left) / geometry.baseWidth, performance.now());
    event.preventDefault();
  });

  canvas.addEventListener("pointermove", event => {
    if (dragging === -1) return;
    const point = canvasPoint(event);
    const geometry = stringGeometry(dragging);
    moveBridge(dragging, (point.x - geometry.left) / geometry.baseWidth, performance.now());
  });
  canvas.addEventListener("pointerup", () => { dragging = -1; });
  canvas.addEventListener("pointercancel", () => { dragging = -1; });

  window.addEventListener("keydown", event => {
    if (activeScreen !== "game") return;
    if (/^[1-3]$/.test(event.key)) {
      if (event.repeat) return;
      const index = Number(event.key) - 1;
      if (index < strings.length) selectedString = index;
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      heldDirection = direction;
      if (!event.repeat) {
        const geometry = stringGeometry(selectedString);
        moveBridge(selectedString, strings[selectedString].position + direction * 0.014 * geometry.scale, performance.now());
      }
    }
  });
  window.addEventListener("keyup", event => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") heldDirection = 0;
  });
  window.addEventListener("blur", () => { heldDirection = 0; });

  document.getElementById("start-button").addEventListener("click", () => showScreen("selection"));
  document.getElementById("instructions-button").addEventListener("click", () => showScreen("instructions"));
  document.getElementById("instructions-start").addEventListener("click", () => showScreen("selection"));
  document.getElementById("home-link").addEventListener("click", event => {
    event.preventDefault();
    showScreen("menu");
  });
  document.querySelectorAll("[data-screen]").forEach(button => {
    button.addEventListener("click", () => showScreen(button.dataset.screen));
  });
  document.querySelectorAll("[data-level]").forEach(button => {
    button.addEventListener("click", () => {
      score = 0;
      startLevel(Number(button.dataset.level));
    });
  });
  document.getElementById("quit-button").addEventListener("click", () => showScreen("selection"));
  document.getElementById("restart-button").addEventListener("click", () => startLevel(levelIndex));
  document.getElementById("complete-replay-button").addEventListener("click", () => startLevel(levelIndex));
  ui.nextLevel.addEventListener("click", () => {
    if (ui.nextLevel.dataset.final === "true") showScreen("menu");
    else startLevel(levelIndex + 1);
  });
  document.getElementById("sound-toggle").addEventListener("click", event => {
    soundEnabled = !soundEnabled;
    event.currentTarget.setAttribute("aria-pressed", String(soundEnabled));
    document.getElementById("sound-label").textContent = soundEnabled ? "Sound on" : "Sound off";
    document.getElementById("sound-icon").textContent = soundEnabled ? "♫" : "♪";
    if (soundEnabled) playTone(520, 0.1);
  });

  function frame(now) {
    const delta = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0;
    lastFrame = now;
    update(delta, now);
    draw(now);
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", resizeCanvas);
  showScreen("menu");
  requestAnimationFrame(frame);
})();
