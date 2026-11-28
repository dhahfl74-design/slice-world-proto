/* ------------------------------------------------------------------ *
 *  성장 · 투력(CP) · 저장
 *
 *  전투력(CP)은 「마비노기 모바일」식으로 공격력·체력·치명타를 한 숫자로
 *  접은 표시값이자 입장 조건이다. 실제 피해량은 공격력에서 나오고,
 *  몹의 체력은 웨이브마다 올라가므로 CP가 뒤처지면 여러 번 베어야 한다.
 *  (참고: 전투력 = 공격력 + 방어력/2 + 체력/4 + 0.3×부가능력치)
 * ------------------------------------------------------------------ */

export const SAVE_KEY = 'itto-yangdan-save-v1';
export const MAX_WEAPON = 20;
export const MAX_STAT = 20;

/** 무기 강화 단계 → 칼 외형 등급 */
export const WEAPON_TIERS = [
  { min: 0, name: '코다치', tier: 1, glow: 0x9fe8ff, aura: 0x6ff2ff, trail: '#9ff6ff' },
  { min: 5, name: '우치가타나', tier: 2, glow: 0xffd98a, aura: 0xffb648, trail: '#ffd45e' },
  { min: 10, name: '오다치', tier: 3, glow: 0xff9a4a, aura: 0xff7a2b, trail: '#ff8a3c' },
  { min: 15, name: '신검', tier: 4, glow: 0xff5fb0, aura: 0xb46bff, trail: '#ff6fd0' },
];

export function weaponTier(weapon) {
  let out = WEAPON_TIERS[0];
  for (const t of WEAPON_TIERS) if (weapon >= t.min) out = t;
  return out;
}

export const STAT_DEFS = {
  atk: {
    name: '공격력', icon: '刃', color: '#ff9a6a',
    desc: '한 번 베는 피해량이 오른다',
    effect: (n) => `공격력 +${3 * n}`,
    cost: (n) => Math.round((45 * Math.pow(1.38, n)) / 5) * 5,
  },
  hp: {
    name: '최대 체력', icon: '心', color: '#6ff2a0',
    desc: '버틸 수 있는 타격이 늘어난다',
    effect: (n) => `최대 HP +${12 * n}`,
    cost: (n) => Math.round((40 * Math.pow(1.36, n)) / 5) * 5,
  },
  crit: {
    name: '치명타 확률', icon: '✶', color: '#ffd45e',
    desc: '치명타가 터지면 피해 2배',
    effect: (n) => `치명타 +${(1.6 * n).toFixed(1)}% · 현재 ${(5 + 1.6 * n).toFixed(1)}%`,
    cost: (n) => Math.round((70 * Math.pow(1.5, n)) / 5) * 5,
  },
  wave: {
    name: '검기 위력', icon: '氣', color: '#c9a0ff',
    desc: '꾹 눌러 발사하는 차지 검기의 피해와 사거리가 커진다',
    effect: (n) => `검기 위력 +${9 * n}% · 사거리 +${1.2 * n}m`,
    cost: (n) => Math.round((80 * Math.pow(1.45, n)) / 5) * 5,
  },
};

export const SKILL_DEFS = {
  spin: {
    name: '회전 베기', key: '회전', cost: 18, cd: 8,
    desc: '제자리에서 한 바퀴 돌며 7m 안의 모든 몹을 동시에 벤다',
    input: 'F 키 / 화면 버튼',
  },
  dash: {
    name: '전방 일섬', key: '일섬', cost: 40, cd: 12,
    desc: '전방 14m를 꿰뚫고 지나가며 지나친 모든 몹을 가른다',
    input: 'R 키 / 화면 버튼',
  },
  charge: {
    name: '검기 차지 (발도 일섬)', key: '꾹', cost: 24, cd: 0, hold: true, holdTime: 0.35,
    desc: '공격을 0.35초 이상 꾹 누르면 검이 빛나며 차지된다. 손을 떼는 순간 전방으로 관통 검기가 날아간다',
    input: '화면 꾹 · 마우스 좌클릭 꾹 · Space 꾹',
  },
};

/** 감도 설정 — 100%가 2026-11-28 이전 기본값, 기본은 45%(훨씬 부드럽게) */
export const SENS_DEFS = {
  look: {
    name: '시점 드래그 감도', short: '시점', def: 45, min: 10, max: 150, step: 5,
    desc: '화면을 끌어(마우스 우클릭 드래그·오른쪽 스와이프) 시점을 돌리는 속도',
  },
  joy: {
    name: '조이스틱 회전 감도', short: '조이스틱', def: 45, min: 10, max: 150, step: 5,
    desc: '왼쪽 조이스틱을 밀 때 카메라가 그쪽으로 따라 도는 속도',
  },
};

export const SENS_DEFAULT = { look: SENS_DEFS.look.def, joy: SENS_DEFS.joy.def };

function clampSens(v, key) {
  const d = SENS_DEFS[key];
  const n = typeof v === 'number' && Number.isFinite(v) ? v : d.def;
  return cvSens(Math.round(n / d.step) * d.step, d.min, d.max);
}

function cvSens(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/** 보스 도전 — 투력 컷 */
export const BOSS_TIERS = [
  { id: 1, name: '균열의 골렘', cp: 160, wave: 5, souls: 8, gold: 260, map: 'golem', scale: 1.5 },
  { id: 2, name: '심연의 오크 군주', cp: 380, wave: 10, souls: 14, gold: 620, map: 'orc', scale: 1.6 },
  { id: 3, name: '몰락한 데몬', cp: 700, wave: 16, souls: 22, gold: 1400, map: 'demon', scale: 1.0 },
  { id: 4, name: '천살의 데몬', cp: 1100, wave: 24, souls: 34, gold: 3200, map: 'demon', scale: 1.15 },
  { id: 5, name: '일도양단의 시험', cp: 1600, wave: 34, souls: 52, gold: 7000, map: 'demon', scale: 1.32 },
];

export const MODES = {
  hunt: { name: '웨이브 사냥', tag: '무한', desc: '끝없이 몰려오는 웨이브를 베어내며 골드·영혼석을 모은다.' },
  boss: { name: '보스 도전', tag: '투력 컷', desc: '정해진 투력 이상만 입장할 수 있는 거대 보스전.' },
  trial: { name: '무한 시련', tag: '기록', desc: '체력 회복 없이 이어지는 시련. 층이 오를수록 강해지고 보상도 커진다.' },
};

export function defaultSave() {
  return {
    v: 1,
    gold: 0,
    souls: 0,
    weapon: 0,
    stats: { atk: 0, hp: 0, crit: 0, wave: 0 },
    skills: { spin: false, dash: false, charge: false },
    settings: { ...SENS_DEFAULT },
    level: 1,
    xp: 0,
    best: { wave: 0, trial: 0, boss: 0 },
    totals: { kills: 0, runs: 0, gold: 0, souls: 0 },
  };
}

function num(v, fallback = 0) {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function clampInt(v, lo, hi) {
  return Math.max(lo, Math.min(hi, Math.round(num(v, lo))));
}

export function normalizeSave(raw) {
  const d = defaultSave();
  if (!raw || typeof raw !== 'object') return d;
  const out = d;
  out.gold = Math.max(0, Math.floor(num(raw.gold)));
  out.souls = Math.max(0, Math.floor(num(raw.souls)));
  out.weapon = clampInt(raw.weapon, 0, MAX_WEAPON);
  for (const k of Object.keys(d.stats)) out.stats[k] = clampInt(raw.stats?.[k], 0, MAX_STAT);
  out.skills.spin = !!raw.skills?.spin;
  out.skills.dash = !!raw.skills?.dash;
  out.skills.charge = !!raw.skills?.charge;
  // 감도 — 저장값이 없으면 새 기본값(45%)으로 시작한다
  out.settings.look = clampSens(raw.settings?.look, 'look');
  out.settings.joy = clampSens(raw.settings?.joy, 'joy');
  out.level = clampInt(raw.level, 1, 99);
  out.xp = Math.max(0, Math.floor(num(raw.xp)));
  out.best.wave = Math.max(0, Math.floor(num(raw.best?.wave)));
  out.best.trial = Math.max(0, Math.floor(num(raw.best?.trial)));
  out.best.boss = Math.max(0, Math.floor(num(raw.best?.boss)));
  out.totals.kills = Math.max(0, Math.floor(num(raw.totals?.kills)));
  out.totals.runs = Math.max(0, Math.floor(num(raw.totals?.runs)));
  out.totals.gold = Math.max(0, Math.floor(num(raw.totals?.gold)));
  out.totals.souls = Math.max(0, Math.floor(num(raw.totals?.souls)));
  return out;
}

export function loadSave(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  try {
    const raw = storage ? storage.getItem(SAVE_KEY) : null;
    if (!raw) return defaultSave();
    return normalizeSave(JSON.parse(raw));
  } catch (e) {
    return defaultSave();
  }
}

export function writeSave(save, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  try {
    if (storage) storage.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch (e) {
    return false;
  }
}

export function resetSave(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const s = defaultSave();
  writeSave(s, storage);
  return s;
}

/* ---------------- 비용 · 곡선 ---------------- */

/** 다음 레벨까지 필요한 XP (레벨이 오를수록 묵직해진다) */
export function xpNeed(level) {
  return Math.round(70 * Math.pow(Math.max(1, level), 1.62));
}

export function xpProgress(save) {
  const need = xpNeed(save.level);
  return { need, pct: Math.max(0, Math.min(100, (save.xp / need) * 100)) };
}

/** 강화 비용 */
export function weaponCost(weapon) {
  return Math.round((30 * Math.pow(1.36, weapon)) / 5) * 5;
}

export function statCost(key, level) {
  return STAT_DEFS[key].cost(level);
}

/** 레벨업이면 true (여러 번 오를 수 있다) */
export function addXp(save, amount) {
  if (save.level >= 99) {
    save.xp = 0;
    return 0;
  }
  save.xp += Math.max(0, Math.round(amount));
  let ups = 0;
  while (save.level < 99 && save.xp >= xpNeed(save.level)) {
    save.xp -= xpNeed(save.level);
    save.level += 1;
    ups += 1;
  }
  return ups;
}

/* ---------------- 파생 능력치 · 전투력 ---------------- */

export function computeStats(save) {
  const L = save.level;
  const w = save.weapon;
  const st = save.stats;
  const tier = weaponTier(w);

  const atk = Math.round((10 + 1.75 * (L - 1)) * (1 + 0.07 * w) + 3 * st.atk);
  const maxHp = Math.round((130 + 16 * (L - 1)) * (1 + 0.06 * w) + 12 * st.hp);
  const crit = Math.min(75, 5 + 1.6 * st.crit);
  const critMult = 2.0 + 0.02 * w;
  const wavePower = 1 + 0.09 * st.wave + 0.02 * Math.max(0, w - 2);
  const waveRange = 30 + 12 * (tier.tier - 1) + 1.2 * st.wave;

  // 마비노기 모바일식 접기: 공격력 1 · 체력 1/4 · 치명타% 4 · 검기 120
  const skillCp = (save.skills.spin ? 40 : 0) + (save.skills.dash ? 90 : 0) + (save.skills.charge ? 70 : 0);
  const cp = Math.round(
    atk * 2.2 + maxHp * 0.22 + crit * 4 + (wavePower - 1) * 120 + w * 10 + skillCp
  );

  return { atk, maxHp, crit, critMult, wavePower, waveRange, cp, tier };
}

/* ---------------- 몹 · 웨이브 스케일 ---------------- */

export function waveScale(wave) {
  const w = Math.max(1, wave);
  const d = w - 1;
  return {
    hp: 1 + 0.2 * d + 0.006 * d * d,
    power: 1 + 0.16 * d,
    reward: 1 + 0.09 * d,
    atk: 1 + 0.12 * d,
  };
}

export function recommendedCp(wave) {
  return Math.round(70 * Math.pow(1.17, Math.max(0, wave - 1)));
}

export function fmt(n) {
  return Math.round(n).toLocaleString('ko-KR');
}
