import {
  STAT_DEFS, SKILL_DEFS, BOSS_TIERS, MODES, MAX_WEAPON, MAX_STAT, WEAPON_TIERS,
  SENS_DEFS, weaponTier, weaponCost, statCost, computeStats, xpNeed, fmt,
} from './progress.js';

const $ = (id) => document.getElementById(id);

/* ------------------------------------------------------------------ *
 *  대장간 — 무기 강화 · 스탯 · 스킬 · 컨텐츠(모드) 창
 *  모바일 가로(844×390)에서도 스크롤 없이 한 화면에 들어오게 압축했다.
 * ------------------------------------------------------------------ */

export class Forge {
  constructor(opts) {
    this.opts = opts;
    this.el = $('forge');
    this.root = $('forgePanel');
    this.tab = 'weapon';
    this.flash = '';
    this.build();
  }

  build() {
    this.root.innerHTML = [
      '<div class="forge-head">',
      '  <div class="forge-title"><span class="hammer">⚒</span> 대장간 <em>강화하고, 투력을 올리고, 다시 나간다</em></div>',
      '  <div class="forge-purse">',
      '    <span class="res gold">💰 <b id="fGold">0</b></span>',
      '    <span class="res soul">◈ <b id="fSoul">0</b></span>',
      '    <span class="cp-badge">투력 <b id="fCp">0</b></span>',
      '    <button class="x-btn" data-act="close" aria-label="닫기">✕</button>',
      '  </div>',
      '</div>',
      '<div class="forge-lv"><span id="fLv">LV.1</span><div class="forge-xp"><div id="fXp" class="forge-xp-fill"></div></div><span id="fXpText">0 / 70</span></div>',
      '<nav class="forge-tabs">',
      '  <button class="tab on" data-tab="weapon">무기</button>',
      '  <button class="tab" data-tab="stats">스탯</button>',
      '  <button class="tab" data-tab="skills">스킬</button>',
      '  <button class="tab" data-tab="content">컨텐츠</button>',
      '  <button class="tab" data-tab="settings">설정</button>',
      '</nav>',
      '<div class="forge-body">',
      '  <div class="forge-msg" id="fMsg"></div>',
      '  <section class="pane on" data-pane="weapon"></section>',
      '  <section class="pane" data-pane="stats"></section>',
      '  <section class="pane" data-pane="skills"></section>',
      '  <section class="pane" data-pane="content"></section>',
      '  <section class="pane" data-pane="settings"></section>',
      '</div>',
    ].join('');

    this.tabs = [...this.root.querySelectorAll('.tab')];
    this.panes = [...this.root.querySelectorAll('.pane')];
    this.tabs.forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
    this.root.addEventListener('click', (e) => {
      const el = e.target.closest('[data-act]');
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      this.act(el.dataset.act, el.dataset.key, el);
    });
    // 감도 슬라이더 — 끌고 있는 동안에는 패널을 다시 그리지 않고 값만 바꿔 즉시 반영한다
    this.root.addEventListener('input', (e) => {
      const el = e.target.closest('[data-sens]');
      if (!el) return;
      const key = el.dataset.sens;
      const v = this.opts.onSensitivityChange?.(key, Number(el.value));
      if (v != null) {
        const label = this.root.querySelector(`[data-sens-val="${key}"]`);
        if (label) label.textContent = v + '%';
      }
    });
    this.msgEl = $('fMsg');
  }

  setTab(tab) {
    this.tab = tab;
    this.tabs.forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    this.panes.forEach((p) => p.classList.toggle('on', p.dataset.pane === tab));
  }

  open(tab) {
    if (tab) this.setTab(tab);
    this.update();
    this.el.classList.remove('hidden');
  }

  close() {
    this.el.classList.add('hidden');
  }

  get isOpen() {
    return !this.el.classList.contains('hidden');
  }

  say(text, kind = '') {
    this.msgEl.textContent = text;
    this.msgEl.className = 'forge-msg show ' + kind;
    clearTimeout(this._msgT);
    this._msgT = setTimeout(() => { this.msgEl.className = 'forge-msg'; }, 1800);
  }

  act(act, key, el) {
    const o = this.opts;
    let res = null;
    if (act === 'close') { o.onClose?.(); return; }
    if (act === 'up-weapon') res = o.onUpgradeWeapon?.();
    if (act === 'up-weapon-max') res = o.onUpgradeWeaponMax?.();
    if (act === 'up-stat') res = o.onUpgradeStat?.(key);
    if (act === 'skill') res = o.onUnlockSkill?.(key);
    if (act === 'enter') res = o.onEnter?.(key, Number(el.dataset.tier || 0));
    if (act === 'reset') res = o.onReset?.();
    if (act === 'sens-reset') res = o.onSensitivityReset?.();
    if (act === 'retry') res = o.onRetry?.();
    if (res && res.msg) this.say(res.msg, res.ok ? 'ok' : 'bad');
    this.update();
  }

  update() {
    const save = this.opts.getSave();
    if (!save) return;
    const st = computeStats(save);
    $('fGold').textContent = fmt(save.gold);
    $('fSoul').textContent = fmt(save.souls);
    $('fCp').textContent = fmt(st.cp);
    $('fLv').textContent = 'LV.' + save.level;
    $('fXp').style.width = Math.min(100, (save.xp / xpNeed(save.level)) * 100) + '%';
    $('fXpText').textContent = `${fmt(save.xp)} / ${fmt(xpNeed(save.level))}`;
    this.renderWeapon(save, st);
    this.renderStats(save, st);
    this.renderSkills(save, st);
    this.renderContent(save, st);
    this.renderSettings(save, st);
  }

  renderWeapon(save, st) {
    const pane = this.root.querySelector('[data-pane="weapon"]');
    const w = save.weapon;
    const tier = weaponTier(w);
    const maxed = w >= MAX_WEAPON;
    const cost = weaponCost(w);
    const nextTier = weaponTier(w + 1);
    const next = computeStats({ ...save, weapon: Math.min(MAX_WEAPON, w + 1) });
    const afford = save.gold >= cost;
    const pips = [];
    for (let i = 0; i < MAX_WEAPON; i++) pips.push(`<i class="${i < w ? 'on' : ''}"></i>`);

    pane.innerHTML = [
      '<div class="weapon-view">',
      `  <div class="blade" style="--glow:${tier.trail}"><span class="blade-core"></span><span class="blade-hilt"></span></div>`,
      '  <div class="weapon-meta">',
      `    <div class="weapon-tier">${tier.name} <span>${maxed ? '최대 강화' : '+' + w}</span></div>`,
      `    <div class="weapon-sub">공격력 <b>${fmt(st.atk)}</b> · 투력 <b>${fmt(st.cp)}</b></div>`,
      `    <div class="pips">${pips.join('')}</div>`,
      nextTier.tier !== tier.tier
        ? `    <div class="tier-note">다음 강화에서 외형 변화 → <b>${nextTier.name}</b></div>`
        : '    <div class="tier-note">강화할수록 칼날이 길어지고 오라가 짙어진다</div>',
      '  </div>',
      '</div>',
      '<div class="up-list">',
      '  <div class="up-row">',
      '    <div class="up-main"><span class="up-icon">⚔</span>',
      `      <div><div class="up-name">무기 강화 <b>${maxed ? '+20' : '+' + w + ' → +' + (w + 1)}</b></div>`,
      `      <div class="up-desc">공격력 ${fmt(st.atk)} → <b>${fmt(next.atk)}</b> · 투력 ${fmt(st.cp)} → <b>${fmt(next.cp)}</b></div></div>`,
      '    </div>',
      `    <button class="buy ${afford && !maxed ? 'ok' : 'no'}" data-act="up-weapon" ${maxed ? 'disabled' : ''}>`,
      maxed ? '최대' : `💰 ${fmt(cost)}`,
      '    </button>',
      '  </div>',
      '  <div class="up-row quick">',
      '    <div class="up-main"><span class="up-icon">↟</span>',
      '      <div><div class="up-name">가능한 만큼 강화</div>',
      '      <div class="up-desc">가진 골드로 오를 수 있는 단계까지 한 번에</div></div>',
      '    </div>',
      `    <button class="buy ${afford && !maxed ? 'soul' : 'no'}" data-act="up-weapon-max" ${maxed ? 'disabled' : ''}>전체 강화</button>`,
      '  </div>',
      '</div>',
      '<div class="tier-ladder">',
      WEAPON_TIERS.map((t) => `<span class="${t.tier === tier.tier ? 'on' : ''}">${t.name}<i>+${t.min}</i></span>`).join('<em>→</em>'),
      '</div>',
      '<div class="forge-tip">무기 강화는 골드를 씁니다. 사냥할수록 비싸지지만, 투력이 가장 크게 오릅니다. (5·10·15단계에서 외형 변화)</div>',
    ].join('');
  }

  renderStats(save, st) {
    const pane = this.root.querySelector('[data-pane="stats"]');
    const rows = Object.entries(STAT_DEFS).map(([key, def]) => {
      const lv = save.stats[key];
      const maxed = lv >= MAX_STAT;
      const cost = statCost(key, lv);
      const afford = save.gold >= cost;
      return [
        '<div class="up-row">',
        '  <div class="up-main">',
        `    <span class="up-icon" style="color:${def.color}">${def.icon}</span>`,
        `    <div><div class="up-name">${def.name} <b>Lv.${lv}${maxed ? ' · 최대' : ''}</b></div>`,
        `    <div class="up-desc">${def.effect(lv)}</div></div>`,
        '  </div>',
        maxed
          ? '<button class="buy max" disabled>최대</button>'
          : `<button class="buy ${afford ? 'ok' : 'no'}" data-act="up-stat" data-key="${key}">💰 ${fmt(cost)}</button>`,
        '</div>',
      ].join('');
    });
    pane.innerHTML = `<div class="up-list">${rows.join('')}</div>
      <div class="forge-tip">현재 능력치 — 공격력 <b>${fmt(st.atk)}</b> · 최대 HP <b>${fmt(st.maxHp)}</b> · 치명타 <b>${st.crit.toFixed(1)}%</b> · 검기 위력 <b>${Math.round(st.wavePower * 100)}%</b></div>`;
  }

  renderSkills(save, st) {
    const pane = this.root.querySelector('[data-pane="skills"]');
    const cards = Object.entries(SKILL_DEFS).map(([key, def]) => {
      const owned = save.skills[key];
      const afford = save.souls >= def.cost;
      const cd = def.cd > 0 ? `<span class="skill-cd">쿨 ${def.cd}초</span>` : '<span class="skill-cd">쿨 없음</span>';
      return [
        `<div class="skill-card ${owned ? 'owned' : ''}">`,
        `  <div class="skill-head"><b>${def.name}</b>${cd}</div>`,
        `  <div class="skill-desc">${def.desc}</div>`,
        owned
          ? `<div class="skill-state">사용 가능 · <b>${def.input || def.key}</b></div>`
          : `<button class="buy ${afford ? 'soul' : 'no'}" data-act="skill" data-key="${key}">◈ ${def.cost} 영혼석</button>`,
        '</div>',
      ].join('');
    });
    const chargeOwned = save.skills.charge;
    pane.innerHTML = `<div class="skill-grid">${cards.join('')}</div>
      <div class="up-row locked">
        <div class="up-main"><span class="up-icon">氣</span>
          <div><div class="up-name">검기(剣氣) ${chargeOwned ? '<b class="on">해금</b>' : '<b class="off">잠김</b>'}</div>
          <div class="up-desc">${chargeOwned
            ? `공격을 0.35초 이상 꾹 누르면 검기가 차오르고, 떼면 전방으로 관통 검기가 날아간다 · 사거리 ${Math.round(st.waveRange)}m`
            : '무기 강화로 자동 발동하지 않는다. 위 스킬로 배우면 꾹 눌러 차지 발사할 수 있다'}</div></div>
        </div>
      </div>
      <div class="forge-tip">영혼석은 보스·대형 몹에게서 나온다. 스킬은 판이 바뀌어도 계속 남는다. <b>짧은 스와이프·탭은 그대로 일반 베기</b>다.</div>`;
  }

  renderSettings(save) {
    const pane = this.root.querySelector('[data-pane="settings"]');
    const rows = Object.entries(SENS_DEFS).map(([key, d]) => {
      const v = save.settings?.[key] ?? d.def;
      return [
        `<div class="sens-row" data-sens-row="${key}">`,
        `  <div class="sens-head"><span class="sens-name">${d.name}</span><b class="sens-val" data-sens-val="${key}">${v}%</b></div>`,
        `  <div class="sens-desc">${d.desc}</div>`,
        `  <input class="sens-slider" type="range" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}" data-sens="${key}" aria-label="${d.name}" />`,
        `  <div class="sens-scale"><span>${d.min}% 가장 부드럽게</span><span>100% 이전 기본</span></div>`,
        '</div>',
      ].join('');
    });
    pane.innerHTML = `<div class="sens-list">${rows.join('')}</div>
      <div class="sens-actions">
        <button class="buy max" data-act="sens-reset">기본값(45%)으로</button>
        <span class="sens-live">슬라이더를 움직이면 바로 적용되고 자동 저장된다</span>
      </div>
      <div class="forge-tip">기본값은 이전보다 훨씬 부드러운 <b>45%</b>. 화면이 어지럽거나 손목이 따라가지 못하면 더 낮추고, 답답하면 올린다. 판 도중 <b>⚙ 설정</b> 버튼으로 언제든 바꿀 수 있다.</div>`;
  }

  renderContent(save, st) {
    const pane = this.root.querySelector('[data-pane="content"]');
    const bosses = BOSS_TIERS.map((b) => {
      const ok = st.cp >= b.cp;
      const cleared = save.best.boss >= b.id;
      return [
        `<div class="boss-row ${ok ? '' : 'short'}">`,
        `  <div class="boss-info"><div class="boss-t">${b.name} ${cleared ? '<span class="clear">✓ 격파</span>' : ''}</div>`,
        `  <div class="boss-s">권장 투력 <b>${fmt(b.cp)}</b> · 보상 💰${fmt(b.gold)} ◈${b.souls}</div></div>`,
        ok
          ? `<button class="buy ok" data-act="enter" data-key="boss" data-tier="${b.id}">도전</button>`
          : `<button class="buy no" data-act="enter" data-key="boss" data-tier="${b.id}" disabled>투력 ${fmt(b.cp - st.cp)} 부족</button>`,
        '</div>',
      ].join('');
    });

    pane.innerHTML = [
      '<div class="mode-cards">',
      '  <div class="mode-card">',
      `    <div class="mode-t">${MODES.hunt.name} <span class="tag">${MODES.hunt.tag}</span></div>`,
      `    <div class="mode-d">${MODES.hunt.desc}</div>`,
      `    <div class="mode-r">최고 웨이브 <b>${save.best.wave}</b></div>`,
      '    <button class="buy ok" data-act="enter" data-key="hunt">입장</button>',
      '  </div>',
      '  <div class="mode-card">',
      `    <div class="mode-t">${MODES.trial.name} <span class="tag">${MODES.trial.tag}</span></div>`,
      `    <div class="mode-d">${MODES.trial.desc}</div>`,
      `    <div class="mode-r">최고 층 <b>${save.best.trial}</b></div>`,
      '    <button class="buy ok" data-act="enter" data-key="trial">입장</button>',
      '  </div>',
      '</div>',
      '<div class="boss-list">',
      '  <div class="boss-list-head">보스 도전 <span>투력 컷을 넘어야 입장할 수 있다</span></div>',
      bosses.join(''),
      '</div>',
      '<div class="forge-tip">사냥에서 모은 골드·영혼석은 자동 저장된다. 새로고침해도 성장은 그대로다.</div>',
    ].join('');
  }
}
