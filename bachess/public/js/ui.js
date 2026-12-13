// DOM UI: 상점, 벤치, 시너지, 툴팁, 모달, 드래그 앤 드롭
import {
  EQUIPMENT_SLOTS, UNITS, UNIT_BY_KEY, SCHOOLS, ROLES, WEAPONS, ITEMS, COMP_KEYS, COMPONENTS, combine, COST_COLORS, SYNERGIES, SYNERGY_ORDER, synergyMatches,
  skillDesc, MAX_ROUND, describeWave, ENEMY_TYPES, BENCH_SIZE, COLS, ROWS, SIDE_ROWS, CW, CH, BOARD_W, BOARD_H, XP_NEED, MAX_LEVEL, PC_MODE, SHOP_ODDS,
} from './data.js';
import { computeUnitStats, buildTeamBattlers, FEVER_AT } from './sim.js';
import * as S from './state.js';
import { portraitURL, itemURL, getEnemySprite, roleIconSVG, preloadExpansionSprite } from './sprites.js';
import { unproject } from './battlefield-view.js';
import { sfx, setMuted, isMuted, setVolumes } from './audio.js';
import { MATCH_TIME } from './bots.js';

const $ = (s) => document.querySelector(s);
const G = S.G;
export const UI = {
  renderer: null, sel: null, scoutId: null, speed: 1, paused: false, quality: 'high',
  volS: 0.8, volM: 0.5, scale: 1, synCollapsed: false, leftTab: 'syn',
  shake: true, tipDelay: 0, reducedMotion: false, colorblind: false, hooks: {},
};

const STAGE_W = 1280, STAGE_H = 720, TIP_MARGIN = 6;
let stage, tip, drag = null, hoverTipKey = null, tipTimer = null;
let synergyPage = 0;
const prevLbState = new Map();
const lbFloats = new Map();
let lastLbHtml = '';
const SYNERGIES_PER_PAGE = 5;
const stars = (n) => '★'.repeat(n);
const pct = (v) => Math.round(v * 100) + '%';

// ---------- 좌표 ----------
function stagePt(e) {
  const r = stage.getBoundingClientRect();
  return { x: (e.clientX - r.left) / UI.scale, y: (e.clientY - r.top) / UI.scale };
}
function boardPt(e) {
  const r = $('#board').getBoundingClientRect();
  const screenX = ((e.clientX - r.left) / r.width) * BOARD_W;
  const screenY = ((e.clientY - r.top) / r.height) * BOARD_H;
  const point = unproject(screenX, screenY);
  return { ...point, screenX, screenY, inside: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom };
}
function boardCell(point) {
  const col = Math.floor(point.x / CW), row = Math.floor(point.y / CH);
  const onFloor = row >= 0 && row < ROWS && col >= 0 && col < COLS;
  return { col, row, onFloor, own: onFloor && row >= SIDE_ROWS };
}

// ---------- 헬퍼 ----------
const enemyIconCache = new Map();
function enemyURL(type) {
  if (enemyIconCache.has(type)) return enemyIconCache.get(type);
  const t = ENEMY_TYPES[type];
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  c.getContext('2d').drawImage(getEnemySprite({ key: 'e_' + type, isEnemy: true }, t.color), 8, 0, 80, 80, 0, 0, 64, 64);
  const u = c.toDataURL(); enemyIconCache.set(type, u); return u;
}
const escapeHTML = (text) => text.replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const schoolChip = (k) => `<span class="chip school" style="--c:${SCHOOLS[k].color}"><i>${SCHOOLS[k].name}</i></span>`;
const roleChip = (k) => PC_MODE
  ? `<span class="chip role" style="--c:${ROLES[k].color}"><i class="rico" aria-hidden="true">${roleIconSVG(k)}</i>${ROLES[k].name}</span>`
  : `<span class="chip" style="--c:${ROLES[k].color}">${ROLES[k].name}</span>`;
const extraSynergyChip = (k) => {
  const sy = SYNERGIES[k];
  return sy ? `<span class="chip extra" style="--c:${sy.color}">${escapeHTML(sy.name)}</span>` : '';
};
function unitSynergyChips(def, limit = 3) {
  const chips = [];
  if (def.school) chips.push(schoolChip(def.school));
  if (def.role) chips.push(roleChip(def.role));
  for (const key of SYNERGY_ORDER) {
    if (chips.length >= limit) break;
    const sy = SYNERGIES[key];
    if (!sy || sy.kind === 'school' || sy.kind === 'role') continue;
    if (synergyMatches(sy, def)) chips.push(extraSynergyChip(key));
  }
  return chips.join('');
}
function ownedCount(key, star = 1) { return S.allUnits().filter((u) => u.key === key && u.star === star).length; }

// ---------- 툴팁 ----------
function statsFor(def, star, items, battler) {
  if (battler) {
    return { maxHp: battler.maxHp, atk: battler.atk, as: battler.as, def: battler.defense, range: battler.range, manaMax: battler.manaMax, mana0: Math.round(battler.mana), crit: battler.crit, critDmg: battler.critDmg };
  }
  const s = computeUnitStats(def, star, items || [], null);
  return { maxHp: s.maxHp, atk: s.atk, as: s.as, def: s.def, range: s.range, manaMax: s.manaMax, mana0: s.mana0, crit: s.crit, critDmg: s.critDmg };
}
function unitTipHTML(def, star, items, battler) {
  const st = statsFor(def, star, items, battler);
  const w = WEAPONS[def.weapon];
  const isE = def.isEnemy;
  const skill = def.skill;
  const english = PC_MODE && def.nameEn ? ` <small>${escapeHTML(def.nameEn)}</small>` : '';
  let h = `<h4>${escapeHTML(def.name)}${english} <span class="stars">${isE ? '' : stars(star)}</span></h4><div class="chips">`;
  h += unitSynergyChips(def, 3) + `<span class="chip" style="--c:#6a7a96">${w.name} · ${st.range}칸</span></div>`;
  h += `<div class="hint" style="margin-top:3px">${ROLES[def.role].desc}</div>`;
  h += `<h5>능력치</h5><div class="grid"><span>체력 <b>${Math.round(st.maxHp)}</b></span><span>공격력 <b>${Math.round(st.atk)}</b></span><span>공격 속도 <b>${st.as.toFixed(2)}</b></span><span>방어력 <b>${pct(st.def)}</b></span><span>치명타 <b>${pct(st.crit)}</b></span><span>시작 마나 <b>${st.mana0}/${st.manaMax}</b></span></div>`;
  if (skill && skill.type !== 'none') {
    const desc = isE ? '' : skillDesc(def, star);
    h += `<h5>스킬</h5><div class="sk"><span class="t">${escapeHTML(skill.name)}</span>${desc ? '<br>' + desc : ''}</div>`;
  }
  if (items && items.length) {
    h += `<h5>장비</h5>` + items.map((k) => `<div>· <b>${escapeHTML(ITEMS[k].name)}</b> — ${escapeHTML(ITEMS[k].desc)}</div>`).join('');
  }
  return h;
}
function synergyMembers(key) {
  return UNITS.filter((unit) => synergyMatches(SYNERGIES[key], unit));
}

function synergyIcon(synergy) {
  if (synergy.kind === 'school') return SCHOOLS[synergy.group].letter;
  if (synergy.kind === 'role') return roleIconSVG(synergy.group);
  return escapeHTML(Array.from(synergy.name)[0]);
}

function synTipHTML(key) {
  const sy = SYNERGIES[key];
  const { counts, active } = S.synergyNow();
  const status = PC_MODE && active[key] < 0 ? '배치 · 미발동' : '활성';
  let h = `<h4>${escapeHTML(sy.name)}  <span style="font-size:13px;color:#fff">${counts[key]}명 ${status}</span></h4>`;
  sy.tiers.forEach((t, i) => {
    h += `<div class="tier ${active[key] >= i ? 'on' : ''}"><b>${t}명</b> — ${escapeHTML(sy.effects[i].text)}</div>`;
  });
  const members = synergyMembers(key);
  const own = new Set(S.placedUnits().map((p) => p.def.key));
  const shown = PC_MODE ? members.sort((a, b) => Number(own.has(b.key)) - Number(own.has(a.key))).slice(0, 12) : members;
  h += `<h5>소속 학생${PC_MODE ? ` ${members.length}명` : ''}</h5><div class="mini">` + shown.map((u) => `<img class="${own.has(u.key) ? 'own' : ''}" src="${portraitURL(u, 56)}" alt="${escapeHTML(u.name)}">`).join('') + `</div>`;
  if (shown.length < members.length) h += `<div class="hint">외 ${members.length - shown.length}명</div>`;
  h += `<div class="hint">보드에 배치한 서로 다른 학생 수로 계산됩니다.</div>`;
  return h;
}
function equipmentImage(key, size = 40) {
  return `<img src="${itemURL(key, size)}" alt="${escapeHTML(ITEMS[key].name)}" width="${size}" height="${size}">`;
}
function itemTipHTML(key) {
  const it = ITEMS[key];
  let h = `<h4>${escapeHTML(it.name)}</h4><div>${escapeHTML(it.desc)}</div>`;
  if (it.parts) {
    h += `<h5>조합법</h5><div class="equipment-recipe">${equipmentImage(it.parts[0])}<span>+</span>${equipmentImage(it.parts[1])}<span>→</span>${equipmentImage(key)}</div>`;
  } else if (it.tier === 1) {
    const recipes = COMP_KEYS.flatMap((k) => {
      const result = combine(key, k);
      return result ? [`<button type="button" class="equipment-recipe" data-tip="item|${result.key}" aria-label="${escapeHTML(it.name + ' + ' + COMPONENTS[k].name + ' → ' + result.name)}">${equipmentImage(key)}<span>+</span>${equipmentImage(k)}<span>→</span>${equipmentImage(result.key)}</button>`] : [];
    });
    h += recipes.length
      ? `<h5>조합 가능한 장비</h5><div class="equipment-recipes">${recipes.join('')}</div>`
      : '<div class="hint">등록된 조합이 없습니다.</div>';
  } else {
    h += '<div class="hint">라운드 보상으로 획득합니다.</div>';
  }
  return h;
}
const FIXED_TIPS = {
  level: `<h4>플레이어 레벨</h4>레벨만큼 보드에 학생을 출전시킬 수 있습니다. 경험치는 라운드마다 +2, 구매로 +4 얻습니다.`,
  round: `<h4>라운드</h4>총 ${MAX_ROUND}라운드. 5, 10, 15라운드에는 <b>보스</b>가 등장합니다. 패배하면 남은 적 수만큼 체력이 감소합니다.`,
  hp: `<h4>체력</h4>0이 되면 게임 오버입니다. 전투에서 패배하면 <b>2 + 생존한 적 수</b> 이상의 피해를 받습니다.`,
  gold: `<h4>크레딧</h4>보유 크레딧 10당 이자 +1 (최대 +5). 연승/연패 보너스와 승리 보너스가 추가로 지급됩니다.`,
  'btn-syn': PC_MODE ? `<h4>좌측 패널 접기/펼치기</h4>시너지·장비 보관함 창을 접거나 펼칩니다. 단축키 <b>S</b>` : `<h4>시너지 패널 접기/펼치기</h4>단축키 <b>S</b>`,
  'tab-syn': `<h4>시너지 화면</h4>출전 중인 학원·역할 시너지를 확인합니다. 단축키 <b>I</b>로 전환`,
  'tab-inv': `<h4>장비 보관함 화면</h4>보유 중인 장비를 확인하고 학생에게 드래그해 장착합니다. 단축키 <b>I</b>로 전환`,
  'btn-history': `<h4>전투 기록</h4>지난 라운드별 승패·시너지·유닛 기여도를 확인합니다. 단축키 <b>B</b>`,
  'btn-recipe': `<h4>장비 조합표</h4>모든 장비 조합을 한눈에 봅니다. 단축키 <b>R</b>`,
  'btn-help': `<h4>도움말</h4>게임 방법과 단축키. 단축키 <b>H</b>`,
  'btn-mute': `<h4>소리 켜기/끄기</h4>단축키 <b>M</b>`,
  'btn-opt': `<h4>설정</h4>${PC_MODE ? '이펙트 품질, 화면 흔들림, 모션 축소, 툴팁 지연, 색약 보조, 볼륨' : '이펙트 품질(저사양 모드), 볼륨'}`,
  'btn-sell': `<h4>판매</h4>선택한 학생을 판매합니다. 단축키 <b>E</b>, 또는 ${PC_MODE ? '하단 상점 영역으로 드래그하세요.' : '상점 영역으로 드래그'}`,
  'btn-reroll': `<h4>리롤</h4>2 크레딧으로 상점을 새로 고칩니다. 단축키 <b>D</b>`,
  'btn-xp': `<h4>경험치 구매</h4>4 크레딧으로 경험치 +4. 레벨이 오르면 출전 인원이 늘어납니다. 단축키 <b>F</b>`,
  'btn-lock': `<h4>상점 잠금</h4>다음 라운드에도 현재 상점을 유지합니다.${PC_MODE ? ' 다음 라운드가 시작되면 잠금이 풀립니다.' : ''} 단축키 <b>L</b>`,
  'shop-odds': `<h4>상점 확률</h4>현재 레벨로 상점을 새로 열 때 한 칸에 각 코스트가 나올 기본 확률입니다. 재고가 없는 코스트는 제외됩니다.`,
  'btn-start': `<h4>준비 완료</h4>${PC_MODE ? '봇은 이미 준비 완료입니다. 준비 완료를 누르거나' : '모든 플레이어가 준비를 마치거나'} 시간이 끝나면 5초간 상대를 매칭한 뒤 1:1 전투가 시작됩니다. 단축키 <b>Space</b>`,
  'btn-auto': `<h4>자동 배치</h4>탱커는 앞줄, 딜러·서포터는 뒷줄에 최적 배치합니다. 단축키 <b>A</b>`,
  ...(PC_MODE ? {} : { 'btn-speed': `<h4>전투 배속</h4>x1 → x2 → x3. 단축키 <b>Q</b>` }),
  'btn-pause': `<h4>일시정지</h4>전투 중 정지/재개. 단축키 <b>P</b>`,
  'btn-lb': `<h4>순위표</h4>남은 체력 기준 실시간 순위입니다. 이름에 마우스를 올리면 편성을 볼 수 있어요.`,
};
function pcRoundTipHTML() {
  return `<h4>라운드</h4>8인 PVP 대전입니다. 매 라운드 준비 후 5초 매칭을 거쳐 1:1 자동 전투를 진행합니다. 마지막 1명이 남으면 승리합니다.`;
}
function pcHpTipHTML() {
  return `<h4>체력</h4>0이 되면 탈락합니다. 전투 패배 시 <b>3 + 생존한 적 수 + ⌊라운드/2⌋</b> 피해를 받습니다.`;
}
function pcGoldTipHTML() {
  const it = S.interest();
  const nextLine = it < 5
    ? `<div class="hint">다음 이자(<b>+${it + 1}</b>)까지 <b>${(it + 1) * 10 - G.gold}</b> 크레딧 남았습니다.</div>`
    : `<div class="hint">최대 이자(<b>+5</b>)가 적용 중입니다.</div>`;
  return `<h4>크레딧</h4>보유 크레딧 10당 이자 +1 (최대 +5). 연승/연패 보너스와 승리 보너스가 추가로 지급됩니다.${nextLine}`;
}
function pcStreakTipHTML() {
  const sk = G.streak;
  const bonus = S.streakBonusFor(sk);
  const cur = sk > 0 ? `현재 <b>${sk}연승</b>` : sk < 0 ? `현재 <b>${-sk}연패</b>` : '현재 연속 기록 없음';
  const bonusTxt = bonus > 0 ? ` (보너스 <b>+${bonus}</b>)` : '';
  return `<h4>연승 / 연패</h4>${cur}${bonusTxt}<div class="hint">2~3연속 +1 · 4~5연속 +2 · 6연속 이상 +3 크레딧</div>`;
}
function pcXpTipHTML() {
  const need = S.xpNeed();
  if (need === Infinity) return `<h4>경험치 구매</h4>이미 최대 레벨(Lv.${MAX_LEVEL})입니다.`;
  const rem = Math.max(0, need - G.xp);
  const buys = Math.ceil(rem / 4);
  return `<h4>경험치 구매</h4>4 크레딧으로 경험치 +4. 레벨이 오르면 출전 인원이 늘어납니다. 단축키 <b>F</b><div class="hint">Lv.${G.level + 1}까지 경험치 <b>${rem}</b> 남음 (구매 <b>${buys}회</b> · ${buys * 4} 크레딧)</div>`;
}
function tipHTMLFor(spec) {
  const [kind, arg] = spec.split('|');
  if (PC_MODE) {
    if (kind === 'round' && G.mode === 'pvp') return pcRoundTipHTML();
    if (kind === 'hp' && G.mode === 'pvp') return pcHpTipHTML();
    if (kind === 'gold') return pcGoldTipHTML();
    if (kind === 'streak') return pcStreakTipHTML();
    if (kind === 'btn-xp') return pcXpTipHTML();
  }
  switch (kind) {
    case 'unit-shop': { const k = G.shop[+arg]; if (!k) return null; const d = UNIT_BY_KEY[k]; return unitTipHTML(d, 1, [], null) + `<div class="hint">클릭하여 구매 · 같은 학생 3명이면 ★ 합성</div>`; }
    case 'unit-bench': { const u = G.bench[+arg]; if (!u) return null; return unitTipHTML(S.defOf(u), u.star, u.items, null); }
    case 'syn': return synTipHTML(arg);
    case 'pl': return playerTipHTML(+arg);
    case 'item': return itemTipHTML(arg);
    case 'inv': { const k = G.inv[+arg]; return k ? itemTipHTML(k) : null; }
    case 'eq': { const [uid, idx] = arg.split(':'); const loc = S.locOfUid(+uid); if (!loc) return null; const k = S.getUnit(loc).items[+idx]; return k ? itemTipHTML(k) : null; }
    case 'enemy': return `<h4>${ENEMY_TYPES[arg].name}</h4>${ENEMY_TYPES[arg].boss ? '<b>보스</b> — 체력이 매우 높고 강력한 스킬을 사용합니다.' : '헬멧단 소속 적. 역할: ' + ROLES[ENEMY_TYPES[arg].role].name + ' · ' + WEAPONS[ENEMY_TYPES[arg].weapon].name}`;
    case 'recipe': { const [a, b] = arg.split('+'); const r = combine(a, b); return r ? itemTipHTML(r.key) : ''; }
    case 'skill': {
      const [key, st] = arg.split(':');
      const d = UNIT_BY_KEY[key];
      if (!d || !d.skill || d.skill.type === 'none') return null;
      const star = +st || 1;
      const s = computeUnitStats(d, star, [], null);
      return `<h4>${escapeHTML(d.skill.name)} <span style="font-size:12px;color:#9fd0ff">${d.skill.type === 'rules' ? '규칙형' : '액티브'}</span></h4><div class="hint" style="margin:0 0 4px">시작 마나 <b>${s.mana0}/${s.manaMax}</b></div><div class="sk">${skillDesc(d, star)}</div>`;
    }
    default: return FIXED_TIPS[kind] || null;
  }
}
function showTip(html, x, y) {
  const synergy = PC_MODE && hoverTipKey?.startsWith('syn|');
  tip.classList.toggle('synergy-tip', Boolean(synergy));
  tip.innerHTML = html; tip.classList.remove('hidden');
  const w = tip.offsetWidth, h = tip.offsetHeight;
  if (synergy) {
    const panel = $('#synPanel');
    const left = panel.offsetLeft + panel.offsetWidth + 8;
    const top = Math.min(STAGE_H - h - TIP_MARGIN, Math.max(TIP_MARGIN, y - 24));
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
    return;
  }
  const maxX = STAGE_W - 8, maxY = STAGE_H - TIP_MARGIN;
  let tx = x + 16, ty = y + 16;
  if (tx + w > maxX) tx = x - w - 14;
  if (ty + h > maxY) ty = Math.max(TIP_MARGIN, maxY - h);
  if (tx < 4) tx = 4;
  tip.style.left = tx + 'px'; tip.style.top = ty + 'px';
}
function setSynergyHighlight(key) {
  if (!PC_MODE || (!key && !UI.renderer.synergyHighlights)) return;
  const matching = key ? new Set(synergyMembers(key).map((unit) => unit.key)) : null;
  UI.renderer.synergyHighlights = matching;
  for (const image of stage.querySelectorAll('[data-synergy-unit]')) {
    image.classList.toggle('synergy-highlight', matching?.has(image.dataset.synergyUnit) ?? false);
  }
}

function clearShopSynergyPreview() {
  if (!PC_MODE) return;
  const panel = $('#synPanel');
  if (!panel) return;
  for (const el of panel.querySelectorAll('.syn-preview, .syn-tier-up, .syn-match')) {
    el.classList.remove('syn-preview', 'syn-tier-up', 'syn-match');
    delete el.dataset.previewBadge;
  }
  for (const badge of panel.querySelectorAll('.syn-up-badge')) badge.remove();
  for (const cnt of panel.querySelectorAll('.cnt[data-orig-html]')) {
    cnt.innerHTML = cnt.dataset.origHtml;
    delete cnt.dataset.origHtml;
  }
  for (const pip of panel.querySelectorAll('.pips i.preview-on')) pip.classList.remove('preview-on');
  const box = $('#synPreview');
  if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
}

function setShopSynergyPreview(shopIdx) {
  if (!PC_MODE) return;
  clearShopSynergyPreview();
  if (shopIdx == null) return;
  const unitKey = G.shop[shopIdx];
  if (!unitKey) return;
  const def = UNIT_BY_KEY[unitKey];
  if (!def) return;
  const { counts } = S.synergyNow();
  const alreadyOnBoard = S.placedUnits().some((p) => p.def.key === unitKey);
  const traits = SYNERGY_ORDER.filter((key) => synergyMatches(SYNERGIES[key], def));
  for (const k of traits) {
    const sy = SYNERGIES[k];
    const el = $('#synPanel')?.querySelector(`[data-syn="${k}"]`);
    if (!el) continue;
    if (alreadyOnBoard) {
      el.classList.add('syn-match');
      continue;
    }
    const cur = counts[k];
    const next = cur + 1;
    const tierUp = sy.tiers.includes(next);
    el.classList.add('syn-preview');
    if (tierUp) el.classList.add('syn-tier-up');

    const cntEl = el.querySelector('.cnt');
    if (cntEl) {
      if (cntEl.dataset.origHtml === undefined) cntEl.dataset.origHtml = cntEl.innerHTML;
      if (el.classList.contains('syn-chip')) {
        cntEl.innerHTML = `<b class="cnt-inc">${next}</b><small>/${sy.tiers[0]}</small>`;
      } else {
        const target = sy.tiers.find((t) => cur < t);
        cntEl.innerHTML = `<b class="cnt-inc">${next}</b>${target ? `<small>/${target}</small>` : ''}`;
      }
    }
    if (tierUp) {
      const pipIdx = sy.tiers.indexOf(next);
      if (pipIdx >= 0) el.querySelectorAll('.pips i')[pipIdx]?.classList.add('preview-on');
      el.insertAdjacentHTML('beforeend', `<span class="syn-up-badge" aria-hidden="true">↑</span>`);
    }
  }
}

export function hideTip() {
  clearTimeout(tipTimer); tipTimer = null;
  tip.classList.add('hidden');
  hoverTipKey = null;
  setSynergyHighlight(null);
  clearShopSynergyPreview();
}

function openTipKey(key, x, y) {
  const html = tipHTMLFor(key);
  if (!html) return;
  if (PC_MODE && key !== hoverTipKey) {
    setSynergyHighlight(key.startsWith('syn|') ? key.slice(4) : null);
    setShopSynergyPreview(key.startsWith('unit-shop|') ? +key.slice(10) : null);
  }
  hoverTipKey = key;
  showTip(html, x, y);
}

const isEquipmentTip = (key) => /^(item|inv|eq|recipe)\|/.test(key ?? '');
let suppressEquipmentClick = false;

function scheduleTip(key, x, y, immediate = false) {
  if (isEquipmentTip(key)) return;
  clearTimeout(tipTimer); tipTimer = null;
  if (immediate || !PC_MODE || !UI.tipDelay) { openTipKey(key, x, y); return; }
  tipTimer = setTimeout(() => { tipTimer = null; openTipKey(key, x, y); }, UI.tipDelay);
}

export function resetLbState() {
  prevLbState.clear();
  lbFloats.clear();
  lastLbHtml = '';
}

export function setScout(id) {
  if (!PC_MODE) return;
  const next = (id != null && id !== 0 && G.mode === 'pvp' && G.phase === 'prep') ? id : null;
  if (UI.scoutId === next) return;
  UI.scoutId = next;
  if (next != null) UI.sel = null;
  renderLb();
  renderRight();
  refreshBoard();
}

// ---------- 렌더 ----------
export function renderAll() {
  renderTop(); renderLb(); renderSyn(); renderShop(); renderBench(); renderInv(); renderRight(); renderCtrl();
  refreshBoard();
}
export function refreshBoard() {
  if (!UI.renderer) return;
  const scoutBar = $('#scoutBar');
  const boardWrap = $('#boardWrap');
  if (G.phase === 'prep') {
    if (PC_MODE && UI.scoutId != null && G.mode === 'pvp') {
      const p = G.players.find((x) => x.id === UI.scoutId);
      if (p) {
        const units = buildTeamBattlers(p.placed, 1);
        for (const unit of units) unit.aim = Math.PI / 2;
        UI.renderer.setUnits(units);
        if (scoutBar) {
          $('#scoutInfo').innerHTML = `정찰 중 · <b>${p.name}</b> <span>Lv.${p.level} · HP ${Math.max(0, p.hp)}/${p.maxHp}${p.alive ? '' : ' · 탈락'}</span>`;
          scoutBar.classList.remove('hidden');
        }
        boardWrap?.classList.add('scouting');
        UI.renderer.selectedUid = null;
        return;
      }
      UI.scoutId = null;
    }
    scoutBar?.classList.add('hidden');
    boardWrap?.classList.remove('scouting');
    const units = S.prepBattlers();
    if (PC_MODE) {
      for (const unit of units) unit.aim = Math.PI / 2;
    }
    UI.renderer.setUnits(units);
  } else {
    scoutBar?.classList.add('hidden');
    boardWrap?.classList.remove('scouting');
  }
  UI.renderer.selectedUid = UI.sel;
}

function renderTop() {
  $('#lvnum').textContent = G.level;
  const need = S.xpNeed();
  $('#xpfill').style.width = need === Infinity ? '100%' : Math.min(100, (G.xp / need) * 100) + '%';
  $('#xptxt').textContent = need === Infinity ? 'MAX' : `${G.xp}/${need}`;
  const pvp = G.mode === 'pvp';
  $('#rnum').textContent = G.round; $('#rmax').textContent = MAX_ROUND;
  $('#rmax').parentElement.style.display = pvp ? 'none' : '';
  updateTimer(true);
  const hp = $('#hpnum'); hp.textContent = G.hp; hp.classList.toggle('low', G.hp <= G.maxHp * 0.3);
  $('#hpmax').textContent = '/' + G.maxHp;
  $('#goldnum').textContent = G.gold;
  const it = S.interest();
  if (PC_MODE) {
    const nextNeed = it < 5 ? (it + 1) * 10 - G.gold : 0;
    $('#intnum').textContent = it >= 5 ? '+5 MAX' : (it > 0 ? `+${it} · 다음 ${nextNeed}` : `다음 ${nextNeed}`);
    const bar = $('#intbar');
    bar.classList.remove('hidden');
    $('#intfill').style.width = it >= 5 ? '100%' : `${(G.gold % 10) * 10}%`;
    const sp = $('#streakPill');
    sp.classList.remove('hidden');
    const sk = G.streak;
    const bonus = S.streakBonusFor(sk);
    sp.classList.toggle('streak-win', sk > 0);
    sp.classList.toggle('streak-lose', sk < 0);
    $('#streaknum').textContent = Math.abs(sk);
    $('#streaklbl').textContent = sk > 0 ? `연승${bonus ? ` +${bonus}` : ''}` : sk < 0 ? `연패${bonus ? ` +${bonus}` : ''}` : '연속';
  } else {
    $('#intnum').textContent = it > 0 ? `+${it}` : '';
  }
}

let lastTimerTxt = '';
export function updateTimer(force) {
  const ph = $('#phase');
  let txt, cls = '';
  if (G.mode === 'pvp' && G.phase === 'prep') {
    const t = Math.ceil(G.prepT);
    txt = `준비 ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    cls = 'timer' + (t <= 5 ? ' warn' : '');
  } else if (G.phase === 'matching') { txt = '매칭 중'; cls = 'timer'; }
  else if (G.phase === 'battle') { txt = '전투 중'; cls = 'battle'; }
  else if (G.phase === 'result' || G.phase === 'over') txt = '전투 종료';
  else txt = '준비 단계';
  const k = txt + cls;
  if (!force && k === lastTimerTxt) return;
  lastTimerTxt = k; ph.textContent = txt; ph.className = cls;
  if (G.mode === 'pvp' && G.phase === 'prep') renderCtrlLabel();
}
export function renderLb() {
  const el = $('#lbList');
  if (G.mode !== 'pvp' || !G.players.length) { $('#lbPanel').style.display = 'none'; return; }
  $('#lbPanel').style.display = '';
  const list = S.ranking();
  const ri = S.readyInfo();
  $('#lbInfo').textContent = G.phase === 'prep' ? `준비 ${ri.ready}/${ri.total}` : `생존 ${S.aliveCount()}/${G.players.length}`;
  const oppId = G.opp && (G.phase === 'matching' || G.phase === 'battle' || G.phase === 'result') && G.revealOpp !== false ? G.opp.id : -1;

  const now = performance.now();
  const prevTop = new Map();
  const prevScroll = el.scrollTop;
  if (PC_MODE) {
    for (const li of el.querySelectorAll('li[data-pid]')) {
      prevTop.set(+li.dataset.pid, li.getBoundingClientRect().top);
    }
  }

  const newlyHit = new Set();
  if (PC_MODE) {
    list.forEach((p, i) => {
      const prev = prevLbState.get(p.id);
      if (prev && p.hp < prev.hp) {
        lbFloats.set(p.id, { delta: p.hp - prev.hp, until: now + 1800 });
        newlyHit.add(p.id);
      }
      prevLbState.set(p.id, { hp: p.hp, rank: i });
    });
    for (const [id, fl] of lbFloats) {
      if (fl.until <= now) lbFloats.delete(id);
    }
  }

  const html = list.map((p, i) => {
    const pc = Math.max(0, p.hp) / p.maxHp;
    const isScout = PC_MODE && UI.scoutId === p.id && G.phase === 'prep';
    const cls = [p.id === 0 ? 'me' : '', p.id === oppId ? 'opp' : '', p.alive ? '' : 'dead', isScout ? 'scout' : '', newlyHit.has(p.id) ? 'hit' : ''].filter(Boolean).join(' ');
    let st = '';
    if (!p.alive) st = '';
    else if (isScout) st = '👁';
    else if (p.id === oppId) st = '⚔';
    else if (G.phase === 'prep' && S.isReady(p)) st = '✔';
    const fl = PC_MODE ? lbFloats.get(p.id) : null;
    const deltaHTML = fl ? `<span class="hp-delta">${fl.delta}</span>` : '';
    const kb = PC_MODE ? ` tabindex="0" role="button" aria-label="${i + 1}위 ${p.id === 0 ? '나' : p.name} 체력 ${p.alive ? p.hp : '탈락'}"` : '';
    return `<li class="${cls}" data-pid="${p.id}" data-tip="pl|${p.id}"${kb}><span class="rk">${i + 1}</span><span class="nm">${p.id === 0 ? '나' : p.name}</span><span class="hpb"><i class="${pc <= 0.3 ? 'low' : pc <= 0.6 ? 'mid' : ''}" style="width:${pc * 100}%"></i></span><span class="hpn">${p.alive ? p.hp : '탈락'}</span><span class="st">${st}</span>${deltaHTML}</li>`;
  }).join('');
  if (PC_MODE && html === lastLbHtml && !newlyHit.size) return;
  lastLbHtml = html;
  el.innerHTML = html;

  if (PC_MODE) {
    el.scrollTop = prevScroll;
    if (prevTop.size) {
      const reduceMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (!reduceMotion) {
        const moved = [];
        for (const li of el.querySelectorAll('li[data-pid]')) {
          const oldY = prevTop.get(+li.dataset.pid);
          if (oldY === undefined) continue;
          const dy = oldY - li.getBoundingClientRect().top;
          if (Math.abs(dy) > 1) {
            li.style.transition = 'none';
            li.style.transform = `translateY(${dy / UI.scale}px)`;
            moved.push(li);
          }
        }
        if (moved.length) {
          el.getBoundingClientRect();
          for (const li of moved) {
            li.style.transition = 'transform .35s cubic-bezier(.2,.8,.2,1)';
            li.style.transform = '';
          }
        }
      }
    }
  }
}
function playerTipHTML(id) {
  const p = G.players.find((x) => x.id === id);
  if (!p) return null;
  S.syncMe();
  const syn = p.placed.length ? S.synergyOf(p.placed) : null;
  let h = `<h4>${p.id === 0 ? '나' : p.name} <span style="font-size:12px;color:#9fd0ff">${p.alive ? '생존' : '탈락'}</span></h4>`;
  h += `<div class="grid"><span>체력 <b>${Math.max(0, p.hp)}/${p.maxHp}</b></span><span>레벨 <b>${p.level}</b></span><span>승/패 <b>${p.wins}/${p.losses}</b></span><span>연속 <b>${p.streak > 0 ? p.streak + '연승' : p.streak < 0 ? -p.streak + '연패' : '-'}</b></span></div>`;
  if (p.placed.length) {
    h += `<h5>현재 편성</h5><div class="mini">` + p.placed.map((u) => `<img class="own" src="${portraitURL(u.def, 56)}" alt="">`).join('') + `</div>`;
    if (syn) h += `<div class="hint">${syn}</div>`;
  }
  if (PC_MODE && id !== 0 && G.phase === 'prep') {
    h += `<div class="hint">${UI.scoutId === id ? '클릭하면 내 전장으로 돌아갑니다.' : '클릭하면 전장을 정찰합니다.'}</div>`;
  }
  return h;
}
function renderSyn() {
  if (PC_MODE && hoverTipKey?.startsWith('syn|')) hideTip();
  clearShopSynergyPreview();
  const { counts, active } = S.synergyNow();
  const sorted = SYNERGY_ORDER.slice().sort((a, b) => (active[b] >= 0) - (active[a] >= 0) || counts[b] - counts[a]);
  const n = S.boardCount();
  $('#teamCount').innerHTML = `출전 <b class="${n >= G.level ? 'full' : ''}">${n}/${G.level}</b>`;
  if (PC_MODE) {
    const present = sorted.filter((key) => counts[key] > 0);
    const activeKeys = present.filter((key) => active[key] >= 0);
    const inactiveKeys = present.filter((key) => active[key] < 0);
    $('#synEmpty').classList.toggle('hidden', present.length !== 0);
    $('#synPager').classList.add('hidden');
    $('#synList').innerHTML = activeKeys.map((k) => {
      const sy = SYNERGIES[k];
      const next = sy.tiers.find((t) => counts[k] < t);
      const near = Boolean(next && next - counts[k] === 1);
      const pips = sy.tiers.map((t) => `<i class="${counts[k] >= t ? 'on' : ''}"></i>`).join('');
      const icon = synergyIcon(sy);
      const tier = Math.min(4, active[k] + 1);
      return `<li class="act${near ? ' near' : ''}" data-tier="${tier}" data-syn="${k}" data-tip="syn|${k}" tabindex="0" aria-label="${escapeHTML(sy.name)} ${counts[k]}명 ${tier}단계 활성"><span class="sicon" data-n="${counts[k]}" style="--c:${sy.color}">${icon}</span><span class="snm">${escapeHTML(sy.name)}</span><span class="pips">${pips}</span><span class="cnt">${counts[k]}${next ? `<small>/${next}</small>` : ''}</span></li>`;
    }).join('');
    const inact = $('#synInactive');
    if (inact) {
      inact.classList.toggle('hidden', inactiveKeys.length === 0);
      inact.innerHTML = inactiveKeys.map((k) => {
        const sy = SYNERGIES[k];
        const next = sy.tiers[0];
        const near = next - counts[k] === 1;
        const icon = synergyIcon(sy);
        return `<div class="syn-chip${near ? ' near' : ''}" data-syn="${k}" data-tip="syn|${k}" tabindex="0" aria-label="${escapeHTML(sy.name)} ${counts[k]}/${next} 미발동"><span class="sicon" data-n="${counts[k]}" style="--c:${sy.color}">${icon}</span><span class="snm">${escapeHTML(sy.name)}</span><span class="cnt">${counts[k]}<small>/${next}</small></span></div>`;
      }).join('');
    }
    return;
  }
  $('#synList').innerHTML = sorted.map((k) => {
    const sy = SYNERGIES[k];
    const act = active[k] >= 0;
    const dim = counts[k] === 0;
    const next = sy.tiers.find((t) => counts[k] < t);
    const pips = sy.tiers.map((t) => `<i class="${counts[k] >= t ? 'on' : ''}"></i>`).join('');
    const icon = synergyIcon(sy);
    return `<li class="${act ? 'act' : dim ? 'dim' : ''}" data-tip="syn|${k}"><span class="sicon" data-n="${counts[k]}" style="--c:${sy.color}">${icon}</span><span class="snm">${escapeHTML(sy.name)}</span><span class="pips">${pips}</span><span class="cnt">${counts[k]}${next ? `<small style="opacity:.6;font-weight:600">/${next}</small>` : ''}</span></li>`;
  }).join('');
}

function changeSynergyPage(delta, button, other) {
  synergyPage += delta;
  const focused = document.activeElement === button;
  renderSyn();
  hideTip();
  if (focused && button.classList.contains('hidden')) other.focus();
}

function renderShop() {
  const el = $('#shopRow');
  el.innerHTML = G.shop.map((k, i) => {
    if (!k) return `<div class="scard sold"></div>`;
    const d = UNIT_BY_KEY[k];
    const poor = G.gold < d.cost;
    const own = ownedCount(k, 1);
    const badge = own >= 2 ? `<span class="triple">합성!</span>` : own === 1 ? `<span class="triple" style="background:#6a8cc0">보유 1</span>` : '';
    const kb = PC_MODE ? ` tabindex="0" role="button" aria-label="${escapeHTML(d.name)} ${d.cost}크레딧 ${ROLES[d.role].name} 구매"` : '';
    return `<div class="scard ${poor ? 'poor' : ''} ${G.locked ? 'locked' : ''}" data-shop="${i}" data-cost="${d.cost}" data-tip="unit-shop|${i}"${kb} style="--cc:${COST_COLORS[d.cost - 1]}">
      <div class="cbox">${d.cost}</div><div class="nm">${escapeHTML(d.name)}</div><img class="pt" data-synergy-unit="${d.key}" src="${portraitURL(d, 72)}" alt="">
      <div class="meta">${unitSynergyChips(d, 3)}</div>
      ${badge}<div class="buy"><b><i class="coin"></i>${d.cost}</b>구매하기</div></div>`;
  }).join('');
  if (PC_MODE) {
    $('#shopOddsLevel').textContent = `Lv. ${G.level}`;
    $('#shopOddsList').innerHTML = SHOP_ODDS[G.level].map((odds, i) =>
      `<li style="--cost:${COST_COLORS[i]}"><span>${i + 1}코</span><b>${odds}%</b></li>`
    ).join('');
  }
}

function renderBench() {
  $('#benchRow').innerHTML = G.bench.map((u, i) => {
    if (!u) return `<div class="bslot" data-bslot="${i}"></div>`;
    const d = S.defOf(u);
    preloadExpansionSprite(d);
    const eqs = u.items.map((k) => `<i style="--c:${ITEMS[k].color}"></i>`).join('');
    const kb = PC_MODE ? ` tabindex="0" role="button" aria-label="${escapeHTML(d.name)} ${u.star}성 대기석 ${i + 1}번"` : '';
    const roleTag = PC_MODE ? `<i class="rico" aria-hidden="true">${roleIconSVG(d.role)}</i>${ROLES[d.role].name}` : ROLES[d.role].name;
    return `<div class="bslot has ${UI.sel === u.uid ? 'sel' : ''}" data-bslot="${i}" data-bench="${i}" data-tip="unit-bench|${i}"${kb}><img class="pt" data-synergy-unit="${d.key}" src="${portraitURL(d, 56)}" alt=""><span class="stars" data-star="${u.star}">${u.star > 1 ? stars(u.star) : ''}</span><span class="tag" style="--c:${ROLES[d.role].color}">${roleTag}</span><span class="eqs">${eqs}</span></div>`;
  }).join('');
}

function renderInv() {
  const slots = [];
  for (let i = 0; i < 10; i++) {
    const k = G.inv[i];
    if (k) {
      const label = PC_MODE ? `<span class="iname">${escapeHTML(ITEMS[k].name)}</span>` : '';
      const kb = PC_MODE ? ` tabindex="0" role="button" aria-label="${escapeHTML(ITEMS[k].name)}"` : '';
      slots.push(`<div class="islot has" data-inv="${i}" data-tip="inv|${i}"${kb}><img src="${itemURL(k, 40)}" alt="">${label}</div>`);
    } else {
      slots.push(`<div class="islot"></div>`);
    }
  }
  $('#invGrid').innerHTML = slots.join('');
  const cnt = $('#invcount');
  if (cnt) cnt.textContent = `${G.inv.length}/10`;
  if (PC_MODE) updateLeftPanelHeader();
}

function oppUnitsHTML(p, n = 5) {
  return p.placed.slice().sort((a, b) => b.def.cost * b.star - a.def.cost * a.star).slice(0, n)
    .map((u) => `<div class="eic" style="background-image:url(${portraitURL(u.def, 48)})">${u.star > 1 ? `<b>${'★'.repeat(u.star)}</b>` : ''}</div>`).join('');
}
function renderEnemy() {
  const box = $('#enemyList');
  if (PC_MODE || !box) return;
  if (G.mode === 'pvp') {
    box.classList.add('pvp');
    const ph = document.querySelector('.enemybox .ph');
    ph.querySelector('span').textContent = '이번 상대';
    ph.querySelector('em')?.remove();
    const show = G.opp && (G.phase === 'battle' || G.phase === 'result' || G.phase === 'over' || (G.phase === 'matching' && G.revealOpp));
    if (show) {
      box.innerHTML = oppUnitsHTML(G.opp);
      ph.insertAdjacentHTML('beforeend', `<em>${G.opp.name}${G.oppGhost ? ' (잔상)' : ''}</em>`);
    } else {
      const ri = S.readyInfo();
      const wait = PC_MODE ? '봇은 모두 준비 완료입니다.' : '모두 준비하면 매칭이 시작됩니다.';
      box.innerHTML = `<div class="wait">${G.phase === 'matching' ? '상대를 찾는 중...' : `${wait}<br>준비 완료 <b>${ri.ready}/${ri.total}</b> · 시간이 끝나도 시작`}</div>`;
    }
    return;
  }
  box.classList.remove('pvp');
  const w = describeWave(G.round);
  let h = Object.entries(w.counts).map(([t, n]) => `<div class="eic ${ENEMY_TYPES[t].boss ? 'boss' : ''}" data-tip="enemy|${t}" style="background-image:url(${enemyURL(t)})">${n > 1 ? `<b>${n}</b>` : ''}</div>`).join('');
  if (w.boss) h += `<span class="bosstag">BOSS</span>`;
  $('#enemyList').innerHTML = h;
}

function selectedUnit() {
  if (!UI.sel) return null;
  const loc = S.locOfUid(UI.sel);
  if (!loc) return null;
  return { u: S.getUnit(loc), loc };
}
function renderRight() {
  renderEnemy();
  const box = $('#unitBox');
  const s = selectedUnit();
  if (!s) {
    if (PC_MODE) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    box.innerHTML = `<div class="ph"><span>학생 정보</span></div><div class="empty">학생을 클릭하면<br>상세 정보가 표시됩니다.<br><small>마우스를 올리면 스킬 툴팁이 나타나요</small></div>`;
    return;
  }
  if (PC_MODE) box.classList.remove('hidden');
  const { u, loc } = s;
  const d = S.defOf(u);
  let battler = null;
  if (loc.where === 'board' && UI.renderer) battler = UI.renderer.units.find((x) => x.uid === u.uid && x.team === 0);
  const st = statsFor(d, u.star, u.items, battler);
  const eq = Array.from({ length: EQUIPMENT_SLOTS }, (_, i) => u.items[i] ? `<div class="eqslot has" tabindex="0" role="button" aria-label="장착 장비 상세" data-eq="${u.uid}:${i}" data-tip="eq|${u.uid}:${i}"><img src="${itemURL(u.items[i], PC_MODE ? 46 : 36)}" alt=""></div>` : `<div class="eqslot" data-eqdrop="${u.uid}"></div>`).join('');
  if (PC_MODE) {
    const canSell = !(loc.where === 'board' && G.phase !== 'prep');
    box.innerHTML = `<div class="ph"><span>학생 정보</span><em>${loc.where === 'board' ? '출전 중' : '벤치'}</em><button type="button" class="unit-close" id="btnUnitClose" aria-label="학생 정보 닫기" title="닫기 (Esc)">✕</button></div>
      <div class="ucard"><img class="pt" src="${portraitURL(d, 96)}" style="--cc:${COST_COLORS[d.cost - 1]}" alt=""><div><div class="nm">${escapeHTML(d.name)}</div><div class="st">${stars(u.star)}</div><div class="chips">${unitSynergyChips(d, 3)}</div><div class="wpmeta">${WEAPONS[d.weapon].name} · ${d.cost}코스트</div></div></div>
      <div class="statgrid"><span>체력<b>${Math.round(st.maxHp)}</b></span><span>공격<b>${Math.round(st.atk)}</b></span><span>공속<b>${st.as.toFixed(2)}</b></span><span>방어<b>${pct(st.def)}</b></span><span>사거리<b>${st.range}칸</b></span><span>치명<b>${pct(st.crit)}</b></span></div>
      <div class="skline skcard" data-tip="skill|${d.key}:${u.star}" tabindex="0"><div class="skhead"><b class="t">${escapeHTML(d.skill.name)}</b><span class="skmeta">${d.skill.type === 'rules' ? '규칙형' : '액티브'} · ${st.mana0}/${st.manaMax}</span></div><div class="skdesc">${skillDesc(d, u.star).replace(/<\/?b>/g, '')}</div></div>
      <div class="eqblock"><div class="eqblock-head"><span>장착 장비 (${u.items.length}/${EQUIPMENT_SLOTS})</span><small>클릭해 상세 보기</small></div><div class="eqrow">${eq}</div></div>
      <div class="sellrow"><button class="btn white ${canSell ? '' : 'off'}" id="btnSell" data-tip="btn-sell"><span>${canSell ? `판매 +${S.sellPrice(u)}` : '전투 중 판매 불가'}</span>${canSell ? '<kbd>E</kbd>' : ''}</button></div>`;
    return;
  }
  box.innerHTML = `<div class="ph"><span>학생 정보</span><em>${loc.where === 'board' ? '출전 중' : '벤치'}</em></div>
    <div class="ucard"><img class="pt" src="${portraitURL(d, 64)}" style="--cc:${COST_COLORS[d.cost - 1]}" alt=""><div><div class="nm">${escapeHTML(d.name)}</div><div class="st">${stars(u.star)}</div><div class="chips">${schoolChip(d.school)}${roleChip(d.role)}</div></div></div>
    <div class="statgrid"><span>체력<b>${Math.round(st.maxHp)}</b></span><span>공격<b>${Math.round(st.atk)}</b></span><span>공속<b>${st.as.toFixed(2)}</b></span><span>방어<b>${pct(st.def)}</b></span><span>사거리<b>${st.range}칸</b></span><span>치명<b>${pct(st.crit)}</b></span></div>
    <div class="skline"><b class="t">${escapeHTML(d.skill.name)}</b> ${skillDesc(d, u.star).replace(/<\/?b>/g, '')}</div>
    <div class="eqrow">${eq}<button class="btn white ${loc.where === 'board' && G.phase !== 'prep' ? 'off' : ''}" id="btnSell" data-tip="btn-sell"><span>${loc.where === 'board' && G.phase !== 'prep' ? '전투 중 판매 불가' : `판매 +${S.sellPrice(u)}`}</span></button></div>`;
}

function renderCtrl() {
  const prep = G.phase === 'prep';
  $('#btnReroll').classList.toggle('off', !prep || G.gold < 2);
  $('#btnXp').classList.toggle('off', !prep || G.gold < 4 || G.level >= MAX_LEVEL);
  if (PC_MODE) {
    const need = S.xpNeed();
    const xpLbl = $('#btnXp .lbl');
    if (need === Infinity) xpLbl.innerHTML = '경험치<small class="xp-rem">MAX</small>';
    else {
      const buys = Math.ceil(Math.max(0, need - G.xp) / 4);
      xpLbl.innerHTML = `경험치 +4<small class="xp-rem">Lv.${G.level + 1}까지 ${buys}회</small>`;
    }
  }
  $('#lockLbl').textContent = G.locked ? '잠금 해제' : '상점 잠금';
  $('#btnLock').classList.toggle('active', G.locked);
  const bs = $('#btnStart');
  bs.classList.toggle('off', G.phase === 'battle' || G.phase === 'result' || G.phase === 'matching' || G.phase === 'over');
  bs.classList.toggle('ready', G.mode === 'pvp' && prep && G.ready);
  bs.classList.toggle('yellow', !(G.mode === 'pvp' && prep && G.ready));
  renderCtrlLabel();
  if (!PC_MODE) {
    $('#btnAuto').classList.toggle('off', !prep);
    $('#btnPause').classList.toggle('off', G.phase !== 'battle');
    $('#pauseLbl').textContent = UI.paused ? '재개' : '일시정지';
    $('#speedLbl').textContent = `배속 x${UI.speed}`;
  }
  $('#hud').style.visibility = G.phase === 'battle' ? 'visible' : 'hidden';
  $('#btnSyn').classList.toggle('on', !UI.synCollapsed);
  $('#btnMute').classList.toggle('muted', isMuted());
}

export function renderCtrlLabel() {
  const prep = G.phase === 'prep';
  let t;
  if (G.mode === 'pvp') {
    const ri = S.readyInfo();
    t = prep ? (G.ready ? `준비 완료! ${ri.ready}/${ri.total}` : '준비 완료') : G.phase === 'matching' ? '매칭 중...' : G.phase === 'battle' ? '전투 중...' : '확인';
  } else t = prep ? '전투 시작' : G.phase === 'battle' ? '전투 중...' : '확인';
  $('#startLbl').textContent = t;
}
export function refreshReady() { renderLb(); renderCtrl(); if (G.mode === 'pvp' && G.phase === 'prep') renderEnemy(); }
export function updateHud(b) {
  $('#hudA').textContent = b.units.filter((u) => u.alive && u.team === 0 && !u.deviceOwner).length;
  $('#hudE').textContent = b.units.filter((u) => u.alive && u.team === 1 && !u.deviceOwner).length;
  const t = Math.floor(b.time);
  $('#hudT').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  if (PC_MODE) {
    const fever = b.fever;
    $('#hudFever').classList.toggle('hidden', !fever);
    const cd = $('#hudFeverCountdown');
    if (cd) {
      cd.classList.toggle('hidden', fever);
      if (!fever) {
        const rem = Math.max(0, Math.ceil(FEVER_AT - b.time));
        $('#hudFeverLeft').textContent = `피버 ${rem}초`;
        $('#hudFeverFill').style.width = `${Math.min(100, (b.time / FEVER_AT) * 100)}%`;
        cd.classList.toggle('soon', rem <= 5);
      }
    }
  }
}

// ---------- 토스트/배너 ----------
export function toast(msg, kind = 'info') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind; el.textContent = msg;
  const box = $('#toasts');
  box.appendChild(el);
  while (box.children.length > 3) box.removeChild(box.firstChild);
  setTimeout(() => el.classList.add('out'), 2200);
  setTimeout(() => el.remove(), 2700);
}
export function banner(text, cls, ms = 1400) {
  const b = $('#banner');
  b.className = 'show ' + (cls || '');
  b.innerHTML = `<div class="bn">${text}</div>`;
  clearTimeout(banner.t);
  banner.t = setTimeout(() => { b.className = ''; b.innerHTML = ''; }, ms);
}

// ---------- 매칭 오버레이 ----------
let ovState = '';
export function updateMatch() {
  const ov = $('#matchOv');
  if (G.mode !== 'pvp' || G.phase !== 'matching') { if (ovState) { ov.classList.add('hidden'); ov.innerHTML = ''; ovState = ''; } return; }
  ov.classList.remove('hidden');
  const cd = Math.max(1, Math.ceil(G.matchT));
  if (!G.revealOpp) {
    if (ovState !== 'find') { ov.innerHTML = `<div class="mt">MATCHING</div><div class="spin"></div><div class="mmain">상대를 찾는 중</div><div class="sub">준비 단계가 끝났습니다</div>`; ovState = 'find'; }
    return;
  }
  const o = G.opp; const me = G.players[0];
  const key = 'vs' + cd;
  if (ovState === key) return;
  const first = !ovState.startsWith('vs');
  ovState = key;
  const syn = (p) => S.synergyOf(p.placed) || '시너지 없음';
  const side = (p, foe) => `<div class="side ${foe ? 'foe' : ''}"><div class="pn">${p.id === 0 ? '나' : p.name}${foe && G.oppGhost ? ' (잔상)' : ''}</div><div class="ps">체력 ${p.hp}/${p.maxHp} · Lv.${p.level} · ${escapeHTML(syn(p))}</div><div class="pu">${p.placed.slice(0, 9).map((u) => `<img src="${portraitURL(u.def, 40)}" alt="">`).join('')}</div></div>`;
  S.syncMe();
  const order = S.ranking();
  const rank = (p) => order.findIndex((x) => x.id === p.id) + 1;
  ov.innerHTML = `<div class="mt">ROUND ${G.round}</div><div class="vs" ${first ? '' : 'style="animation:none"'}>${side(me, false)}<div class="vsmark">VS</div>${side(o, true)}</div><div class="cd">${cd}</div><div class="sub">나 ${rank(me)}위 vs 상대 ${rank(o)}위 · 전투가 곧 시작됩니다</div>`;
}

// ---------- 결과 / 종료 ----------
const DPS_METRICS = [
  { key: 'dmgDealt', label: '피해량', cls: 'dmg' },
  { key: 'dmgTaken', label: '받은 피해', cls: 'tank' },
  { key: 'healDone', label: '회복·보호', cls: 'heal' },
];
function dpsListHTML(report, metricKey, cls) {
  const sorted = report.slice().sort((a, b) => b[metricKey] - a[metricKey]);
  const max = Math.max(1, ...sorted.map((r) => r[metricKey]));
  return sorted.map((r) => {
    const def = UNIT_BY_KEY[r.key];
    const val = r[metricKey];
    const w = val > 0 ? Math.max(4, Math.round((val / max) * 100)) : 0;
    return `<li><img src="${portraitURL(def, 40)}" alt=""><div class="dps-info"><div class="dps-top"><span class="dps-nm">${escapeHTML(r.name)}${r.star > 1 ? ` <i class="st">${stars(r.star)}</i>` : ''}</span><b class="dps-val">${val.toLocaleString()}</b></div><div class="dps-bar"><i class="${cls}" style="width:${w}%"></i></div></div></li>`;
  }).join('');
}

export function showResult(res, onOk) {
  const el = $('#resultPanel');
  const rows = [
    ['기본 보상', `+5`], ['이자', `+${res.intr}`], ['연승/연패 보너스', `+${res.streakBonus}`], ['승리 보너스', `+${res.winBonus}`],
  ].filter((r, i) => i === 0 || r[1] !== '+0');
  if (!res.win) rows.unshift(['받은 피해', `-${res.dmg} 체력`]);
  if (res.mode === 'pvp') { rows.unshift(['상대', `${res.oppName}${res.ghost ? ' (잔상)' : ''}`]); rows.push(['현재 순위', `${res.rank}위 / 생존 ${res.alive}명`]); }
  else rows.push(['처치한 적', `${res.kills}`]);
  const showDps = PC_MODE && res.report && res.report.length > 0;
  el.classList.toggle('with-dps', Boolean(showDps));
  const econHTML = `<table>${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}<tr><td><b>획득 크레딧</b></td><td style="color:#c98d00">+${res.income}</td></tr></table>
    ${res.drops.length ? `<div class="drops">${res.drops.map((k) => `<img src="${itemURL(k, 40)}" data-tip="item|${k}">`).join('')}</div><div style="text-align:center;font-size:12px;color:var(--ink2);font-weight:700">장비를 획득했습니다!</div>` : ''}`;
  const dpsHTML = showDps ? `<div class="res-dps"><div class="dps-head"><span>전투 기여도</span><div class="dps-tabs">${DPS_METRICS.map((m, idx) => `<button type="button" class="dps-tab${idx === 0 ? ' active' : ''}" data-metric="${m.key}">${m.label}</button>`).join('')}</div></div><ul class="dps-list" id="dpsList">${dpsListHTML(res.report, DPS_METRICS[0].key, DPS_METRICS[0].cls)}</ul></div>` : '';
  el.innerHTML = `<div class="rh ${res.win ? 'win' : 'lose'}">${res.win ? 'VICTORY' : 'DEFEAT'} <span style="font-size:15px;margin-left:12px;opacity:.9">ROUND ${res.round}</span></div>
    ${showDps ? `<div class="res-body"><div class="res-econ">${econHTML}</div>${dpsHTML}</div>` : econHTML}
    <div class="okrow"><button class="btn yellow big" id="btnOk" style="width:200px"><span>${res.over || res.cleared ? '결과 보기' : '다음 라운드'}</span><kbd>Space</kbd></button></div>`;
  if (showDps) {
    el.querySelectorAll('.dps-tab').forEach((btn) => {
      btn.onclick = () => {
        const m = DPS_METRICS.find((x) => x.key === btn.dataset.metric);
        if (!m) return;
        el.querySelectorAll('.dps-tab').forEach((b) => b.classList.toggle('active', b === btn));
        $('#dpsList').innerHTML = dpsListHTML(res.report, m.key, m.cls);
      };
    });
  }
  el.classList.remove('hidden');
  $('#btnOk').onclick = () => { el.classList.add('hidden'); onOk(); };
}
export function hideResult() { $('#resultPanel').classList.add('hidden'); }

export function showEnd(res, onRetry, onTitle) {
  const el = $('#endScreen');
  const best = S.bestRecord();
  const cleared = res.cleared;
  const isBest = best && best.score === res.score;
  const pvp = res.mode === 'pvp';
  const head = pvp ? (cleared ? 'No.1 VICTORY' : `${res.placement}위 · 탈락`) : (cleared ? 'MISSION CLEAR' : 'GAME OVER');
  el.innerHTML = `<div class="endwin"><div class="eh ${cleared ? '' : 'lose'}">${head}</div><div class="eb">
    <div class="score">${res.score}<small style="font-size:16px;font-style:normal;color:var(--ink2)"> 점</small>${isBest ? '<span class="newbest">최고 기록!</span>' : ''}</div>
    <table><tr><td>${pvp ? '최종 순위' : '도달 라운드'}</td><td>${pvp ? `${res.placement}위 / ${res.total}명 · R${G.round}` : `${S.G.round} / ${MAX_ROUND}`}</td></tr><tr><td>전투 승리 / 패배</td><td>${G.stats.wins} / ${G.stats.losses}</td></tr><tr><td>처치한 적</td><td>${G.stats.kills}</td></tr><tr><td>★ 합성 횟수</td><td>${G.stats.merges}</td></tr><tr><td>남은 체력</td><td>${G.hp}</td></tr>${best ? `<tr><td>역대 최고 점수</td><td>${best.score}점 (${best.placement ? best.placement + '위 · ' : ''}R${best.round})</td></tr>` : ''}</table>
    <div class="erow"><button class="btn yellow" id="btnRetry"><span>다시 도전</span></button><button class="btn white" id="btnToTitle"><span>타이틀로</span></button></div></div></div>`;
  el.classList.remove('hidden');
  $('#btnRetry').onclick = () => { el.classList.add('hidden'); onRetry(); };
  $('#btnToTitle').onclick = () => { el.classList.add('hidden'); onTitle(); };
}
export function updateBest() {
  const b = S.bestRecord();
  $('#bestRec').textContent = b ? `최고 기록  ${b.score}점  ·  ${b.placement ? `${b.placement}위 · R${b.round}` : b.cleared ? '클리어' : `라운드 ${b.round}`}` : '아직 기록이 없습니다. 첫 출동을 시작해 보세요!';
}

// ---------- 모달 ----------
export function openModal(title, bodyHTML, cls = '') {
  $('#winBody').className = 'win ' + cls;
  $('#winBody').innerHTML = `<div class="wh"><span>${title}</span><button class="x" id="modalX" aria-label="닫기">✕</button></div><div class="wb">${bodyHTML}</div>`;
  $('#modal').classList.remove('hidden');
  $('#modalX').onclick = closeModal;
  hideTip();
}
export function closeModal() { $('#modal').classList.add('hidden'); }
export function modalOpen() { return !$('#modal').classList.contains('hidden'); }

function openEquipment(spec) {
  const html = tipHTMLFor(spec);
  if (!html) return;
  openModal('장비 정보', html + (spec.startsWith('eq|') ? '<button type="button" class="btn white" id="btnUnequip"><span>장비 해제</span></button>' : ''), 'equipment-detail');
  const release = $('#btnUnequip');
  if (release) release.onclick = () => {
    const [uid, index] = spec.slice(3).split(':').map(Number);
    const loc = S.locOfUid(uid);
    if (loc && S.unequip(loc, index)) { closeModal(); renderAll(); }
  };
}

export function openRecipe() {
  if (modalOpen()) { closeModal(); return; }
  let t = `${PC_MODE ? '<div class="recipe-scroll">' : ''}<table class="rtable"><tr><th></th>${COMP_KEYS.map((k) => `<th tabindex="0" role="button" aria-label="${escapeHTML(COMPONENTS[k].name)}" data-tip="item|${k}"><img src="${itemURL(k, 40)}"></th>`).join('')}</tr>`;
  COMP_KEYS.forEach((a, i) => {
    t += `<tr><th tabindex="0" role="button" aria-label="${escapeHTML(COMPONENTS[a].name)}" data-tip="item|${a}"><img src="${itemURL(a, 40)}"></th>`;
    COMP_KEYS.forEach((b, j) => {
      if (j < i) { t += `<td class="skip"></td>`; return; }
      const r = combine(a, b);
      if (!r) { t += '<td class="skip" aria-label="조합 없음">—</td>'; return; }
      t += `<td class="${i === j ? 'diag' : ''}" tabindex="0" role="button" aria-label="${escapeHTML(COMPONENTS[a].name + ' + ' + COMPONENTS[b].name + ' → ' + r.name)}" data-tip="recipe|${a}+${b}">${equipmentImage(r.key, 48)}</td>`;
    });
    t += `</tr>`;
  });
  t += `</table>${PC_MODE ? '</div>' : ''}<p style="text-align:center;margin-top:8px;font-size:12px;color:var(--ink2);font-weight:700">장비를 클릭하면 효과와 조합을 확인할 수 있습니다.</p>`;
  openModal('장비 조합표', t);
}

export function openHistory() {
  if (modalOpen()) { closeModal(); return; }
  if (!G.history.length) {
    openModal('전투 기록', `<p class="hist-empty">아직 완료된 전투 기록이 없습니다.<br>첫 라운드 전투를 마치면 라운드별 승패·시너지·유닛 기여도가 기록됩니다.</p>`, 'hist-win');
    return;
  }
  const items = G.history.slice().reverse();
  let curIdx = 0, curMetric = DPS_METRICS[0].key;
  const body = `<div class="hist-layout">
    <ul class="hist-list">${items.map((h, i) => `<li><button type="button" class="hist-item${i === 0 ? ' active' : ''}" data-hi="${i}"><span class="hr">R${h.round}</span><span class="hres ${h.win ? 'hwin' : 'hlose'}">${h.win ? '승리' : '패배'}</span><span class="hopp">${h.oppName}${h.ghost ? ' (잔상)' : ''}</span><span class="hdmg">${h.dmg ? `-${h.dmg}` : `+${h.income}G`}</span></button></li>`).join('')}</ul>
    <div class="hist-detail" id="histDetail"></div>
  </div>`;
  openModal('전투 기록', body, 'hist-win');
  const renderDetail = () => {
    const h = items[curIdx];
    const m = DPS_METRICS.find((x) => x.key === curMetric) || DPS_METRICS[0];
    $('#histDetail').innerHTML = `
      <div class="hd-head"><b class="hres ${h.win ? 'hwin' : 'hlose'}">${h.win ? 'VICTORY' : 'DEFEAT'}</b><span>ROUND ${h.round} · vs ${h.oppName}${h.ghost ? ' (잔상)' : ''}</span>${h.rank ? `<em>${h.rank}위 / 생존 ${h.alive}명</em>` : ''}</div>
      <div class="hd-syn"><span>출전 시너지</span><b>${escapeHTML(h.synergies || '없음')}</b></div>
      <div class="dps-head"><span>유닛 기여도</span><div class="dps-tabs">${DPS_METRICS.map((t) => `<button type="button" class="dps-tab${t.key === m.key ? ' active' : ''}" data-hmetric="${t.key}">${t.label}</button>`).join('')}</div></div>
      <ul class="dps-list">${h.report?.length ? dpsListHTML(h.report, m.key, m.cls) : '<li class="hist-empty">기록된 유닛 없음</li>'}</ul>`;
    $('#histDetail').querySelectorAll('[data-hmetric]').forEach((btn) => {
      btn.onclick = () => { curMetric = btn.dataset.hmetric; renderDetail(); };
    });
  };
  $('#winBody').querySelectorAll('[data-hi]').forEach((btn) => {
    btn.onclick = () => {
      curIdx = +btn.dataset.hi;
      $('#winBody').querySelectorAll('[data-hi]').forEach((b) => b.classList.toggle('active', b === btn));
      renderDetail();
    };
  });
  renderDetail();
}

export function openHelp() {
  if (modalOpen()) { closeModal(); return; }
  openModal('게임 방법', `
    <h3>목표</h3><p>8인 PVP입니다(현재는 봇 7명). 체력 30에서 시작해 전투에서 지면 체력이 깎이고, 0이 되면 탈락합니다. 마지막까지 살아남아 <b>1위</b>를 노리세요. ${PC_MODE ? '우측 <b>실시간 순위표</b>에서 8명 전원을 한눈에 볼 수 있고, 학생을 클릭하면 우측에 상세 정보 창이 열립니다(✕ 또는 Esc로 닫기).' : '좌측 <b>실시간 순위표</b>는 남은 체력 기준입니다.'}</p>
    <h3>진행</h3><ul><li><b>준비 단계</b>: 제한 시간(30초, 첫 라운드 45초) 안에 학생을 구매·배치합니다.
    ${PC_MODE ? '봇은 이미 준비되어 있어 <b>준비 완료</b>를 누르면 바로 매칭이 시작됩니다. 전투 시작 시 남은 출전 자리는 대기석 왼쪽부터 채웁니다.' : '<b>준비 완료</b>를 누르고 모든 플레이어가 준비하면 즉시 다음으로 넘어갑니다.'} 시간이 끝나도 자동으로 넘어갑니다.</li>
    <li><b>매칭</b>: 약 5초간 상대를 찾고 VS 화면이 표시됩니다. 상대의 편성이 공개됩니다.</li>
    <li><b>전투 단계</b>: 매칭된 상대와 1:1 자동 전투가 진행됩니다(보드가 좌우 반전되어 상대 학생이 맞은편에 섭니다). 총을 쏘고, 마나가 차면 스킬을 사용합니다.</li>
    ${PC_MODE ? '<li><b>피버타임</b>은 전투 시간이 20초를 넘으면 시작됩니다. 양쪽의 기본 공격과 스킬 피해는 1.5배, 회복과 배리어는 0.5배가 됩니다.</li>' : ''}
    <li>같은 학생 <b>3명 = ★ 합성</b> (최대 ★3). 크레딧 10당 이자 +1 (최대 5).</li></ul>
    <h3>역할</h3><ul><li><b>탱커</b>: 샷건(사거리 1칸)·기관단총 등 전열. 높은 체력/방어로 피해를 받아냅니다.</li><li><b>딜러</b>: 돌격소총·기관총·저격총으로 화력 담당.</li><li><b>서포터</b>: 회복, 배리어, 버프. 뒷줄에 배치하세요.</li></ul>
    <h3>장비 · 시너지</h3><p>${PC_MODE ? '좌측 패널의 전환 버튼(단축키 <b>I</b>)으로 <b>시너지</b>와 <b>장비 보관함</b>을 오갈 수 있습니다. ' : ''}학원·역할 시너지는 서로 다른 학생 수로 단계가 오릅니다(<b>S</b>로 패널 접기).${PC_MODE ? ' 상점 카드는 클릭 또는 대기석으로 드래그해 구매할 수 있습니다.' : ''}</p>
    <h3>단축키</h3><div class="keys"><span><kbd>Space</kbd>준비 완료/확인</span><span><kbd>D</kbd>리롤</span><span><kbd>F</kbd>경험치</span><span><kbd>L</kbd>상점 잠금</span><span><kbd>1-5</kbd>상점 구매</span><span><kbd>E</kbd>선택 판매</span>${PC_MODE ? '<span><kbd>I</kbd>시너지·장비 전환</span><span><kbd>B</kbd>전투 기록</span><span><kbd>Tab</kbd>카드·대기석 이동</span>' : '<span><kbd>A</kbd>자동 배치</span><span><kbd>Q</kbd>배속</span><span><kbd>P</kbd>일시정지</span>'}<span><kbd>S</kbd>${PC_MODE ? '좌측 패널 접기' : '시너지 토글'}</span><span><kbd>R</kbd>조합표</span><span><kbd>H</kbd>도움말</span><span><kbd>M</kbd>음소거</span><span><kbd>Esc</kbd>닫기/정찰 종료</span></div>
    <p class="hint" style="margin-top:8px;color:var(--ink2);font-size:12px">학생·적의 능력치는 마우스를 올려 확인하고, 장비의 효과와 조합은 클릭해 확인할 수 있습니다.</p>`);
}

export function openOptions() {
  if (modalOpen()) { closeModal(); return; }
  const pcRows = PC_MODE ? `
    <div class="optrow"><span>화면 흔들림<br><small style="color:var(--ink2);font-weight:500">저격·폭발 시 보드 진동 효과</small></span><div class="seg"><button class="btn ${UI.shake ? 'active' : 'white'}" data-shake="1"><span>켜기</span></button><button class="btn ${!UI.shake ? 'active' : 'white'}" data-shake="0"><span>끄기</span></button></div></div>
    <div class="optrow"><span>모션 축소<br><small style="color:var(--ink2);font-weight:500">진입·순위 이동·반복 애니메이션 줄이기</small></span><div class="seg"><button class="btn ${!UI.reducedMotion ? 'active' : 'white'}" data-rm="0"><span>시스템</span></button><button class="btn ${UI.reducedMotion ? 'active' : 'white'}" data-rm="1"><span>항상 축소</span></button></div></div>
    <div class="optrow"><span>툴팁 표시 지연</span><div class="seg"><button class="btn ${UI.tipDelay === 0 ? 'active' : 'white'}" data-td="0"><span>즉시</span></button><button class="btn ${UI.tipDelay === 150 ? 'active' : 'white'}" data-td="150"><span>0.15초</span></button><button class="btn ${UI.tipDelay === 350 ? 'active' : 'white'}" data-td="350"><span>0.35초</span></button></div></div>
    <div class="optrow"><span>색약 보조 패턴<br><small style="color:var(--ink2);font-weight:500">상점 코스트 등급에 무늬와 테두리 강조</small></span><div class="seg"><button class="btn ${!UI.colorblind ? 'active' : 'white'}" data-cb="0"><span>끄기</span></button><button class="btn ${UI.colorblind ? 'active' : 'white'}" data-cb="1"><span>켜기</span></button></div></div>` : '';
  openModal('설정', `
    <div class="optrow"><span>이펙트 품질<br><small style="color:var(--ink2);font-weight:500">저사양: 발광/파티클/탄피 최소화, 해상도 하향</small></span><div class="seg"><button class="btn ${UI.quality === 'high' ? 'active' : 'white'}" data-q="high"><span>고품질</span></button><button class="btn ${UI.quality === 'low' ? 'active' : 'white'}" data-q="low"><span>저사양</span></button></div></div>
    ${pcRows}
    <div class="optrow"><span>효과음 볼륨</span><input type="range" id="volS" min="0" max="1" step="0.05" value="${UI.volS}"></div>
    <div class="optrow"><span>BGM 볼륨</span><input type="range" id="volM" min="0" max="1" step="0.05" value="${UI.volM}"></div>`);
  const body = $('#winBody');
  const markSeg = (sel, activeBtn) => body.querySelectorAll(sel).forEach((b) => { b.classList.toggle('active', b === activeBtn); b.classList.toggle('white', b !== activeBtn); });
  body.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => { setQuality(b.dataset.q); markSeg('[data-q]', b); toast(b.dataset.q === 'low' ? '저사양 모드 적용' : '고품질 모드 적용'); });
  body.querySelectorAll('[data-shake]').forEach((b) => b.onclick = () => { setShake(b.dataset.shake === '1'); markSeg('[data-shake]', b); toast(UI.shake ? '화면 흔들림 켬' : '화면 흔들림 끔'); });
  body.querySelectorAll('[data-rm]').forEach((b) => b.onclick = () => { setReducedMotion(b.dataset.rm === '1'); markSeg('[data-rm]', b); toast(UI.reducedMotion ? '모션 축소 적용' : '시스템 모션 설정 사용'); });
  body.querySelectorAll('[data-td]').forEach((b) => b.onclick = () => { setTipDelay(+b.dataset.td); markSeg('[data-td]', b); toast(`툴팁 지연 ${UI.tipDelay ? (UI.tipDelay / 1000) + '초' : '즉시'}`); });
  body.querySelectorAll('[data-cb]').forEach((b) => b.onclick = () => { setColorblind(b.dataset.cb === '1'); markSeg('[data-cb]', b); toast(UI.colorblind ? '색약 보조 패턴 켬' : '색약 보조 패턴 끔'); });
  $('#volS').oninput = (e) => { UI.volS = +e.target.value; setVolumes(UI.volS, UI.volM); };
  $('#volM').oninput = (e) => { UI.volM = +e.target.value; setVolumes(UI.volS, UI.volM); };
}
export function setShake(on) {
  UI.shake = Boolean(on);
  if (UI.renderer) UI.renderer.shakeEnabled = UI.shake;
  try { localStorage.setItem('bachess_shake', UI.shake ? '1' : '0'); } catch { /* ignore */ }
}
export function setReducedMotion(on) {
  UI.reducedMotion = Boolean(on);
  document.body.classList.toggle('reduced-motion', UI.reducedMotion);
  try { localStorage.setItem('bachess_reduced', UI.reducedMotion ? '1' : '0'); } catch { /* ignore */ }
}
export function setTipDelay(ms) {
  UI.tipDelay = Number.isFinite(ms) && ms >= 0 ? ms : 0;
  try { localStorage.setItem('bachess_tipdelay', String(UI.tipDelay)); } catch { /* ignore */ }
}
export function setColorblind(on) {
  UI.colorblind = Boolean(on);
  document.body.classList.toggle('cb-mode', UI.colorblind);
  try { localStorage.setItem('bachess_cb', UI.colorblind ? '1' : '0'); } catch { /* ignore */ }
}
export function loadPcPrefs() {
  if (!PC_MODE) return;
  try {
    const sh = localStorage.getItem('bachess_shake');
    setShake(sh === null ? true : sh === '1');
    setReducedMotion(localStorage.getItem('bachess_reduced') === '1');
    const td = localStorage.getItem('bachess_tipdelay');
    setTipDelay(td !== null ? +td : 0);
    setColorblind(localStorage.getItem('bachess_cb') === '1');
  } catch { /* ignore */ }
}
export function setQuality(q) {
  UI.quality = q;
  UI.renderer.setQuality(q);
  document.body.classList.toggle('lowfx', q === 'low');
  try { localStorage.setItem('bachess_q', q); } catch { /* ignore */ }
}

// ---------- 토글 ----------
function updateLeftPanelHeader() {
  if (!PC_MODE) return;
  const isInv = UI.leftTab === 'inv';
  const titleEl = $('#leftPanelTitle');
  if (titleEl) titleEl.textContent = isInv ? '장비 보관함' : '시너지';
  $('#teamCount')?.classList.toggle('hidden', isInv);
  $('#invcount')?.classList.toggle('hidden', !isInv);
  const badge = $('#tabInvBadge');
  if (badge) {
    badge.textContent = `${G.inv.length}/10`;
    badge.classList.toggle('has-items', G.inv.length > 0);
  }
}
export function setLeftTab(tab) {
  if (!PC_MODE) return;
  const next = tab === 'inv' ? 'inv' : 'syn';
  if (UI.synCollapsed) {
    UI.synCollapsed = false;
    stage?.classList.remove('syn-collapsed');
    renderCtrl();
  }
  UI.leftTab = next;
  const isInv = next === 'inv';
  $('#synView')?.classList.toggle('hidden', isInv);
  $('#invView')?.classList.toggle('hidden', !isInv);
  $('#synPanel')?.classList.toggle('mode-inv', isInv);
  $('#btnTabSyn')?.classList.toggle('active', !isInv);
  $('#btnTabSyn')?.setAttribute('aria-selected', String(!isInv));
  $('#btnTabInv')?.classList.toggle('active', isInv);
  $('#btnTabInv')?.setAttribute('aria-selected', String(isInv));
  updateLeftPanelHeader();
  hideTip();
}
export function toggleLeftTab() {
  if (!PC_MODE) return;
  setLeftTab(UI.leftTab === 'syn' ? 'inv' : 'syn');
  sfx('click');
}
export function toggleSyn() { UI.synCollapsed = !UI.synCollapsed; stage.classList.toggle('syn-collapsed', UI.synCollapsed); renderCtrl(); hideTip(); }
export function toggleMute() { setMuted(!isMuted()); renderCtrl(); toast(isMuted() ? '소리 끔' : '소리 켬'); }

// ---------- 선택 ----------
export function select(uid) { UI.sel = uid; renderBench(); renderRight(); if (UI.renderer) UI.renderer.selectedUid = uid; }
export function sellSelected() {
  const s = selectedUnit();
  if (!s) return;
  if (S.sell(s.loc)) UI.sel = null;
  renderAll();
}

// ---------- 드래그 & 이벤트 ----------
function slotFromPoint(e) {
  const el = document.elementFromPoint(e.clientX, e.clientY);
  return el;
}
function dropTargetUnit(e) {
  // 아이템을 놓을 학생 찾기 → loc
  const el = slotFromPoint(e);
  const bs = el && el.closest('[data-bslot]');
  if (bs && G.bench[+bs.dataset.bslot]) return { where: 'bench', idx: +bs.dataset.bslot };
  const bp = boardPt(e);
  if (bp.inside && UI.renderer) {
    const u = UI.renderer.unitAt(bp.screenX, bp.screenY, 0);
    if (u) { const l = S.locOfUid(u.uid); if (l) return l; }
  }
  const eqd = el && el.closest('[data-eqdrop]');
  if (eqd) { const l = S.locOfUid(+eqd.dataset.eqdrop); if (l) return l; }
  return null;
}

function startDrag(kind, src, imgSrc, e) {
  drag = { kind, src, imgSrc, sx: e.clientX, sy: e.clientY, moved: false };
}
function updateDrag(e) {
  if (!drag) return;
  const thresh = drag.kind === 'shop' ? 8 : 5;
  if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > thresh) {
    drag.moved = true;
    const gh = $('#ghost'); gh.innerHTML = `<img src="${drag.imgSrc}">`; gh.classList.remove('hidden');
    if (drag.kind === 'unit') $('#shopRow').classList.add('sellmode');
    else if (drag.kind === 'shop') {
      $('#benchRow').classList.add('buy-drop');
      document.querySelector(`[data-shop="${drag.src.idx}"]`)?.classList.add('dragging');
    }
    hideTip();
  }
  if (!drag.moved) return;
  const p = stagePt(e);
  const gh = $('#ghost'); gh.style.left = p.x + 'px'; gh.style.top = p.y + 'px';
  // 하이라이트
  const r = UI.renderer;
  r.hlCell = null;
  document.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop'));
  if (drag.kind === 'shop') {
    const bs = slotFromPoint(e)?.closest('[data-bslot]');
    if (bs) bs.classList.add('drop');
  } else if (drag.kind === 'unit') {
    const bp = boardPt(e);
    if (bp.inside) {
      const { col, row, onFloor, own } = boardCell(bp);
      if (onFloor) r.hlCell = { col, row, ok: own && G.phase === 'prep' };
    } else {
      const bs = slotFromPoint(e)?.closest('[data-bslot]');
      if (bs) bs.classList.add('drop');
    }
  } else {
    const loc = dropTargetUnit(e);
    if (loc) {
      if (loc.where === 'bench') document.querySelector(`[data-bslot="${loc.idx}"]`)?.classList.add('drop');
      else { const u = S.getUnit(loc); r.selectedUid = u.uid; }
    } else r.selectedUid = UI.sel;
    const eqd = slotFromPoint(e)?.closest('[data-eqdrop]');
    if (eqd) eqd.classList.add('drop');
    const isl = slotFromPoint(e)?.closest('[data-inv]');
    if (isl && +isl.dataset.inv !== drag.src.idx) isl.classList.add('drop');
  }
}
function endDrag(e) {
  if (!drag) return;
  const d = drag; drag = null;
  const r = UI.renderer;
  r.hlCell = null; r.selectedUid = UI.sel;
  $('#ghost').classList.add('hidden'); $('#shopRow').classList.remove('sellmode');
  $('#benchRow').classList.remove('buy-drop');
  document.querySelectorAll('.drop, .dragging').forEach((x) => x.classList.remove('drop', 'dragging'));
  if (d.kind === 'shop') {
    if (!d.moved) {
      if (S.canShop()) { S.buy(d.src.idx); renderAll(); }
      hideTip();
      return;
    }
    const el = slotFromPoint(e);
    if (el && el.closest('#benchRow') && S.canShop()) { S.buy(d.src.idx); renderAll(); }
    return;
  }
  if (d.moved && d.kind === 'item') {
    suppressEquipmentClick = true;
    setTimeout(() => { suppressEquipmentClick = false; }, 0);
  }
  if (!d.moved) {
    // 클릭
    if (d.kind === 'unit') { const u = S.getUnit(d.src); if (u) select(u.uid); }
    return;
  }
  if (G.phase !== 'prep' && !(S.isLive() && d.kind === 'unit')) return;
  if (d.kind === 'unit') {
    const el = slotFromPoint(e);
    const bp = boardPt(e);
    let to = null;
    if (bp.inside) {
      if (PC_MODE && UI.scoutId != null) { toast('정찰 중에는 배치할 수 없습니다. [내 전장으로]를 눌러 돌아가세요.', 'warn'); return; }
      const { col, row, own } = boardCell(bp);
      if (own) to = { where: 'board', idx: (row - SIDE_ROWS) * COLS + col };
    } else {
      const bs = el && el.closest('[data-bslot]');
      if (bs) to = { where: 'bench', idx: +bs.dataset.bslot };
      else if (el && el.closest('#shopRow')) { const u = S.getUnit(d.src); if (u && UI.sel === u.uid) UI.sel = null; S.sell(d.src); renderAll(); return; }
    }
    if (to) { const u = S.getUnit(d.src); if (S.move(d.src, to) && u) UI.sel = u.uid; renderAll(); }
  } else {
    const el = slotFromPoint(e);
    const isl = el && el.closest('[data-inv]');
    if (isl && +isl.dataset.inv !== d.src.idx) { S.combineInv(d.src.idx, +isl.dataset.inv); renderAll(); return; }
    const loc = dropTargetUnit(e);
    if (loc) { S.equip(d.src.idx, loc); renderAll(); }
  }
}

export function initUI(renderer, hooks) {
  UI.renderer = renderer; UI.hooks = hooks;
  stage = $('#stage'); tip = $('#tip');
  const board = $('#board');

  // 툴팁 (위임 + PC 툴팁 지연 & 키보드 포커스)
  stage.addEventListener('mouseover', (e) => {
    if (drag && drag.moved) return;
    const t = e.target.closest('[data-tip]');
    if (!t || isEquipmentTip(t.dataset.tip)) return;
    const key = t.dataset.tip;
    const p = stagePt(e);
    scheduleTip(key, p.x, p.y, false);
  });
  stage.addEventListener('mousemove', (e) => {
    if (drag && drag.moved) return;
    if (!tip.classList.contains('hidden') && hoverTipKey) { const p = stagePt(e); showTip(tip.innerHTML, p.x, p.y); }
  });
  stage.addEventListener('mouseout', (e) => {
    const t = e.target.closest('[data-tip]');
    if (t && !isEquipmentTip(t.dataset.tip) && !t.contains(e.relatedTarget)) hideTip();
  });
  if (PC_MODE) {
    stage.addEventListener('focusin', (e) => {
      if (drag && drag.moved) return;
      const t = e.target.closest('[data-tip]');
      if (!t || isEquipmentTip(t.dataset.tip) || !t.matches(':focus-visible')) return;
      const r = t.getBoundingClientRect();
      const sr = stage.getBoundingClientRect();
      const x = ((r.left + r.width / 2) - sr.left) / UI.scale;
      const y = (r.bottom - sr.top) / UI.scale;
      scheduleTip(t.dataset.tip, x, y, true);
    });
    stage.addEventListener('focusout', (e) => {
      const t = e.target.closest('[data-tip]');
      if (t && !isEquipmentTip(t.dataset.tip) && !t.contains(e.relatedTarget)) hideTip();
    });
    stage.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const t = e.target;
      if (!t || t === document.body) return;
      const equipment = t.closest('[data-tip]');
      if (equipment && isEquipmentTip(equipment.dataset.tip)) {
        e.preventDefault(); e.stopPropagation();
        openEquipment(equipment.dataset.tip);
        return;
      }
      const shop = t.closest('[data-shop]');
      if (shop && !shop.classList.contains('sold')) {
        e.preventDefault(); e.stopPropagation();
        if (S.canShop()) { S.buy(+shop.dataset.shop); renderAll(); }
        hideTip();
        return;
      }
      const b = t.closest('[data-bench]');
      if (b) {
        e.preventDefault(); e.stopPropagation();
        const u = G.bench[+b.dataset.bench];
        if (u) select(u.uid);
        return;
      }
      const lbRow = t.closest('#lbList li[data-pid]');
      if (lbRow && G.mode === 'pvp' && G.phase === 'prep') {
        e.preventDefault(); e.stopPropagation();
        const pid = +lbRow.dataset.pid;
        setScout(pid === 0 || pid === UI.scoutId ? null : pid);
        sfx('click'); hideTip();
      }
    });
  }

  // 보드 호버
  board.addEventListener('mousemove', (e) => {
    if (drag && drag.moved) return;
    const bp = boardPt(e);
    const u = renderer.unitAt(bp.screenX, bp.screenY);
    renderer.drawRange = u && G.phase === 'prep' ? u : null;
    if (u) {
      const p = stagePt(e);
      const html = !u.def.isEnemy ? unitTipHTML(u.def, u.star, u.items, u) : unitTipHTML(u.def, 1, [], u);
      hoverTipKey = 'board'; showTip(html, p.x, p.y);
    } else if (hoverTipKey === 'board') hideTip();
  });
  board.addEventListener('mouseleave', () => { renderer.drawRange = null; if (hoverTipKey === 'board') hideTip(); });

  // 클릭 & 드래그 시작
  stage.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !$('#title').classList.contains('hidden')) return;
    const t = e.target;
    if (PC_MODE) {
      const lbRow = t.closest('#lbList li[data-pid]');
      if (lbRow && G.mode === 'pvp' && G.phase === 'prep') {
        const pid = +lbRow.dataset.pid;
        setScout(pid === 0 || pid === UI.scoutId ? null : pid);
        sfx('click');
        hideTip();
        return;
      }
    }
    const shop = t.closest('[data-shop]');
    if (shop) {
      const i = +shop.dataset.shop;
      if (PC_MODE) {
        const key = G.shop[i];
        if (key && S.canShop()) startDrag('shop', { idx: i }, portraitURL(UNIT_BY_KEY[key], 72), e);
        return;
      }
      if (S.canShop()) { S.buy(i); renderAll(); }
      hideTip();
      return;
    }
    const eq = t.closest('[data-eq]');
    if (eq) return;
    const prep = G.phase === 'prep';
    const live = S.isLive();
    if (!prep && !live) {
      // 결과/종료 화면: 학생 선택만 허용
      const b = t.closest('[data-bench]');
      if (b && G.bench[+b.dataset.bench]) select(G.bench[+b.dataset.bench].uid);
      return;
    }
    const b = t.closest('[data-bench]');
    // 벤치: 준비/매칭/전투 모두 선택·판매 가능 (드래그 시작)
    if (b) { const i = +b.dataset.bench; const u = G.bench[i]; if (u) startDrag('unit', { where: 'bench', idx: i }, portraitURL(S.defOf(u), 72), e); return; }
    const inv = t.closest('[data-inv]');
    if (inv) { if (prep) { const i = +inv.dataset.inv; startDrag('item', { idx: i }, itemURL(G.inv[i], 56), e); } return; }
    if (t === board) {
      if (PC_MODE && UI.scoutId != null) return;
      const bp = boardPt(e);
      const u = renderer.unitAt(bp.screenX, bp.screenY, 0);
      if (u && !u.def.isEnemy) {
        const l = S.locOfUid(u.uid);
        // 매칭/전투 중 보드 유닛은 정보 확인만 가능 (이동·판매 불가)
        if (l) { if (prep) startDrag('unit', l, portraitURL(u.def, 72), e); else select(u.uid); }
      } else { UI.sel = null; renderBench(); renderRight(); renderer.selectedUid = null; }
    }
  });
  window.addEventListener('pointermove', updateDrag);
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('blur', () => {
    if (PC_MODE && renderer.synergyHighlights) hideTip();
    if (drag) {
      drag = null; $('#ghost').classList.add('hidden');
      $('#shopRow').classList.remove('sellmode'); $('#benchRow').classList.remove('buy-drop');
      document.querySelectorAll('.drop, .dragging').forEach((x) => x.classList.remove('drop', 'dragging'));
      renderer.hlCell = null;
    }
  });

  // 버튼
  $('#btnReroll').onclick = () => { S.reroll(); renderAll(); };
  $('#btnXp').onclick = () => { S.buyXp(); renderAll(); };
  $('#btnLock').onclick = () => { S.toggleLock(); };
  $('#btnSyn').onclick = toggleSyn;
  $('#btnRecipe').onclick = openRecipe;
  $('#btnHelp').onclick = openHelp;
  $('#btnMute').onclick = toggleMute;
  $('#btnOpt').onclick = openOptions;
  const subControls = $('.subctl');
  if (PC_MODE) {
    const disc = $('#title .disc');
    if (disc) disc.textContent = "비공식 팬메이드 작품입니다. 'Blue Archive'는 NEXON Games / Yostar의 상표이며, 이 프로젝트는 원작의 UI 분위기를 참고한 비영리 팬 창작물입니다. PC판 캐릭터 그래픽은 20종 툰 아트워크와 코드로 그린 일러스트를 사용합니다.";
    const histBtn = $('#btnHistory');
    if (histBtn) { histBtn.classList.remove('hidden'); histBtn.onclick = openHistory; }
    const scoutBack = $('#btnScoutBack');
    if (scoutBack) scoutBack.onclick = () => { setScout(null); sfx('click'); };
    const prev = $('#synPrev'), next = $('#synNext');
    prev.onclick = () => changeSynergyPage(-1, prev, next);
    next.onclick = () => changeSynergyPage(1, next, prev);
    $('#synPager').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
    });
    subControls.remove();
    $('#shopOdds').classList.remove('hidden');
    // PC 패널 배치 재구성: '이번 상대' 제거, 실시간 순위를 우측 상단으로 이동, 장비 보관함을 좌측 공유 창으로 이동
    document.querySelector('.enemybox')?.remove();
    const rightPanel = $('#rightPanel');
    const lbPanel = $('#lbPanel');
    const unitBox = $('#unitBox');
    if (rightPanel && lbPanel && unitBox) rightPanel.insertBefore(lbPanel, unitBox);
    const synHeader = $('#synPanel .ph');
    const invCount = $('#invcount');
    const teamCount = $('#teamCount');
    if (synHeader && invCount) {
      invCount.classList.add('hidden');
      if (teamCount) teamCount.after(invCount);
      else synHeader.appendChild(invCount);
    }
    const invGrid = $('#invGrid');
    const invView = $('#invView');
    if (invGrid && invView) {
      invView.appendChild(invGrid);
      invView.insertAdjacentHTML('beforeend', `<div class="inv-foot"><button type="button" class="btn white inv-recipe-btn" id="btnInvRecipe"><span>장비 조합표</span><kbd>R</kbd></button></div>`);
      $('#btnInvRecipe').onclick = openRecipe;
    }
    document.querySelector('.invbox')?.remove();
    const leftTabs = $('#leftPanelTabs');
    if (leftTabs) {
      leftTabs.classList.remove('hidden');
      leftTabs.querySelectorAll('[data-left-tab]').forEach((btn) => {
        btn.onclick = () => {
          if (UI.leftTab !== btn.dataset.leftTab || UI.synCollapsed) {
            setLeftTab(btn.dataset.leftTab);
            sfx('click');
          }
        };
      });
    }
    setLeftTab('syn');
  } else {
    subControls.classList.remove('hidden');
    const speedButton = $('#btnSpeed');
    speedButton.classList.remove('hidden');
    speedButton.onclick = hooks.cycleSpeed;
    $('#btnAuto').onclick = () => { S.autoArrange(); };
    $('#btnPause').onclick = () => hooks.togglePause();
  }
  $('#btnStart').onclick = () => hooks.primary();
  stage.addEventListener('click', (e) => {
    const equipment = e.target.closest('[data-tip]');
    if (equipment && isEquipmentTip(equipment.dataset.tip)) {
      if (!suppressEquipmentClick) openEquipment(equipment.dataset.tip);
      return;
    }
    if (e.target.closest('#btnSell')) { sellSelected(); hideTip(); }
    else if (PC_MODE && e.target.closest('#btnUnitClose')) { select(null); sfx('click'); hideTip(); }
  });
  $('#modal').addEventListener('pointerdown', (e) => { if (e.target.id === 'modal') closeModal(); });

  S.on((type, data) => {
    if (type === 'change') renderAll();
    else if (type === 'lb') { renderLb(); renderEnemy(); }
    else if (type === 'toast') toast(data.msg, data.kind);
    else if (type === 'sfx') sfx(data);
    else if (type === 'merge') { toast(`${data.name} ${stars(data.star)} 합성 완료!`, 'good'); }
  });
}
