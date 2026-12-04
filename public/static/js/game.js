(() => {
  "use strict";

  const CONFIG = window.LADDER_CONFIG || {
    minPlayers: 2,
    maxPlayers: 12,
    fanfareAudioUrl: "/static/audio/fanfare.wav",
  };

  const PALETTE = [
    "#FF4D6D",
    "#3A86FF",
    "#FF9F1C",
    "#2EC4B6",
    "#8338EC",
    "#FB5607",
    "#06D6A0",
    "#E63946",
    "#118AB2",
    "#F15BB5",
    "#00BBF9",
    "#9B5DE5",
  ];

  const DEFAULT_NAMES = [
    "철수",
    "영희",
    "민수",
    "지수",
    "현우",
    "수진",
    "도윤",
    "서연",
    "하준",
    "지민",
    "예준",
    "채원",
  ];

  /* =========================================================
   * 1. 사운드 매니저 (Python 생성 fanfare.wav + Web Audio API)
   * ========================================================= */
  class SoundManager {
    constructor() {
      this.enabled = true;
      this.audioCtx = null;
      this.fanfareElement = document.getElementById("fanfareAudio");
    }

    ensureContext() {
      if (!this.audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.audioCtx = new AudioCtx();
        }
      }
      if (this.audioCtx && this.audioCtx.state === "suspended") {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
      if (!this.enabled && this.fanfareElement) {
        this.fanfareElement.pause();
        this.fanfareElement.currentTime = 0;
      }
    }

    playStepTick(stepIndex = 0) {
      if (!this.enabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      // 경쾌한 펜타토닉 틱 사운드
      const scale = [392.0, 440.0, 523.25, 587.33, 659.25];
      osc.type = "triangle";
      osc.frequency.setValueAtTime(scale[stepIndex % scale.length], now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    }

    playFanfare() {
      if (!this.enabled) return;
      this.ensureContext();

      // 1) 서버에서 생성된 실제 fanfare.wav 재생 시도
      let playedWav = false;
      if (this.fanfareElement) {
        try {
          this.fanfareElement.currentTime = 0;
          this.fanfareElement.volume = 0.85;
          const playPromise = this.fanfareElement.play();
          if (playPromise && typeof playPromise.catch === "function") {
            playPromise.catch(() => this._playWebAudioFanfare());
          }
          playedWav = true;
        } catch {
          playedWav = false;
        }
      }

      // 2) WAV 재생 불가 시 Web Audio API 브라스 팡파레 폴백, 가능할 때도 반짝임 차임 레이어 추가
      if (!playedWav) {
        this._playWebAudioFanfare();
      } else {
        this._playSparkleChime();
      }
    }

    _playSparkleChime() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const notes = [1046.5, 1318.51, 1567.98, 2093.0];
      notes.forEach((freq, i) => {
        const start = now + 0.12 + i * 0.08;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.06, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.46);
      });
    }

    _playWebAudioFanfare() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const sequence = [
        { t: 0.0, dur: 0.14, freqs: [523.25, 261.63] },
        { t: 0.14, dur: 0.14, freqs: [659.25, 329.63] },
        { t: 0.28, dur: 0.14, freqs: [783.99, 392.0] },
        { t: 0.42, dur: 0.28, freqs: [1046.5, 523.25, 659.25] },
        { t: 0.72, dur: 0.14, freqs: [783.99, 392.0] },
        { t: 0.88, dur: 1.2, freqs: [523.25, 659.25, 783.99, 1046.5] },
      ];

      sequence.forEach(({ t, dur, freqs }) => {
        freqs.forEach((freq) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sawtooth";
          osc.frequency.setValueAtTime(freq, now + t);

          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(2200, now + t);

          gain.gain.setValueAtTime(0.0001, now + t);
          gain.gain.exponentialRampToValueAtTime(0.11 / freqs.length, now + t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + t + dur);

          osc.connect(filter);
          filter.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + t);
          osc.stop(now + t + dur + 0.02);
        });
      });
    }
  }

  /* =========================================================
   * 2. 팡파레 폭죽 & 꽃가루(Confetti + Fireworks) 엔진
   * ========================================================= */
  class ConfettiEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.particles = [];
      this.rafId = null;
      this.resize();
      window.addEventListener("resize", () => this.resize());
    }

    resize() {
      const dpr = window.devicePixelRatio || 1;
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.floor(this.width * dpr);
      this.canvas.height = Math.floor(this.height * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    burst() {
      const colors = [
        "#FF4D6D",
        "#FFD166",
        "#06D6A0",
        "#3A86FF",
        "#8338EC",
        "#FF9F1C",
        "#F15BB5",
      ];

      // 좌/우 하단 팡파레 대포 + 중앙 상단 폭죽
      const origins = [
        { x: this.width * 0.16, y: this.height * 0.62, angleMin: -82, angleMax: -32 },
        { x: this.width * 0.84, y: this.height * 0.62, angleMin: -148, angleMax: -98 },
        { x: this.width * 0.5, y: this.height * 0.34, angleMin: 0, angleMax: 360 },
      ];

      origins.forEach((origin, originIdx) => {
        const count = originIdx === 2 ? 75 : 55;
        for (let i = 0; i < count; i++) {
          const deg =
            origin.angleMin + Math.random() * (origin.angleMax - origin.angleMin);
          const rad = (deg * Math.PI) / 180;
          const speed = originIdx === 2 ? 3 + Math.random() * 8 : 7 + Math.random() * 11;
          this.particles.push({
            x: origin.x,
            y: origin.y,
            vx: Math.cos(rad) * speed,
            vy: Math.sin(rad) * speed,
            size: 6 + Math.random() * 7,
            color: colors[Math.floor(Math.random() * colors.length)],
            shape: Math.random() < 0.3 ? "circle" : Math.random() < 0.65 ? "rect" : "star",
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.24,
            alpha: 1,
            gravity: 0.22 + Math.random() * 0.08,
            drag: 0.985,
          });
        }
      });

      if (!this.rafId) {
        this._loop();
      }
    }

    _drawStar(ctx, x, y, r) {
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }

    _loop() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);

      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.alpha -= 0.0085;

        if (p.alpha <= 0 || p.y > this.height + 40) {
          this.particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === "circle") {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === "star") {
          this._drawStar(ctx, 0, 0, p.size * 0.6);
        } else {
          ctx.fillRect(-p.size / 2, -p.size * 0.32, p.size, p.size * 0.64);
        }
        ctx.restore();
      }

      if (this.particles.length > 0) {
        this.rafId = requestAnimationFrame(() => this._loop());
      } else {
        this.rafId = null;
        ctx.clearRect(0, 0, this.width, this.height);
      }
    }
  }

  /* =========================================================
   * 3. 사다리타기 메인 컨트롤러
   * ========================================================= */
  const sound = new SoundManager();
  const confetti = new ConfettiEngine(document.getElementById("confettiCanvas"));

  // DOM 요소
  const playerCountInput = document.getElementById("playerCountInput");
  const decreaseCountBtn = document.getElementById("decreaseCountBtn");
  const increaseCountBtn = document.getElementById("increaseCountBtn");
  const entriesContainer = document.getElementById("entriesContainer");
  const setupError = document.getElementById("setupError");
  const generateBtn = document.getElementById("generateBtn");
  const soundToggleBtn = document.getElementById("soundToggleBtn");

  const gameSection = document.getElementById("gameSection");
  const boardContainer = document.getElementById("boardContainer");
  const topPlayersRow = document.getElementById("topPlayersRow");
  const bottomResultsRow = document.getElementById("bottomResultsRow");
  const ladderCanvas = document.getElementById("ladderCanvas");
  const maskOverlay = document.getElementById("maskOverlay");
  const maskToggleBtn = document.getElementById("maskToggleBtn");
  const runAllBtn = document.getElementById("runAllBtn");
  const runSeqBtn = document.getElementById("runSeqBtn");
  const shuffleBtn = document.getElementById("shuffleBtn");
  const showSummaryBtn = document.getElementById("showSummaryBtn");
  const liveResultsSection = document.getElementById("liveResultsSection");
  const liveResultsGrid = document.getElementById("liveResultsGrid");

  // 팝업 모달 요소
  const resultModal = document.getElementById("resultModal");
  const modalBadge = document.getElementById("modalBadge");
  const modalTitle = document.getElementById("modalTitle");
  const singleResultView = document.getElementById("singleResultView");
  const modalPlayerChip = document.getElementById("modalPlayerChip");
  const modalOutcomeText = document.getElementById("modalOutcomeText");
  const allResultsView = document.getElementById("allResultsView");
  const modalResultsList = document.getElementById("modalResultsList");
  const replayFanfareBtn = document.getElementById("replayFanfareBtn");
  const modalConfirmBtn = document.getElementById("modalConfirmBtn");
  const modalCloseX = document.getElementById("modalCloseX");

  // 게임 상태
  let gameData = null;
  let completedSet = new Set(); // 완료된 playerIndex 집합
  let activeRunners = []; // 현재 애니메이션 중인 { outcome, progress, lastSegmentIdx }
  let isAnimating = false;
  let isMasked = false;
  let seqCancelled = false;
  let animRafId = null;

  function clampCount(val) {
    const num = parseInt(val, 10);
    if (Number.isNaN(num)) return 4;
    return Math.max(CONFIG.minPlayers, Math.min(CONFIG.maxPlayers, num));
  }

  function getDefaultOutcomeText(index, total, preset = "winner") {
    if (preset === "coffee") {
      if (index === 0) return "☕ 커피 쏘기!";
      if (index === 1 && total >= 4) return "🍪 간식 쏘기!";
      return "😊 통과!";
    }
    if (preset === "order") {
      return `${index + 1}등 🏅`;
    }
    if (preset === "clear") {
      return "";
    }
    // 기본: 당첨 1명
    return index === 0 ? "🎉 당첨!" : "통과";
  }

  function readCurrentInputs() {
    const names = [];
    const results = [];
    entriesContainer.querySelectorAll(".entry-row").forEach((row) => {
      names.push(row.querySelector(".name-input").value);
      results.push(row.querySelector(".result-input").value);
    });
    return { names, results };
  }

  function renderEntryInputs(count, presetOverride = null) {
    const existing = readCurrentInputs();
    entriesContainer.innerHTML = "";

    for (let i = 0; i < count; i++) {
      const row = document.createElement("div");
      row.className = "entry-row";

      const badge = document.createElement("div");
      badge.className = "entry-index";
      badge.style.background = PALETTE[i % PALETTE.length];
      badge.textContent = String(i + 1);

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.className = "entry-input name-input";
      nameInput.maxLength = 16;
      nameInput.placeholder = `참여자 ${i + 1} 이름`;
      nameInput.value =
        existing.names[i] !== undefined
          ? existing.names[i]
          : DEFAULT_NAMES[i] || `참가자 ${i + 1}`;

      const resultInput = document.createElement("input");
      resultInput.type = "text";
      resultInput.className = "entry-input result-input";
      resultInput.maxLength = 24;
      resultInput.placeholder = `결과 ${i + 1} (예: 당첨, 벌칙)`;
      if (presetOverride !== null) {
        resultInput.value = getDefaultOutcomeText(i, count, presetOverride);
      } else if (existing.results[i] !== undefined) {
        resultInput.value = existing.results[i];
      } else {
        resultInput.value = getDefaultOutcomeText(i, count, "winner");
      }

      row.append(badge, nameInput, resultInput);
      entriesContainer.appendChild(row);
    }
  }

  function updateCount(newCount) {
    const clamped = clampCount(newCount);
    playerCountInput.value = String(clamped);
    renderEntryInputs(clamped);
  }

  // 프리셋 버튼 이벤트
  document.querySelectorAll(".btn-preset").forEach((btn) => {
    btn.addEventListener("click", () => {
      const count = clampCount(playerCountInput.value);
      renderEntryInputs(count, btn.dataset.preset);
    });
  });

  decreaseCountBtn.addEventListener("click", () => {
    updateCount(clampCount(playerCountInput.value) - 1);
  });

  increaseCountBtn.addEventListener("click", () => {
    updateCount(clampCount(playerCountInput.value) + 1);
  });

  playerCountInput.addEventListener("change", () => {
    updateCount(playerCountInput.value);
  });

  soundToggleBtn.addEventListener("click", () => {
    const next = !sound.enabled;
    sound.setEnabled(next);
    soundToggleBtn.textContent = next ? "🔊 음향 ON" : "🔇 음향 OFF";
    soundToggleBtn.classList.toggle("active", next);
  });

  /* =========================================================
   * 4. Flask API 호출 및 보드 렌더링
   * ========================================================= */
  async function generateLadder() {
    setupError.textContent = "";
    const count = clampCount(playerCountInput.value);
    const { names, results } = readCurrentInputs();

    const participants = names.slice(0, count);
    const outcomes = results.slice(0, count);

    generateBtn.disabled = true;
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participants, results: outcomes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setupError.textContent = data.error || "사다리 생성에 실패했습니다.";
        return;
      }

      stopAnimations();
      gameData = data;
      completedSet = new Set();
      activeRunners = [];
      isMasked = false;
      updateMaskUI();

      renderGameBoard();
      gameSection.classList.remove("hidden");
      showSummaryBtn.classList.add("hidden");
      liveResultsSection.classList.add("hidden");
      liveResultsGrid.innerHTML = "";

      // 부드럽게 게임 보드로 스크롤
      gameSection.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (err) {
      setupError.textContent = "서버 통신 중 오류가 발생했습니다. Flask 서버 상태를 확인해주세요.";
      console.error(err);
    } finally {
      generateBtn.disabled = false;
    }
  }

  function renderGameBoard() {
    if (!gameData) return;
    const n = gameData.numPlayers;
    const minBoardWidth = Math.max(620, n * 105);
    boardContainer.style.minWidth = `${minBoardWidth}px`;

    topPlayersRow.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
    bottomResultsRow.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;

    // 상단 참여자 버튼 생성
    topPlayersRow.innerHTML = "";
    gameData.outcomes.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "player-chip-btn";
      btn.dataset.playerIndex = String(item.playerIndex);
      btn.style.borderColor = item.color;
      btn.innerHTML = `
        <span class="player-dot" style="background:${item.color}"></span>
        <span class="player-name"></span>
        <span class="player-status">클릭해서 출발</span>
      `;
      btn.querySelector(".player-name").textContent = item.playerName;
      btn.addEventListener("click", () => {
        sound.ensureContext();
        runSinglePlayer(item.playerIndex);
      });
      topPlayersRow.appendChild(btn);
    });

    // 하단 결과 박스 생성
    bottomResultsRow.innerHTML = "";
    gameData.results.forEach((text, idx) => {
      const box = document.createElement("div");
      box.className = "result-box";
      box.dataset.resultIndex = String(idx);
      box.innerHTML = `<span class="result-text"></span>`;
      box.querySelector(".result-text").textContent = text;
      bottomResultsRow.appendChild(box);
    });

    requestAnimationFrame(() => {
      resizeLadderCanvas();
      drawLadder();
    });
  }

  /* =========================================================
   * 5. 사다리 Canvas 좌표 계산 및 그리기
   * ========================================================= */
  function resizeLadderCanvas() {
    const rect = ladderCanvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    ladderCanvas.width = Math.max(1, Math.floor(rect.width * dpr));
    ladderCanvas.height = Math.max(1, Math.floor(rect.height * dpr));
    const ctx = ladderCanvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getGeometry() {
    const rect = ladderCanvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    const n = gameData.numPlayers;
    const colWidth = width / n;
    const padY = 18;
    const usableH = height - padY * 2;

    const colX = (col) => colWidth * (col + 0.5);
    const normY = (y) => padY + y * usableH;

    return { width, height, colX, normY };
  }

  function computePolyline(outcome, geo) {
    const pts = outcome.path.map((pt) => ({
      x: geo.colX(pt.col),
      y: geo.normY(pt.y),
    }));
    let totalLen = 0;
    const segLens = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].y - pts[i].y);
      segLens.push(len);
      totalLen += len;
    }
    return { pts, segLens, totalLen };
  }

  function drawPartialPath(ctx, poly, ratio, color, lineWidth, alpha = 1, drawMarker = false) {
    const targetDist = poly.totalLen * Math.max(0, Math.min(1, ratio));
    let walked = 0;
    let headX = poly.pts[0].x;
    let headY = poly.pts[0].y;
    let currentSegment = 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (drawMarker) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
    }

    ctx.beginPath();
    ctx.moveTo(poly.pts[0].x, poly.pts[0].y);

    for (let i = 0; i < poly.segLens.length; i++) {
      const segLen = poly.segLens[i];
      if (walked + segLen <= targetDist) {
        ctx.lineTo(poly.pts[i + 1].x, poly.pts[i + 1].y);
        walked += segLen;
        headX = poly.pts[i + 1].x;
        headY = poly.pts[i + 1].y;
        currentSegment = i + 1;
      } else {
        const remain = targetDist - walked;
        const frac = segLen > 0 ? remain / segLen : 0;
        headX = poly.pts[i].x + (poly.pts[i + 1].x - poly.pts[i].x) * frac;
        headY = poly.pts[i].y + (poly.pts[i + 1].y - poly.pts[i].y) * frac;
        ctx.lineTo(headX, headY);
        currentSegment = i;
        break;
      }
    }
    ctx.stroke();

    if (drawMarker) {
      ctx.shadowBlur = 16;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(headX, headY, 9.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(headX, headY, 6.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return currentSegment;
  }

  function drawLadder() {
    if (!gameData) return;
    const ctx = ladderCanvas.getContext("2d");
    const geo = getGeometry();
    ctx.clearRect(0, 0, geo.width, geo.height);

    // 1) 기본 세로 기둥
    ctx.save();
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    for (let col = 0; col < gameData.numPlayers; col++) {
      const x = geo.colX(col);
      ctx.beginPath();
      ctx.moveTo(x, geo.normY(0));
      ctx.lineTo(x, geo.normY(1));
      ctx.stroke();
    }

    // 2) 가로 발판 (rungs)
    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 5;
    gameData.rungs.forEach((rung) => {
      const x1 = geo.colX(rung.col);
      const x2 = geo.colX(rung.col + 1);
      const y = geo.normY((rung.level + 1) / (gameData.levels + 1));
      ctx.beginPath();
      ctx.moveTo(x1, y);
      ctx.lineTo(x2, y);
      ctx.stroke();
    });
    ctx.restore();

    // 3) 이미 완료된 경로들 (배경으로 은은하게 유지)
    completedSet.forEach((pIdx) => {
      const isCurrentlyRunning = activeRunners.some((r) => r.outcome.playerIndex === pIdx);
      if (isCurrentlyRunning) return;
      const outcome = gameData.outcomes[pIdx];
      const poly = computePolyline(outcome, geo);
      const isFocused = activeRunners.length === 0;
      drawPartialPath(ctx, poly, 1, outcome.color, isFocused ? 5.5 : 4, isFocused ? 0.52 : 0.28, false);
    });

    // 4) 현재 애니메이션 중인 경로 및 마커
    activeRunners.forEach((runner) => {
      const poly = computePolyline(runner.outcome, geo);
      const segIdx = drawPartialPath(
        ctx,
        poly,
        runner.progress,
        runner.outcome.color,
        7,
        1,
        true
      );
      if (segIdx !== runner.lastSegmentIdx) {
        runner.lastSegmentIdx = segIdx;
        if (activeRunners.length === 1) {
          sound.playStepTick(segIdx);
        }
      }
    });
  }

  /* =========================================================
   * 6. 애니메이션 실행 & 최종 결정 팝업 트리거
   * ========================================================= */
  function stopAnimations() {
    seqCancelled = true;
    if (animRafId) {
      cancelAnimationFrame(animRafId);
      animRafId = null;
    }
    isAnimating = false;
    activeRunners = [];
    setControlsDisabled(false);
  }

  function setControlsDisabled(disabled) {
    runAllBtn.disabled = disabled;
    runSeqBtn.disabled = disabled;
    shuffleBtn.disabled = disabled;
    topPlayersRow.querySelectorAll(".player-chip-btn").forEach((btn) => {
      btn.disabled = disabled;
    });
  }

  function markPlayerFinished(outcome) {
    completedSet.add(outcome.playerIndex);

    // 상단 버튼 업데이트
    const pBtn = topPlayersRow.querySelector(
      `.player-chip-btn[data-player-index="${outcome.playerIndex}"]`
    );
    if (pBtn) {
      pBtn.classList.remove("active-runner");
      pBtn.classList.add("completed");
      pBtn.querySelector(".player-status").textContent = `➔ ${outcome.resultText}`;
    }

    // 하단 결과 박스 강조
    const rBox = bottomResultsRow.querySelector(
      `.result-box[data-result-index="${outcome.resultIndex}"]`
    );
    if (rBox) {
      rBox.classList.add("landed");
      let tag = rBox.querySelector(".result-winner-tag");
      if (!tag) {
        tag = document.createElement("span");
        tag.className = "result-winner-tag";
        rBox.appendChild(tag);
      }
      tag.style.background = outcome.color;
      tag.textContent = outcome.playerName;
    }

    renderLiveResults();

    if (completedSet.size === gameData.numPlayers) {
      showSummaryBtn.classList.remove("hidden");
    }
  }

  function renderLiveResults() {
    if (!gameData || completedSet.size === 0) return;
    liveResultsSection.classList.remove("hidden");
    liveResultsGrid.innerHTML = "";

    gameData.outcomes.forEach((outcome) => {
      if (!completedSet.has(outcome.playerIndex)) return;
      const pill = document.createElement("div");
      pill.className = "live-pill";
      pill.innerHTML = `
        <span class="live-pill-dot" style="background:${outcome.color}"></span>
        <span class="live-p-name"></span>
        <span>➔</span>
        <strong class="live-p-res"></strong>
      `;
      pill.querySelector(".live-p-name").textContent = outcome.playerName;
      pill.querySelector(".live-p-res").textContent = outcome.resultText;
      liveResultsGrid.appendChild(pill);
    });
  }

  function animateRunners(outcomes, durationMs = 2100) {
    return new Promise((resolve) => {
      isAnimating = true;
      setControlsDisabled(true);

      // 사다리 가림막이 켜져 있었다면 실행 시 살짝 공개
      if (isMasked) {
        isMasked = false;
        updateMaskUI();
      }

      activeRunners = outcomes.map((outcome) => ({
        outcome,
        progress: 0,
        lastSegmentIdx: -1,
      }));

      outcomes.forEach((o) => {
        const btn = topPlayersRow.querySelector(
          `.player-chip-btn[data-player-index="${o.playerIndex}"]`
        );
        if (btn) btn.classList.add("active-runner");
      });

      const startTime = performance.now();

      const step = (now) => {
        const elapsed = now - startTime;
        const rawT = Math.min(1, elapsed / durationMs);
        // 부드러운 가감속 이징
        const eased = rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;

        activeRunners.forEach((r) => {
          r.progress = eased;
        });

        drawLadder();

        if (rawT < 1) {
          animRafId = requestAnimationFrame(step);
        } else {
          animRafId = null;
          outcomes.forEach((o) => markPlayerFinished(o));
          activeRunners = [];
          isAnimating = false;
          setControlsDisabled(false);
          drawLadder();
          resolve();
        }
      };

      animRafId = requestAnimationFrame(step);
    });
  }

  async function runSinglePlayer(playerIndex) {
    if (!gameData || isAnimating) return;
    const outcome = gameData.outcomes[playerIndex];
    if (!outcome) return;

    await animateRunners([outcome], 1950);
    // 최종 결정과 동시에 팝업창 + 음향 + 팡파레 이미지/폭죽 실행!
    openDecisionPopup({ mode: "single", outcome });
  }

  async function runAllSimultaneous() {
    if (!gameData || isAnimating) return;
    sound.ensureContext();
    await animateRunners(gameData.outcomes, 2400);
    // 최종 결정과 동시에 전체 결과 팝업창 + 음향 + 팡파레 실행!
    openDecisionPopup({ mode: "all", outcomes: gameData.outcomes });
  }

  async function runSequential() {
    if (!gameData || isAnimating) return;
    sound.ensureContext();
    seqCancelled = false;

    const remaining = gameData.outcomes.filter((o) => !completedSet.has(o.playerIndex));
    const targets = remaining.length > 0 ? remaining : gameData.outcomes;

    for (const outcome of targets) {
      if (seqCancelled) return;
      await animateRunners([outcome], 1450);
    }

    if (!seqCancelled) {
      openDecisionPopup({ mode: "all", outcomes: gameData.outcomes });
    }
  }

  /* =========================================================
   * 7. 최종 결정 팝업창 + 팡파레 음향/이미지 동시 트리거
   * ========================================================= */
  function triggerCelebrationEffects() {
    sound.playFanfare();
    confetti.burst();
    // 2차 보조 폭죽으로 팡파레 여운 강화
    setTimeout(() => {
      if (!resultModal.classList.contains("hidden")) {
        confetti.burst();
      }
    }, 520);
  }

  function openDecisionPopup({ mode, outcome = null, outcomes = [] }) {
    if (mode === "single" && outcome) {
      modalBadge.textContent = "🎊 최종 결정 완료! 🎊";
      modalTitle.textContent = `${outcome.playerName}님의 최종 결과!`;
      modalPlayerChip.textContent = outcome.playerName;
      modalPlayerChip.style.background = outcome.color;
      modalOutcomeText.textContent = outcome.resultText;

      singleResultView.classList.remove("hidden");
      allResultsView.classList.add("hidden");
    } else {
      modalBadge.textContent = "🏆 전체 사다리 최종 결정! 🏆";
      modalTitle.textContent = "모든 참여자의 결과가 결정되었습니다!";
      modalResultsList.innerHTML = "";

      outcomes.forEach((item) => {
        const li = document.createElement("li");
        li.className = "modal-results-item";
        li.innerHTML = `
          <div class="modal-results-left">
            <span class="live-pill-dot" style="background:${item.color}"></span>
            <span class="m-name"></span>
          </div>
          <span class="modal-results-right"></span>
        `;
        li.querySelector(".m-name").textContent = item.playerName;
        li.querySelector(".modal-results-right").textContent = item.resultText;
        modalResultsList.appendChild(li);
      });

      singleResultView.classList.add("hidden");
      allResultsView.classList.remove("hidden");
    }

    resultModal.classList.remove("hidden");
    // 최종 결정 팝업 표시와 정확히 동시에 음향 및 팡파레 효과 발동!
    triggerCelebrationEffects();
  }

  function closeDecisionPopup() {
    resultModal.classList.add("hidden");
  }

  function updateMaskUI() {
    maskOverlay.classList.toggle("hidden", !isMasked);
    maskToggleBtn.classList.toggle("active-state", isMasked);
    maskToggleBtn.textContent = isMasked ? "👀 사다리 보기" : "🙈 사다리 가리기";
  }

  // 이벤트 바인딩
  generateBtn.addEventListener("click", () => {
    sound.ensureContext();
    generateLadder();
  });

  shuffleBtn.addEventListener("click", () => {
    sound.ensureContext();
    generateLadder();
  });

  runAllBtn.addEventListener("click", runAllSimultaneous);
  runSeqBtn.addEventListener("click", runSequential);

  maskToggleBtn.addEventListener("click", () => {
    isMasked = !isMasked;
    updateMaskUI();
  });

  showSummaryBtn.addEventListener("click", () => {
    if (!gameData) return;
    openDecisionPopup({ mode: "all", outcomes: gameData.outcomes });
  });

  replayFanfareBtn.addEventListener("click", () => {
    triggerCelebrationEffects();
  });

  modalConfirmBtn.addEventListener("click", closeDecisionPopup);
  modalCloseX.addEventListener("click", closeDecisionPopup);
  resultModal.addEventListener("click", (e) => {
    if (e.target === resultModal) closeDecisionPopup();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !resultModal.classList.contains("hidden")) {
      closeDecisionPopup();
    }
  });

  window.addEventListener("resize", () => {
    if (!gameData) return;
    resizeLadderCanvas();
    drawLadder();
  });

  // 초기 4명 입력 폼 렌더링
  renderEntryInputs(clampCount(playerCountInput.value), "winner");
})();
