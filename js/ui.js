const $ = (id) => document.getElementById(id);

export class UI {
  constructor() {
    this.hud = $('hud');
    this.killsEl = $('kills');
    this.comboEl = $('combo');
    this.comboWrap = $('comboWrap');
    this.bestEl = $('best');
    this.timerEl = $('timer');
    this.fpsEl = $('fps');
    this.waveEl = $('wave');
    this.lvEl = $('lv');
    this.lvNameEl = $('lvName');
    this.xpFill = $('xpFill');
    this.xpPct = $('xpPct');
    this.xpNext = $('xpNext');
    this.startEl = $('start');
    this.resultEl = $('result');
    this.crosshair = $('crosshair');
    this.hint = $('hint');
    this.popupsEl = $('popups');
    this.bannerEl = $('banner');
    this.toastEl = $('toast');
    this.bossbar = $('bossbar');
    this.bossName = $('bossName');
    this.bossFill = $('bossFill');
    this.slashBtn = $('slashBtn');
    this.rotateBadge = $('rotateBadge');

    this.canvas = $('fx');
    this.ctx = this.canvas.getContext('2d');
    this.trail = [];
    this.trailColor = '#9ff6ff';
    this.flash = 0;
    this.hurt = 0;
    this.joy = { active: false, ox: 0, oy: 0, x: 0, y: 0 };
    this.isTouch = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
    document.body.classList.toggle('touch', this.isTouch);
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
    this.joyR = Math.max(44, Math.min(58, Math.min(window.innerWidth, window.innerHeight) * 0.15));
  }

  markTouch() {
    if (this.isTouch) return;
    this.isTouch = true;
    document.body.classList.add('touch');
  }

  /* ---------- HUD ---------- */
  setKills(n) {
    if (this.killsEl.textContent === String(n)) return;
    this.killsEl.textContent = n;
    this.killsEl.classList.remove('pump');
    void this.killsEl.offsetWidth;
    this.killsEl.classList.add('pump');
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
    if (this.timerEl.textContent === String(v)) return;
    this.timerEl.textContent = v;
    this.timerEl.classList.toggle('warn', v <= 10);
  }

  setWave(n) {
    this.waveEl.textContent = 'WAVE ' + n;
  }

  setLevel(level, name) {
    this.lvEl.textContent = 'LV.' + level;
    this.lvNameEl.textContent = name;
    this.hud.dataset.lv = String(level);
    this.lvEl.classList.remove('up');
    void this.lvEl.offsetWidth;
    this.lvEl.classList.add('up');
  }

  setXp(pct, pctLabel, nextLabel) {
    const v = Math.max(0, Math.min(100, pct));
    this.xpFill.style.width = v + '%';
    this.xpFill.classList.toggle('full', v >= 99.5);
    this.xpPct.textContent = pctLabel;
    this.xpNext.textContent = nextLabel;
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

  damage(a = 0.8) {
    this.hurt = Math.max(this.hurt, a);
  }

  pulseCrosshair() {
    this.crosshair.classList.add('hit');
    clearTimeout(this._chTimer);
    this._chTimer = setTimeout(() => this.crosshair.classList.remove('hit'), 120);
  }

  tick(dt) {
    const ctx = this.ctx;
    const dpr = this.dpr;
    const W = this.canvas.width / dpr;
    const H = this.canvas.height / dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    const now = performance.now();
    const life = 240;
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
      const R = this.joyR;
      ctx.globalCompositeOperation = 'source-over';
      const grad = ctx.createRadialGradient(ox, oy, R * 0.2, ox, oy, R);
      grad.addColorStop(0, 'rgba(40, 90, 130, 0.30)');
      grad.addColorStop(1, 'rgba(8, 16, 30, 0.10)');
      ctx.beginPath();
      ctx.arc(ox, oy, R, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(140, 220, 255, 0.42)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(ox, oy, R * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(140, 220, 255, 0.13)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const kx = ox + x * R * 0.82;
      const ky = oy + y * R * 0.82;
      ctx.beginPath();
      ctx.arc(kx, ky, R * 0.44, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(111, 242, 255, 0.42)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(230, 250, 255, 0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (this.flash > 0.004) {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.6);
      g.addColorStop(0, `rgba(255,255,255,${this.flash * 0.35})`);
      g.addColorStop(1, 'rgba(120,220,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      this.flash *= Math.pow(0.02, dt);
    }

    if (this.hurt > 0.004) {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.22, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
      g.addColorStop(0, 'rgba(255, 40, 30, 0)');
      g.addColorStop(1, `rgba(255, 30, 20, ${this.hurt * 0.55})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      this.hurt *= Math.pow(0.008, dt);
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

  toast(text, ms = 1500) {
    const el = this.toastEl;
    el.textContent = text;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  showBoss(name) {
    this.bossName.textContent = name;
    this.bossFill.style.width = '100%';
    this.bossbar.classList.remove('hidden');
  }

  hideBoss() {
    this.bossbar.classList.add('hidden');
  }

  setBossPct(pct) {
    this.bossFill.style.width = Math.max(0, Math.min(1, pct)) * 100 + '%';
  }

  showRotateBadge(show) {
    this.rotateBadge.classList.toggle('hidden', !show);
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
    $('rKills').textContent = stats.kills;
    $('rCombo').textContent = stats.combo;
    $('rBoss').textContent = stats.boss;
    $('rLevel').textContent = 'LV.' + stats.level;
    $('rScore').textContent = stats.score.toLocaleString('ko-KR');
    $('rWave').textContent = 'WAVE ' + stats.wave;
    this.resultEl.classList.remove('hidden');
  }

  hideResult() {
    this.resultEl.classList.add('hidden');
  }
}
