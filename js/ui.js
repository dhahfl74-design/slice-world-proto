const $ = (id) => document.getElementById(id);

import { fmt } from './progress.js';
import { RARITY } from './awaken.js';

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
    this.recCpEl = $('recCp');
    this.lvEl = $('lv');
    this.lvNameEl = $('lvName');
    this.xpFill = $('xpFill');
    this.xpPct = $('xpPct');
    this.xpNext = $('xpNext');
    this.hpFill = $('hpFill');
    this.hpGhost = $('hpGhost');
    this.hpNum = $('hpNum');
    this.cpVal = $('cpVal');
    this.goldHud = $('goldHud');
    this.soulHud = $('soulHud');
    this.startEl = $('start');
    this.resultEl = $('result');
    this.forgeEl = $('forge');
    this.crosshair = $('crosshair');
    this.hint = $('hint');
    this.popupsEl = $('popups');
    this.bannerEl = $('banner');
    this.toastEl = $('toast');
    this.bossbar = $('bossbar');
    this.bossName = $('bossName');
    this.bossFill = $('bossFill');
    this.bossHp = $('bossHp');
    this.slashBtn = $('slashBtn');
    this.dodgeBtn = $('dodgeBtn');
    this.chainEl = $('chain');
    this.chainPips = this.chainEl ? [...this.chainEl.querySelectorAll('i')] : [];
    this.feverWrap = $('feverWrap');
    this.feverFill = $('feverFill');
    this.feverReady = $('feverReady');
    this.buildChips = $('buildChips');
    this.cardsEl = $('cards');
    this.cardsRow = $('cardsRow');
    this.cardsFoot = $('cardsFoot');
    this.cardsSub = $('cardsSub');
    this.bossIntroEl = $('bossIntro');
    this.biName = $('biName');
    this.onCardPick = null;
    this.rotateBadge = $('rotateBadge');
    this.skillBtns = { spin: $('spinBtn'), dash: $('dashBtn') };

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
    this.monsterBars = [];
    this._hpGhostT = 0;
    this.charge = { pct: 0, stage: 0 };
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

  /* ---------- 3단 연격 표시 · 각성 게이지 · 빌드 ---------- */
  setChain(step, max = 3) {
    if (!this.chainEl) return;
    this.chainEl.classList.toggle('show', step > 0);
    for (let i = 0; i < this.chainPips.length; i++) {
      const on = i < step;
      this.chainPips[i].classList.toggle('on', on);
      this.chainPips[i].classList.toggle('fin', on && i === max - 1);
    }
  }

  setFever(pct, { active = false, ready = false } = {}) {
    if (!this.feverFill) return;
    const v = Math.max(0, Math.min(100, pct));
    this.feverFill.style.width = v + '%';
    this.feverWrap.classList.toggle('full', ready && !active);
    this.feverWrap.classList.toggle('active', active);
    const label = active ? 'ON' : ready ? 'E' : '';
    if (this.feverReady.textContent !== label) this.feverReady.textContent = label;
  }

  setBuild(list) {
    if (!this.buildChips) return;
    if (!list || !list.length) {
      this.buildChips.innerHTML = '';
      return;
    }
    this.buildChips.innerHTML = list
      .slice(0, 6)
      .map((x) => `<span title="${x.card.name}">${x.card.icon} ${x.card.name}${x.rank > 1 ? ` <b>×${x.rank}</b>` : ''}</span>`)
      .join('');
  }

  setDodgeCooldown(pct, just = false) {
    if (!this.dodgeBtn) return;
    this.dodgeBtn.classList.toggle('cooling', pct > 0.02);
    this.dodgeBtn.classList.toggle('just', !!just);
    this.dodgeBtn.style.setProperty('--cd', (Math.min(1, pct) * 100).toFixed(0) + '%');
  }

  /* ---------- 각성 카드 선택창 ---------- */
  showCards(cards, { sub, foot } = {}) {
    if (!this.cardsEl) return;
    this.cardsRow.innerHTML = '';
    cards.forEach((c, i) => {
      const r = RARITY[c.rarity] || RARITY.common;
      const el = document.createElement('button');
      el.className = 'card';
      el.type = 'button';
      el.dataset.cardId = c.id;
      el.style.setProperty('--rc', r.color);
      el.style.setProperty('--rg', r.glow);
      el.innerHTML = `
        <div class="card-rarity">${r.name}</div>
        <div class="card-icon">${c.icon}</div>
        <div class="card-name">${c.name}</div>
        <div class="card-rank">${c.rankLabel || ''}</div>
        <div class="card-desc">${c.descText || ''}</div>
        <div class="card-key">${i + 1}</div>`;
      el.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.onCardPick?.(c);
      });
      this.cardsRow.appendChild(el);
    });
    if (sub) this.cardsSub.innerHTML = sub;
    if (foot !== undefined) this.cardsFoot.innerHTML = foot || '';
    this.cardsEl.classList.remove('hidden');
  }

  hideCards() {
    this.cardsEl?.classList.add('hidden');
  }

  /* ---------- 보스 등장 시네마틱 ---------- */
  showBossIntro(name) {
    if (!this.bossIntroEl) return;
    this.biName.textContent = name;
    this.bossIntroEl.classList.remove('hidden');
    // 애니메이션 재시작
    for (const el of this.bossIntroEl.querySelectorAll('.bi-name, .bi-tag, .bi-sub, .bi-line, .bi-bar')) {
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    }
  }

  hideBossIntro() {
    this.bossIntroEl?.classList.add('hidden');
  }

  /* ---------- 상자 획득 연출 ---------- */
  loot(gradeName, color, lines) {
    const d = document.createElement('div');
    d.className = 'popup loot';
    d.style.color = color;
    d.innerHTML = `<b>${gradeName}</b><span>${lines.join(' · ')}</span>`;
    d.style.left = '50%';
    d.style.top = '42%';
    this.popupsEl.appendChild(d);
    setTimeout(() => { if (!this.frozen) d.remove(); }, 1700);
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

  setRunTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const v = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    if (this.timerEl.textContent !== v) this.timerEl.textContent = v;
  }

  setWave(n, recCp) {
    this.waveEl.textContent = 'WAVE ' + n;
    if (recCp !== undefined) this.recCpEl.textContent = '권장 투력 ' + fmt(recCp);
  }

  setCp(cp) {
    this.cpVal.textContent = fmt(cp);
  }

  setPurse(gold, souls) {
    this.goldHud.textContent = fmt(gold);
    this.soulHud.textContent = fmt(souls);
  }

  setHp(hp, maxHp) {
    const pct = Math.max(0, Math.min(1, hp / maxHp));
    this.hpFill.style.width = pct * 100 + '%';
    this.hpFill.classList.toggle('low', pct <= 0.28);
    this.hpNum.textContent = `${Math.max(0, Math.ceil(hp))} / ${Math.ceil(maxHp)}`;
    // 잔상(피해량이 잠깐 남는다)
    clearTimeout(this._hpGhostT);
    this._hpGhostT = setTimeout(() => { this.hpGhost.style.width = pct * 100 + '%'; }, 260);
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

  /* ---------- 스킬 버튼 ---------- */
  setSkill(key, { owned, cd = 0, cdMax = 1 }) {
    const el = this.skillBtns[key];
    if (!el) return;
    el.classList.toggle('hidden', !owned);
    if (!owned) return;
    const pct = cdMax > 0 ? Math.max(0, Math.min(1, cd / cdMax)) : 0;
    el.style.setProperty('--cd', (pct * 100).toFixed(0) + '%');
    el.classList.toggle('cooling', pct > 0);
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

  /** 검기 차지 게이지 — 조준선 둘레에 호로 그린다 */
  setCharge(pct = 0, stage = 0) {
    this.charge.pct = Math.max(0, Math.min(1, pct));
    this.charge.stage = stage;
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

    // 몹 HP 바 (강조: 투력이 나보다 높은 몹은 붉게)
    ctx.globalCompositeOperation = 'source-over';
    for (const b of this.monsterBars) {
      if (b.y < 40 || b.y > H - 70) continue;
      const w = Math.max(26, Math.min(120, b.w));
      const x = b.x - w / 2;
      const y = b.y;
      ctx.fillStyle = 'rgba(4, 8, 16, 0.72)';
      ctx.fillRect(x - 1, y - 1, w + 2, 6);
      const pct = Math.max(0, Math.min(1, b.pct));
      const grad = ctx.createLinearGradient(x, 0, x + w, 0);
      if (b.high) {
        grad.addColorStop(0, '#ff6a4a');
        grad.addColorStop(1, '#ffd45e');
      } else {
        grad.addColorStop(0, '#ff9a3c');
        grad.addColorStop(1, '#ffe08a');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w * pct, 4);
      if (b.label) {
        ctx.font = '700 9px "Pretendard", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = b.high ? 'rgba(255,140,110,0.95)' : 'rgba(220,235,255,0.8)';
        ctx.fillText(b.label, b.x, y - 4);
      }
    }

    if (this.joy.active) {
      const { ox, oy, x, y } = this.joy;
      const R = this.joyR;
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

      // 조이스틱이 향하는 방향 표시
      if (Math.hypot(x, y) > 0.08) {
        const ang = Math.atan2(x, -y);
        ctx.beginPath();
        ctx.arc(ox, oy, R * 0.86, ang - Math.PI / 2 - 0.34, ang - Math.PI / 2 + 0.34);
        ctx.strokeStyle = 'rgba(180, 245, 255, 0.55)';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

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

    ctx.globalCompositeOperation = 'source-over';
    if (this.charge.pct > 0.002 || this.charge.stage > 0) {
      const cx = W * 0.5;
      const cy = H * 0.5;
      const R = Math.max(26, Math.min(40, Math.min(W, H) * 0.055));
      const stage = this.charge.stage;
      const p = this.charge.pct;
      const col = stage >= 3 ? '#fff6dc' : stage === 2 ? '#ffd45e' : '#9ff6ff';
      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(6, 12, 22, 0.65)';
      ctx.lineWidth = 6;
      ctx.stroke();

      const a0 = -Math.PI * 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, R, a0, a0 + Math.PI * 2 * p);
      ctx.strokeStyle = col;
      ctx.lineWidth = 5;
      ctx.shadowBlur = 16 + p * 18;
      ctx.shadowColor = col;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // 단계 눈금 3개
      for (let i = 1; i <= 3; i++) {
        const a = a0 + Math.PI * 2 * (i / 3);
        const on = stage >= i;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R, on ? 3.2 : 2, 0, Math.PI * 2);
        ctx.fillStyle = on ? col : 'rgba(150, 180, 215, 0.35)';
        ctx.fill();
      }

      ctx.font = '800 11px "Pretendard", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = col;
      const label = stage >= 3 ? '발도 준비!' : p > 0 ? '검기 ' + Math.round(p * 100) + '%' : '차지…';
      ctx.fillText(label, cx, cy + R + 18);
      ctx.restore();
    }

    ctx.globalCompositeOperation = 'source-over';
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
  setFrozen(v) {
    this.frozen = !!v;
    document.body.classList.toggle('frozen', !!v);
  }

  popupAt(x, y, text, cls = '') {
    const d = document.createElement('div');
    d.className = 'popup ' + cls;
    d.textContent = text;
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    this.popupsEl.appendChild(d);
    setTimeout(() => { if (!this.frozen) d.remove(); }, 1200);
  }

  /** 피해 숫자 — 치명타는 크고 금빛으로 튄다 */
  damageAt(x, y, amount, crit = false) {
    if (this.popupsEl.childElementCount > 46) return;
    const d = document.createElement('div');
    d.className = 'popup dmg' + (crit ? ' crit' : '');
    d.textContent = (crit ? '' : '') + amount;
    if (crit) {
      const t = document.createElement('span');
      t.className = 'crit-tag';
      t.textContent = '!';
      d.appendChild(t);
    }
    d.style.left = x + (Math.random() - 0.5) * 26 + 'px';
    d.style.top = y + (Math.random() - 0.5) * 14 + 'px';
    this.popupsEl.appendChild(d);
    setTimeout(() => { if (!this.frozen) d.remove(); }, crit ? 980 : 760);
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
    this.bossHp.textContent = '';
    this.bossbar.classList.remove('hidden');
  }

  hideBoss() {
    this.bossbar.classList.add('hidden');
  }

  setBossPct(pct, hp, maxHp) {
    this.bossFill.style.width = Math.max(0, Math.min(1, pct)) * 100 + '%';
    if (hp !== undefined) this.bossHp.textContent = `${fmt(Math.max(0, hp))} / ${fmt(maxHp)}`;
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
    $('rWave').textContent = stats.waveLabel || 'WAVE ' + stats.wave;
    $('rGold').textContent = fmt(stats.gold);
    $('rSouls').textContent = fmt(stats.souls);
    $('rCp').textContent = fmt(stats.cp);
    $('rTime').textContent = stats.timeLabel || '00:00';
    const rc = $('rCards');
    if (rc) rc.textContent = stats.cards ?? 0;
    const rh = $('rChests');
    if (rh) rh.textContent = stats.chests ?? 0;
    $('resultTitle').textContent = stats.title || '사냥 종료';
    $('resultSub').textContent = stats.sub || '모은 골드와 영혼석은 그대로 남습니다';
    this.resultEl.classList.remove('hidden');
  }

  hideResult() {
    this.resultEl.classList.add('hidden');
  }

  /* ---------- 타이틀 요약 ---------- */
  setTitleSummary(save, stats) {
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set('tCp', fmt(stats.cp));
    set('tGold', fmt(save.gold));
    set('tSouls', fmt(save.souls));
    set('tLv', 'LV.' + save.level);
    set('tWeapon', '+' + save.weapon);
    set('tBest', 'W' + save.best.wave + ' · 시련 ' + save.best.trial + '층');
  }
}
