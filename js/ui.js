const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.hud = $('hud');
    this.piecesEl = $('pieces');
    this.comboEl = $('combo');
    this.comboWrap = $('comboWrap');
    this.bestEl = $('best');
    this.timerEl = $('timer');
    this.fpsEl = $('fps');
    this.powerFill = $('powerFill');
    this.powerPct = $('powerPct');
    this.powerLv = $('powerLv');
    this.powerName = $('powerName');
    this.powerTip = $('powerTip');
    this.chips = Array.from(document.querySelectorAll('.chip'));
    this.startEl = $('start');
    this.resultEl = $('result');
    this.crosshair = $('crosshair');
    this.hint = $('hint');
    this.popupsEl = $('popups');
    this.bannerEl = $('banner');
    this.toastEl = $('toast');
    this.bossbar = $('bossbar');
    this.bossFill = $('bossFill');

    this.canvas = $('fx');
    this.ctx = this.canvas.getContext('2d');
    this.trail = [];
    this.trailColor = '#9ff6ff';
    this.flash = 0;
    this.joy = { active: false, ox: 0, oy: 0, x: 0, y: 0 };
    this.isTouch = false;
    this._toastTimer = 0;
    this._bannerTimer = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.canvas.style.width = window.innerWidth + 'px';
    this.canvas.style.height = window.innerHeight + 'px';
  }

  markTouch() {
    if (this.isTouch) return;
    this.isTouch = true;
    this.hint.innerHTML = '<b>왼쪽</b> 조이스틱 이동 · <b>오른쪽 스와이프</b> 베기';
  }

  /* ---------- HUD ---------- */
  setPieces(n) {
    if (this.piecesEl.textContent === String(n)) return;
    this.piecesEl.textContent = n;
    this.piecesEl.classList.remove('pump');
    void this.piecesEl.offsetWidth;
    this.piecesEl.classList.add('pump');
  }

  setCombo(n) {
    if (n <= 1) {
      this.comboWrap.classList.remove('show', 'hot');
      return;
    }
    this.comboWrap.classList.add('show');
    this.comboWrap.classList.toggle('hot', n >= 5);
    this.comboEl.textContent = n;
  }

  setBest(n) {
    this.bestEl.textContent = n > 1 ? `BEST ×${n}` : '';
  }

  setTimer(t) {
    const v = Math.max(0, Math.ceil(t));
    this.timerEl.textContent = v;
    this.timerEl.classList.toggle('warn', v <= 10);
  }

  setPower(p, level, levelName) {
    const v = Math.round(p);
    this.powerFill.style.width = v + '%';
    this.powerFill.classList.toggle('full', p >= 99.5);
    this.powerPct.textContent = v + '%';
    this.powerLv.textContent = 'LV.' + level;
    this.powerName.textContent = levelName || '검기';
  }

  setLevel(level) {
    this.chips.forEach((chip) => {
      const tier = Number(chip.dataset.tier);
      const unlocked = tier <= level - 1;
      const wasOn = chip.classList.contains('on');
      chip.classList.toggle('on', unlocked);
      chip.classList.toggle('locked', !unlocked);
      if (unlocked && !wasOn) {
        chip.classList.remove('unlock');
        void chip.offsetWidth;
        chip.classList.add('unlock');
      }
    });
  }

  setPowerTip(text) {
    this.powerTip.textContent = text;
  }

  setFps(fps) {
    this.fpsEl.textContent = Math.round(fps) + ' fps';
  }

  setHint(text) {
    this.hint.innerHTML = text;
  }

  fadeHint() {
    this.hint.classList.add('fade');
  }

  /* ---------- trail & fx canvas ---------- */
  addTrailPoint(x, y) {
    this.trail.push({ x, y, t: performance.now() });
    if (this.trail.length > 90) this.trail.shift();
  }

  clearTrail() {
    this.trail.length = 0;
  }

  setTrailColor(c) {
    this.trailColor = c;
  }

  setJoystick(active, ox, oy, x, y) {
    this.joy.active = active;
    this.joy.ox = ox;
    this.joy.oy = oy;
    this.joy.x = x;
    this.joy.y = y;
  }

  flashScreen(a = 0.5) {
    this.flash = Math.max(this.flash, a);
  }

  pulseCrosshair() {
    this.crosshair.classList.add('hit');
    clearTimeout(this._chTimer);
    this._chTimer = setTimeout(() => this.crosshair.classList.remove('hit'), 120);
  }

  tick(dt) {
    const ctx = this.ctx;
    const dpr = this.dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width / dpr, this.canvas.height / dpr);
    ctx.globalCompositeOperation = 'lighter';

    const now = performance.now();
    const life = 230;
    const pts = this.trail;
    while (pts.length && now - pts[0].t > life) pts.shift();

    if (pts.length > 1) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 1; i < pts.length; i++) {
        const age = (now - pts[i].t) / life;
        const a = Math.max(0, 1 - age);
        if (a <= 0.02) continue;
        ctx.strokeStyle = this.trailColor;
        ctx.globalAlpha = a * 0.42;
        ctx.lineWidth = 3 + 18 * a;
        ctx.shadowBlur = 26 * a;
        ctx.shadowColor = this.trailColor;
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();

        ctx.globalAlpha = a * 0.95;
        ctx.lineWidth = 1 + 3.2 * a;
        ctx.shadowBlur = 10 * a;
        ctx.strokeStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
        ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
    }

    if (this.joy.active) {
      const { ox, oy, x, y } = this.joy;
      ctx.globalCompositeOperation = 'source-over';
      ctx.beginPath();
      ctx.arc(ox, oy, 52, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 20, 36, 0.35)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 220, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
      const kx = ox + x * 44;
      const ky = oy + y * 44;
      ctx.beginPath();
      ctx.arc(kx, ky, 24, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(111, 242, 255, 0.5)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 250, 255, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (this.flash > 0.004) {
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(
        this.canvas.width / dpr * 0.5, this.canvas.height / dpr * 0.5, 0,
        this.canvas.width / dpr * 0.5, this.canvas.height / dpr * 0.5, Math.max(this.canvas.width, this.canvas.height) * 0.6
      );
      g.addColorStop(0, `rgba(255,255,255,${this.flash * 0.35})`);
      g.addColorStop(1, 'rgba(120,220,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.canvas.width / dpr, this.canvas.height / dpr);
      this.flash *= Math.pow(0.02, dt);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- transient text ---------- */
  popupAt(x, y, text, cls = '') {
    const d = document.createElement('div');
    d.className = 'popup ' + cls;
    d.textContent = text;
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    this.popupsEl.appendChild(d);
    setTimeout(() => d.remove(), 1200);
  }

  banner(text, cls = '') {
    const el = this.bannerEl;
    el.textContent = text;
    el.className = 'banner ' + cls;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => el.classList.remove('show'), 1400);
  }

  toast(text) {
    const el = this.toastEl;
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 1500);
  }

  showBossBar(show, pct = 1) {
    this.bossbar.classList.toggle('hidden', !show);
    this.bossFill.style.width = Math.max(0, pct * 100) + '%';
  }

  /* ---------- screens ---------- */
  showHUD(show) {
    this.hud.classList.toggle('hidden', !show);
  }

  hideStart() {
    this.startEl.classList.add('hidden');
  }

  showStart() {
    this.startEl.classList.remove('hidden');
  }

  showResult(stats) {
    $('rPieces').textContent = stats.pieces;
    $('rCombo').textContent = stats.combo;
    $('rBoss').textContent = stats.boss;
    $('rScore').textContent = stats.score.toLocaleString('ko-KR');
    this.resultEl.classList.remove('hidden');
  }

  hideResult() {
    this.resultEl.classList.add('hidden');
  }
}
