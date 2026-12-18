"use strict";

/* =========================================================
   Configuração
   ========================================================= */
const LETTERS = ["B", "I", "N", "G", "O"];
const COLORS = { B: "#c4473d", I: "#2e8b5e", N: "#dcae45", G: "#4a7fa8", O: "#9a3045" };
const INK = { B: "#fff", I: "#fff", N: "#2b2006", G: "#fff", O: "#fff" };
const ALL = Array.from({ length: 75 }, (_, i) => i + 1);
const STORAGE_KEY = "bingo-natal-v1";
const MIX_TIME = 3500; // ms girando o globo antes de sair a bola
const SETTLE_TIME = 1100; // ms com o globo parado, bolas assentando
const EXIT_TIME = 700; // ms da bola sorteada descendo até a abertura
const TAU = Math.PI * 2;

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const letterOf = (n) => LETTERS[Math.floor((n - 1) / 15)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (sel) => document.querySelector(sel);

/** Inteiro aleatório em [0, max) sem viés, usando o gerador criptográfico. */
function randomInt(max) {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  let x;
  do {
    crypto.getRandomValues(buf);
    x = buf[0];
  } while (x >= limit);
  return x % max;
}

/* =========================================================
   Estado (persistido no navegador para sobreviver a um F5)
   ========================================================= */
const state = { drawn: [], sound: true, voice: true, busy: false };

function load() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (Array.isArray(data.drawn)) {
      const seen = new Set();
      state.drawn = data.drawn.filter((n) => Number.isInteger(n) && n >= 1 && n <= 75 && !seen.has(n) && seen.add(n));
    }
    if (typeof data.sound === "boolean") state.sound = data.sound;
    if (typeof data.voice === "boolean") state.voice = data.voice;
  } catch {
    /* estado corrompido: começa do zero */
  }
}

function save() {
  const { drawn, sound, voice } = state;
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ drawn, sound, voice }));
}

const remaining = () => {
  const set = new Set(state.drawn);
  return ALL.filter((n) => !set.has(n));
};

/* =========================================================
   Globo (canvas com física simples)
   ========================================================= */
class Globe {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.balls = [];
    this.mixing = false;
    this.exitN = null; // bola que está indo para a abertura
    this.rb = 0.078; // raio da bola relativo ao raio do globo
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = this.canvas.clientWidth;
    this.size = s;
    this.canvas.width = Math.round(s * dpr);
    this.canvas.height = Math.round(s * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.R = s * 0.48;
  }

  /** Diâmetro, em pixels de tela, de uma bola dentro do globo. */
  get ballPx() {
    return 2 * this.rb * this.R;
  }

  setNumbers(nums) {
    const want = new Set(nums);
    this.balls = this.balls.filter((b) => want.has(b.n));
    const have = new Set(this.balls.map((b) => b.n));
    for (const n of nums) if (!have.has(n)) this.balls.push(this.spawn(n));
  }

  spawn(n) {
    const a = Math.random() * TAU;
    const d = Math.sqrt(Math.random()) * (0.85 - this.rb);
    return {
      n,
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.6,
      color: COLORS[letterOf(n)],
    };
  }

  remove(n) {
    this.balls = this.balls.filter((b) => b.n !== n);
  }

  frame(t) {
    const dt = Math.min((t - this.last) / 1000, 1 / 30);
    this.last = t;
    const sub = 3;
    for (let i = 0; i < sub; i++) this.step(dt / sub);
    this.draw();
    requestAnimationFrame((tt) => this.frame(tt));
  }

  step(dt) {
    const { rb, mixing } = this;
    const lim = 1 - rb;
    const e = mixing ? 0.9 : 0.45; // elasticidade
    const damp = mixing ? 0.35 : 1.4;
    const maxV = 3.5;

    for (const b of this.balls) {
      if (mixing) {
        // redemoinho + empurrões aleatórios, como um globo girando
        b.vx += (-b.y * 7 + (Math.random() - 0.5) * 40) * dt;
        b.vy += (b.x * 7 + (Math.random() - 0.5) * 40 + 1) * dt;
      } else {
        b.vy += 3.2 * dt; // gravidade
      }
      b.vx *= 1 - damp * dt;
      b.vy *= 1 - damp * dt;
      const v = Math.hypot(b.vx, b.vy);
      if (v > maxV) {
        b.vx *= maxV / v;
        b.vy *= maxV / v;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.n === this.exitN) {
        // bola sorteada: desliza até a abertura, no fundo do globo
        const k = Math.min(1, 7 * dt);
        b.x += (0 - b.x) * k;
        b.y += (lim - b.y) * k;
        b.vx *= 0.5;
        b.vy *= 0.5;
      }
      const d = Math.hypot(b.x, b.y);
      if (d > lim) {
        const nx = b.x / d;
        const ny = b.y / d;
        b.x = nx * lim;
        b.y = ny * lim;
        const vn = b.vx * nx + b.vy * ny;
        if (vn > 0) {
          b.vx -= (1 + e) * vn * nx;
          b.vy -= (1 + e) * vn * ny;
        }
      }
    }

    const balls = this.balls;
    const min = 2 * rb;
    const min2 = min * min;
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min2 || d2 < 1e-9) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d;
        const ny = dy / d;
        const push = (min - d) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          const imp = (-(1 + e) * rel) / 2;
          a.vx -= imp * nx;
          a.vy -= imp * ny;
          b.vx += imp * nx;
          b.vy += imp * ny;
        }
      }
    }
  }

  draw() {
    const { ctx, size, R } = this;
    const cx = size / 2;
    const cy = size / 2;
    ctx.clearRect(0, 0, size, size);

    // vidro (fundo)
    const glass = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R);
    glass.addColorStop(0, "rgba(255,255,255,0.10)");
    glass.addColorStop(0.7, "rgba(255,255,255,0.03)");
    glass.addColorStop(1, "rgba(255,255,255,0.12)");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.fillStyle = glass;
    ctx.fill();

    // bolas
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.clip();
    const pr = this.rb * R;
    ctx.font = `600 ${pr * 0.68}px Outfit, system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const b of this.balls) {
      const px = cx + b.x * R;
      const py = cy + b.y * R;
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, TAU);
      ctx.fillStyle = b.color;
      ctx.fill();
      const shade = ctx.createRadialGradient(px - pr * 0.35, py - pr * 0.4, pr * 0.05, px, py, pr);
      shade.addColorStop(0, "rgba(255,255,255,0.55)");
      shade.addColorStop(0.45, "rgba(255,255,255,0)");
      shade.addColorStop(1, "rgba(0,0,0,0.32)");
      ctx.fillStyle = shade;
      ctx.fill();
      if (pr >= 8) {
        ctx.beginPath();
        ctx.arc(px, py, pr * 0.52, 0, TAU);
        ctx.fillStyle = "#f7f2e8";
        ctx.fill();
        ctx.fillStyle = "#1c1c1c";
        ctx.fillText(b.n, px, py + pr * 0.04);
      }
    }
    ctx.restore();

    // reflexo e aro
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.86, Math.PI * 1.08, Math.PI * 1.42);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = R * 0.035;
    ctx.lineCap = "round";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.strokeStyle = "rgba(233,201,122,0.6)";
    ctx.lineWidth = Math.max(2, R * 0.014);
    ctx.stroke();
  }
}

/* =========================================================
   Neve de fundo
   ========================================================= */
function startSnow(canvas) {
  if (reducedMotion()) return;
  const ctx = canvas.getContext("2d");
  let flakes = [];
  let w = 0;
  let h = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = innerWidth;
    h = innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(240, Math.round((w * h) / 8000));
    flakes = Array.from({ length: count }, () => {
      const d = Math.random() ** 1.6; // profundidade: 0 = longe e pequeno, 1 = perto e grande
      return {
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.1 + d * 3.4,
        vy: 28 + d * 62,
        sway: 10 + d * 22,
        phase: Math.random() * TAU,
        a: 0.35 + d * 0.55,
      };
    });
  }

  let last = performance.now();
  function loop(t) {
    const dt = Math.min((t - last) / 1000, 0.05);
    last = t;
    ctx.clearRect(0, 0, w, h);
    for (const f of flakes) {
      f.y += f.vy * dt;
      f.phase += dt * 0.8;
      f.x += Math.sin(f.phase) * f.sway * dt;
      if (f.y > h + 8) {
        f.y = -8;
        f.x = Math.random() * w;
      }
      if (f.r > 2.6) {
        // halo suave nos flocos maiores
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 2, 0, TAU);
        ctx.fillStyle = `rgba(255,255,255,${f.a * 0.15})`;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, TAU);
      ctx.fillStyle = `rgba(255,255,255,${f.a})`;
      ctx.fill();
    }
    requestAnimationFrame(loop);
  }

  resize();
  addEventListener("resize", resize);
  requestAnimationFrame(loop);
}

/* =========================================================
   Som (sintetizado, sem arquivos externos) e voz
   ========================================================= */
const audio = {
  ctx: null,
  timer: null,

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
  },

  tone(freq, start, dur, vol, type = "sine") {
    const c = this.ctx;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(c.destination);
    o.start(start);
    o.stop(start + dur + 0.02);
  },

  startRattle() {
    this.stopRattle();
    const loop = () => {
      if (state.sound && this.ctx) {
        this.tone(1600 + Math.random() * 1800, this.ctx.currentTime, 0.05, 0.04, "triangle");
      }
      this.timer = setTimeout(loop, 40 + Math.random() * 90);
    };
    loop();
  },

  stopRattle() {
    clearTimeout(this.timer);
  },

  chime() {
    if (!state.sound || !this.ctx) return;
    const t = this.ctx.currentTime;
    [784, 1175, 1568].forEach((f, i) => this.tone(f, t + i * 0.09, 1.4, 0.12));
  },
};

function announce(n) {
  if (!state.voice || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(`${letterOf(n)}, ${n}`);
  u.lang = "pt-BR";
  const voice = speechSynthesis.getVoices().find((v) => v.lang && v.lang.toLowerCase().startsWith("pt"));
  if (voice) u.voice = voice;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

/* =========================================================
   Interface
   ========================================================= */
const ui = {
  board: $("#board"),
  slot: $("#current-slot"),
  history: $("#history"),
  count: $("#count"),
  outlet: $("#outlet"),
  backdrop: $("#backdrop"),
  toast: $("#toast"),
  btnDraw: $("#btn-draw"),
  btnUndo: $("#btn-undo"),
  btnSound: $("#btn-sound"),
  btnVoice: $("#btn-voice"),
  btnFull: $("#btn-full"),
  btnReset: $("#btn-reset"),
};
const cells = {};

function makeBall(n) {
  const L = letterOf(n);
  const el = document.createElement("div");
  el.className = "ball";
  el.style.setProperty("--c", COLORS[L]);
  el.setAttribute("aria-label", `${L} ${n}`);
  el.innerHTML = `<div class="ball-body"><div class="ball-face"><span class="letter">${L}</span><span class="num">${n}</span></div></div>`;
  return el;
}

function buildBoard() {
  LETTERS.forEach((L, i) => {
    const row = document.createElement("div");
    row.className = "board-row";
    row.style.setProperty("--c", COLORS[L]);
    row.style.setProperty("--ink", INK[L]);
    const head = document.createElement("div");
    head.className = "board-letter";
    head.textContent = L;
    row.append(head);
    for (let n = i * 15 + 1; n <= i * 15 + 15; n++) {
      const c = document.createElement("div");
      c.className = "cell";
      c.textContent = n;
      cells[n] = c;
      row.append(c);
    }
    ui.board.append(row);
  });
}

function render() {
  const drawn = state.drawn;
  const set = new Set(drawn);
  const last = drawn[drawn.length - 1];

  for (const n of ALL) {
    cells[n].classList.toggle("is-drawn", set.has(n));
    cells[n].classList.toggle("is-last", n === last);
  }
  ui.count.textContent = drawn.length;

  if (last) {
    ui.slot.replaceChildren(makeBall(last));
  } else {
    const hint = document.createElement("span");
    hint.className = "slot-hint";
    hint.innerHTML = "Pronto para<br>começar";
    ui.slot.replaceChildren(hint);
  }
  ui.slot.classList.toggle("is-empty", !last);

  ui.history.replaceChildren(...drawn.slice(-7, -1).reverse().map(makeBall));
  updateControls();
}

function updateControls() {
  const done = state.drawn.length >= 75;
  ui.btnDraw.disabled = state.busy || done;
  ui.btnUndo.disabled = state.busy || state.drawn.length === 0;
  ui.btnReset.disabled = state.busy;
  ui.btnSound.setAttribute("aria-pressed", String(state.sound));
  ui.btnVoice.setAttribute("aria-pressed", String(state.voice));
}

let toastTimer;
function toast(msg) {
  ui.toast.textContent = msg;
  ui.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove("show"), 2600);
}

/** Bola sai do globo, cresce no centro da tela e depois vai para "Última bola". */
async function revealBall(n) {
  const reduced = reducedMotion();
  const portrait = innerWidth < innerHeight;
  // Em telas verticais (celular) a página rola; volta ao topo para o globo ficar visível
  if (portrait) scrollTo(0, 0);
  const S = portrait
    ? Math.min(innerHeight * 0.4, innerWidth * 0.66)
    : Math.min(innerHeight * 0.46, innerWidth * 0.38);
  const el = makeBall(n);
  el.classList.add("flying");
  el.style.width = `${S}px`;
  el.style.height = `${S}px`;

  const o = ui.outlet.getBoundingClientRect();
  const ox = o.left + o.width / 2;
  const oy = o.top + o.height / 2;
  const small = globe.ballPx;
  const s = ui.slot.getBoundingClientRect();
  const sx = s.left + s.width / 2;
  const sy = s.top + s.height / 2;
  const cx = innerWidth / 2;
  const cy = innerHeight / 2;
  const tf = (x, y, size, rot = 0) =>
    `translate(${x - S / 2}px, ${y - S / 2}px) scale(${size / S}) rotate(${rot}deg)`;

  document.body.append(el);
  const D = reduced ? 1400 : 3600;

  const anim = el.animate(
    [
      { offset: 0, transform: tf(ox, oy - small * 0.4, small, -40), opacity: 0, easing: "ease-in" },
      { offset: 0.08, transform: tf(ox, oy + small * 1.3, small, -25), opacity: 1, easing: "cubic-bezier(.2,.8,.2,1)" },
      { offset: 0.38, transform: tf(cx, cy, S, 0), opacity: 1 },
      { offset: 0.74, transform: tf(cx, cy, S, 0), opacity: 1, easing: "cubic-bezier(.65,0,.25,1)" },
      { offset: 1, transform: tf(sx, sy, s.width, 0), opacity: 1 },
    ],
    { duration: D, fill: "forwards" }
  );

  const t1 = setTimeout(() => ui.backdrop.classList.add("show"), D * 0.1);
  const t2 = setTimeout(() => {
    audio.chime();
    announce(n);
  }, D * 0.36);
  const t3 = setTimeout(() => ui.backdrop.classList.remove("show"), D * 0.72);

  try {
    await anim.finished;
  } finally {
    clearTimeout(t1);
    clearTimeout(t2);
    clearTimeout(t3);
    ui.backdrop.classList.remove("show");
  }
  return el;
}

/* =========================================================
   Ações
   ========================================================= */
async function draw() {
  if (state.busy) return;
  const pool = remaining();
  if (!pool.length) return;

  state.busy = true;
  updateControls();
  audio.ensure();

  try {
    globe.mixing = true;
    audio.startRattle();
    await sleep(reducedMotion() ? 300 : MIX_TIME);

    // O globo para: as bolas caem e assentam antes de uma sair
    globe.mixing = false;
    audio.stopRattle();
    const n = pool[randomInt(pool.length)];
    if (!reducedMotion()) {
      await sleep(SETTLE_TIME);
      // A bola sorteada desce até a abertura de baixo
      globe.exitN = n;
      await sleep(EXIT_TIME);
    }
    globe.exitN = null;
    globe.remove(n);

    const flying = await revealBall(n);
    state.drawn.push(n);
    save();
    render();
    flying.remove();

    const cell = cells[n];
    cell.classList.add("pop");
    cell.addEventListener("animationend", () => cell.classList.remove("pop"), { once: true });

    if (state.drawn.length === 75) toast("Todas as 75 bolas foram sorteadas!");
  } finally {
    globe.mixing = false;
    globe.exitN = null;
    audio.stopRattle();
    state.busy = false;
    updateControls();
  }
}

function undo() {
  if (state.busy || !state.drawn.length) return;
  const n = state.drawn.pop();
  save();
  globe.setNumbers(remaining());
  render();
  toast(`Bola ${letterOf(n)} ${n} devolvida ao globo`);
}

function reset() {
  if (state.busy) return;
  if (state.drawn.length && !confirm("Reiniciar o bingo? Todas as bolas sorteadas voltarão ao globo.")) return;
  state.drawn = [];
  save();
  globe.setNumbers(ALL);
  render();
  toast("Novo jogo iniciado");
}

function toggleSound() {
  state.sound = !state.sound;
  save();
  updateControls();
  toast(state.sound ? "Som ligado" : "Som desligado");
}

function toggleVoice() {
  state.voice = !state.voice;
  if (!state.voice && "speechSynthesis" in window) speechSynthesis.cancel();
  save();
  updateControls();
  toast(state.voice ? "Voz ligada" : "Voz desligada");
}

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
}

/* =========================================================
   Inicialização
   ========================================================= */
load();
buildBoard();
const globe = new Globe($("#globe"));
globe.setNumbers(remaining());
startSnow($("#snow"));
render();

ui.btnDraw.addEventListener("click", draw);
ui.btnUndo.addEventListener("click", undo);
ui.btnReset.addEventListener("click", reset);
ui.btnSound.addEventListener("click", toggleSound);
ui.btnVoice.addEventListener("click", toggleVoice);
ui.btnFull.addEventListener("click", toggleFullscreen);

// Carrega a lista de vozes (alguns navegadores carregam de forma assíncrona)
if ("speechSynthesis" in window) speechSynthesis.getVoices();

addEventListener("keydown", (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === " " || k === "enter") {
    e.preventDefault();
    // evita que Enter/Espaço também "clique" no botão focado
    if (document.activeElement instanceof HTMLButtonElement) document.activeElement.blur();
    draw();
  } else if (k === "z" || k === "backspace") {
    undo();
  } else if (k === "m") {
    toggleSound();
  } else if (k === "v") {
    toggleVoice();
  } else if (k === "f") {
    toggleFullscreen();
  } else if (k === "h") {
    document.body.classList.toggle("hide-controls");
  }
});
