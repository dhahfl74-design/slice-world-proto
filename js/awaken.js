/* ------------------------------------------------------------------ *
 *  각성(로그라이트) 카드 · 피버(궁극기) · 보물상자 등급
 *
 *  한 판 안에서만 유지되는 빌드업. 웨이브를 깨거나 킬 게이지가 차면
 *  세 장의 카드 중 하나를 골라 그 판이 점점 미쳐 돌아가게 만든다.
 *  (Hades의 '3택 축복', 뱀파이어 서바이벌의 레벨업 3택을 참고)
 * ------------------------------------------------------------------ */

export const RARITY = {
  common: { name: '일반', color: '#b9c9e2', glow: 'rgba(185,201,226,0.45)', weight: 55, pips: 1 },
  uncommon: { name: '고급', color: '#6ff2a0', glow: 'rgba(111,242,160,0.45)', weight: 30, pips: 2 },
  rare: { name: '희귀', color: '#6fb6ff', glow: 'rgba(111,182,255,0.5)', weight: 12, pips: 3 },
  epic: { name: '영웅', color: '#c99bff', glow: 'rgba(201,155,255,0.55)', weight: 7, pips: 4 },
  legendary: { name: '전설', color: '#ffbe4a', glow: 'rgba(255,190,74,0.6)', weight: 3, pips: 5 },
};

/** 카드 효과는 모두 run.mods 를 통해 전투 계산에 반영된다 */
export const CARDS = [
  {
    id: 'lightning', icon: '⚡', name: '연쇄 번개', rarity: 'rare', max: 3, tags: ['chain'],
    desc: (r) => `베면 가까운 적 ${1 + r}마리에게 번개가 튄다 (피해 ${35 + r * 15}%씩)`,
    apply: (mods) => { mods.chain += 1; },
  },
  {
    id: 'twin', icon: '🌪️', name: '검기 2갈래', rarity: 'rare', max: 3, tags: ['wave'],
    desc: (r) => `차지 검기가 ${1 + r}갈래 더 갈라져 날아간다`,
    apply: (mods) => { mods.twin += 1; },
  },
  {
    id: 'lifesteal', icon: '🩸', name: '치명타 흡혈', rarity: 'rare', max: 4, tags: ['crit', 'heal'],
    desc: (r) => `치명타가 터질 때마다 최대 HP의 ${(1.6 * r).toFixed(1)}%를 회복한다`,
    apply: (mods) => { mods.lifesteal += 1; },
  },
  {
    id: 'flame', icon: '🔥', name: '화염 궤적', rarity: 'epic', max: 3, tags: ['fire'],
    desc: (r) => `벤 자리에 불길이 남아 3초간 초당 공격력 ${18 + r * 12}% 피해를 준다`,
    apply: (mods) => { mods.flame += 1; },
  },
  {
    id: 'rage', icon: '⚔️', name: '연격 가속', rarity: 'common', max: 4, tags: ['speed'],
    desc: (r) => `연격 유지 시간 +${40 * r}% · 3연격 마무리 피해 +${15 * r}%`,
    apply: (mods) => { mods.aspd += 1; },
  },
  {
    id: 'phantom', icon: '👻', name: '환영 분신 참격', rarity: 'legendary', max: 2, tags: ['phantom'],
    desc: (r) => `세 번째 베기마다 분신이 전방을 함께 갈라 공격력 ${110 * r}% 피해`,
    apply: (mods) => { mods.phantom += 1; },
  },
  {
    id: 'power', icon: '刃', name: '공격력 강화', rarity: 'common', max: 5, tags: ['atk'],
    desc: (r) => `모든 피해 +${25 * r}%`,
    apply: (mods) => { mods.atkMul += 0.25; },
  },
  {
    id: 'crit', icon: '✶', name: '치명타 확률', rarity: 'common', max: 5, tags: ['crit'],
    desc: (r) => `치명타 확률 +${12 * r}%`,
    apply: (mods) => { mods.critAdd += 12; },
  },
  {
    id: 'critdmg', icon: '💥', name: '치명타 피해', rarity: 'uncommon', max: 4, tags: ['crit'],
    desc: (r) => `치명타 피해 +${45 * r}%`,
    apply: (mods) => { mods.critDmg += 0.45; },
  },
  {
    id: 'giant', icon: '氣', name: '거대 검기', rarity: 'uncommon', max: 3, tags: ['wave'],
    desc: (r) => `검기 위력 +${45 * r}% · 사거리 +${3 * r}m · 크기 증가`,
    apply: (mods) => { mods.waveMul += 0.45; mods.waveRange += 3; },
  },
  {
    id: 'explode', icon: '☄️', name: '처치 폭발', rarity: 'uncommon', max: 3, tags: ['fire'],
    desc: (r) => `몹을 베어 넘기면 폭발해 주변에 공격력 ${45 + r * 20}% 피해`,
    apply: (mods) => { mods.explode += 1; },
  },
  {
    id: 'fever', icon: '🔆', name: '각성 촉진', rarity: 'uncommon', max: 3, tags: ['fever'],
    desc: (r) => `각성 게이지 충전 +${35 * r}% · 각성 지속 +${r}초`,
    apply: (mods) => { mods.feverRate += 0.35; mods.feverDur += 1; },
  },
  {
    id: 'vitality', icon: '心', name: '생명력', rarity: 'common', max: 4, tags: ['heal'],
    desc: (r) => `최대 HP +${18 * r}% · 지금 즉시 ${18 * r}% 회복`,
    apply: (mods) => { mods.maxHpMul += 0.18; mods.healNow += 0.18; },
  },
  {
    id: 'magnet', icon: '🧲', name: '영혼 자석', rarity: 'common', max: 3, tags: ['gold'],
    desc: (r) => `골드·영혼석이 ${60 * r}% 더 멀리서 빨려온다`,
    apply: (mods) => { mods.magnet += 0.6; },
  },
  {
    id: 'guard', icon: '🛡️', name: '극한의 감각', rarity: 'rare', max: 2, tags: ['dodge'],
    desc: (r) => `저스트 회피 판정 +${40 * r}% · 회피 쿨다운 −${10 * r}%`,
    apply: (mods) => { mods.justWindow += 0.4; mods.dodgeCd -= 0.1; },
  },
];

const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));

export function newMods() {
  return {
    atkMul: 1, critAdd: 0, critDmg: 0, waveMul: 1, waveRange: 0,
    aspd: 0, chain: 0, twin: 0, lifesteal: 0, flame: 0, phantom: 0,
    explode: 0, feverRate: 1, feverDur: 0, maxHpMul: 1, healNow: 0,
    magnet: 0, justWindow: 1, dodgeCd: 1,
  };
}

export function newRun() {
  return {
    cards: {},          // id -> rank
    order: [],          // 뽑은 순서
    mods: newMods(),
    fever: 0,           // 0..100
    feverT: 0,          // 남은 각성 시간
    feverActive: false,
    pity: 0,
    offers: 0,
    picks: 0,
  };
}

export function rankOf(run, id) {
  return (run && run.cards[id]) || 0;
}

function weight(c, run) {
  const r = RARITY[c.rarity];
  let w = r.weight;
  const owned = rankOf(run, c.id);
  if (owned >= c.max) return 0;
  if (owned > 0) w *= 0.55; // 이미 가진 카드는 조금 덜 나온다
  if (c.rarity === 'legendary' && owned === 0) w *= 0.7;
  return w;
}

/** 3택 카드 뽑기 — 가득 찬 카드는 빼고, 희귀 보정(pity) 포함 */
export function rollCards(run, n = 3) {
  const pool = CARDS.map((c) => ({ c, w: weight(c, run) })).filter((x) => x.w > 0);
  const out = [];
  const pityForced = run.pity >= 3;
  let forced = null;
  if (pityForced) {
    const cands = pool.filter((x) => x.c.rarity !== 'common');
    if (cands.length) forced = cands[Math.floor(Math.random() * cands.length)].c;
  }
  if (forced) out.push(forced.id);
  let guard = 0;
  while (out.length < n && pool.length && guard++ < 200) {
    let total = 0;
    for (const x of pool) total += x.w;
    let roll = Math.random() * total;
    let pick = pool[pool.length - 1];
    for (const x of pool) {
      roll -= x.w;
      if (roll <= 0) { pick = x; break; }
    }
    if (!out.includes(pick.c.id)) out.push(pick.c.id);
    pick.w = 0; // 중복 방지
  }
  // 카드가 모자라면(모두 최대) 빈 자리는 골드 카드로 채운다
  while (out.length < n) out.push('__gold');
  return out.map((id) => (id === '__gold'
    ? {
      id: '__gold', icon: '💰', name: '골드 보따리', rarity: 'common', max: 99,
      desc: () => '즉시 골드 250을 받는다 (모든 카드가 최대치)',
    }
    : CARD_BY_ID[id]));
}

/** 카드 선택 적용 */
export function takeCard(run, card) {
  if (!card) return null;
  if (card.id === '__gold') return { gold: 250, rank: 0, card };
  const rank = (run.cards[card.id] || 0) + 1;
  run.cards[card.id] = rank;
  if (!run.order.includes(card.id)) run.order.push(card.id);
  run.picks += 1;
  run.pity = 0;
  const c = CARD_BY_ID[card.id] || card;
  if (c.apply) c.apply(run.mods);
  return { rank, card: c };
}

export function buildList(run) {
  return run.order.map((id) => ({ card: CARD_BY_ID[id], rank: run.cards[id] })).filter((x) => x.card);
}

export const FEVER = {
  max: 100,
  dur: 8,
  atkMul: 1.4,
  cdMul: 0.45,
  speedMul: 1.16,
  waveInterval: 0.42,
  comboGain: [15, 30, 50, 80],
  killGain: 1.15,
  hitGain: 0.16,
};

export const CHESTS = {
  normal: { name: '낡은 상자', color: 0x9fb2cc, glow: '#9fb2cc', gold: [40, 90], souls: [0, 1], cards: 0, heal: 0 },
  rare: { name: '희귀 상자', color: 0x5fa8ff, glow: '#6fb6ff', gold: [90, 180], souls: [1, 3], cards: 1, heal: 0 },
  epic: { name: '영웅 상자', color: 0xb46bff, glow: '#c99bff', gold: [180, 340], souls: [3, 6], cards: 1, heal: 0.3 },
  legendary: { name: '전설 상자', color: 0xffb638, glow: '#ffd45e', gold: [360, 700], souls: [8, 15], cards: 2, heal: 1 },
};

export const CHEST_ORDER = ['normal', 'rare', 'epic', 'legendary'];

/** 처치 시 상자 등급 추첨 — 콤보가 높을수록 좋은 상자가 나온다 */
export function rollChest(combo = 0, boss = false) {
  if (boss) return 'legendary';
  const boost = 1 + Math.min(1.4, combo * 0.02);
  const r = Math.random();
  if (r < 0.0016 * boost) return 'legendary';
  if (r < 0.0075 * boost) return 'epic';
  if (r < 0.026 * boost) return 'rare';
  if (r < 0.1 * boost) return 'normal';
  return null;
}
