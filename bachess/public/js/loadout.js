const number = (label, max, suffix = '', scale = 1) => ({ label, min: 0, max, suffix, scale });
const percent = (label, max) => number(label, max, '%', 100);

export const BONUS_FIELDS = {
  hp: number('체력', 10000), hpPct: percent('체력 배율', 3), atkPct: percent('공격력', 5),
  asPct: percent('공격 속도', 3), def: percent('방어력', 0.75), range: number('사거리', 8, '칸'),
  crit: percent('치명타 확률', 1), critDmg: percent('치명타 피해', 3),
  shield0: number('전투 시작 보호막', 10000), regen: percent('초당 최대 체력 회복', 0.25),
  mana0: number('시작 마나', 200), manaGain: percent('마나 획득', 3), hitMana: percent('피격 마나 획득', 3),
  steal: percent('생명력 흡수', 1), pen: percent('방어 관통', 1), skillAmp: percent('스킬 위력', 3),
};

export const ITEM_GLYPHS = { mag: '탄창', barrel: '총열', vest: '조끼', plate: '방패', cell: '에너지 셀' };

export function bonusText(stats) {
  return Object.entries(stats).map(([key, value]) => {
    const { label, scale, suffix } = BONUS_FIELDS[key];
    return `${label} +${Number((value * scale).toFixed(2))}${suffix}`;
  }).join(' · ');
}

export function synergyMatches(synergy, unit) {
  if (Array.isArray(unit.extraSynergies) && unit.extraSynergies.includes(synergy.key)) return true;
  return synergy.kind === 'students' ? synergy.members.includes(unit.key) : unit[synergy.kind] === synergy.group;
}

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}
function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function validKey(key) {
  return /^[a-z][a-z0-9_-]{0,31}$/.test(key) && !Object.hasOwn(Object.prototype, key);
}
function label(value, name, max, optional = false) {
  requireValue(typeof value === 'string' && value.trim().length <= max && (optional || value.trim().length > 0),
    `${name}은(는) ${optional ? '0' : '1'}~${max}자로 입력하세요.`);
  return value.trim();
}
function color(value) {
  requireValue(typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value), '색상을 선택하세요.');
  return value;
}
function bonuses(stats) {
  requireValue(record(stats) && Object.keys(stats).length > 0, '효과를 한 개 이상 추가하세요.');
  return Object.fromEntries(Object.entries(stats).map(([key, value]) => {
    const field = Object.hasOwn(BONUS_FIELDS, key) && BONUS_FIELDS[key];
    requireValue(field && Number.isFinite(value) && value > field.min && value <= field.max,
      field ? `${field.label} 효과는 0보다 크고 ${field.max * field.scale}${field.suffix} 이하여야 합니다.` : '지원하지 않는 효과입니다.');
    return [key, value];
  }));
}

function checkedItem(key, input, previous) {
  const { type } = input;
  requireValue(['component', 'recipe', 'reward'].includes(type), '장비 유형을 선택하세요.');
  requireValue(!previous || previous.type === type, '기존 장비의 유형은 고정됩니다.');
  const stats = bonuses(input.stats);
  const base = { key, type, name: label(input.name, '장비 이름', 40), desc: bonusText(stats), stats };
  if (type === 'recipe') {
    requireValue(Array.isArray(input.parts) && input.parts.length === 2 && input.parts.every((part) => typeof part === 'string'),
      '조합할 기본 장비 두 개를 선택하세요.');
    return { ...base, tier: 2, parts: input.parts.slice() };
  }
  requireValue(Object.hasOwn(ITEM_GLYPHS, input.glyph), '아이콘을 선택하세요.');
  return { ...base, tier: type === 'component' ? 1 : 2, color: color(input.color), glyph: input.glyph };
}

function checkedSynergy(key, input, schools, roles, units, maxLevel) {
  const { kind, group, members, teamWide, tiers } = input;
  requireValue(['school', 'role', 'students'].includes(kind), '시너지 집계 대상을 선택하세요.');
  let target;
  if (kind === 'students') {
    const available = new Set(units.map((unit) => unit.key));
    requireValue(Array.isArray(members) && members.length > 0 && new Set(members).size === members.length
      && members.every((member) => available.has(member)), '시너지 학생을 목록에서 선택하세요.');
    target = { members: members.slice() };
  } else {
    const groups = kind === 'school' ? schools : roles;
    requireValue(typeof group === 'string' && Object.hasOwn(groups, group), '학교 또는 역할을 선택하세요.');
    target = { group };
  }
  requireValue(typeof teamWide === 'boolean', '효과 적용 대상을 선택하세요.');
  requireValue(Array.isArray(tiers) && tiers.length >= 1 && tiers.length <= 4, '발동 단계를 1~4개 설정하세요.');
  const cap = kind === 'students' ? Math.min(members.length, maxLevel) : maxLevel;
  const selected = tiers.map((tier, i) => {
    requireValue(record(tier) && Number.isInteger(tier.count) && tier.count >= 1 && tier.count <= cap
      && (!i || tier.count > tiers[i - 1].count), `발동 인원은 1~${cap}명 사이에서 단계마다 늘어나야 합니다.`);
    const stats = bonuses(tier.stats);
    return { count: tier.count, stats, text: bonusText(stats) };
  });
  return {
    key, kind, ...target, teamWide, name: label(input.name, '시너지 이름', 40),
    desc: label(input.desc ?? '', '설명', 120, true), color: color(input.color),
    tiers: selected.map(({ count }) => count),
    effects: selected.map(({ stats, text }) => ({ stats, text })),
  };
}

export function buildLoadout({ items, synergies }, edits, schools, roles, units, maxLevel) {
  requireValue(record(edits) && record(edits.items) && record(edits.synergies), '장비·시너지 설정 형식이 올바르지 않습니다.');
  items = { ...items };
  synergies = { ...synergies };
  for (const [key, input] of Object.entries(edits.items)) {
    requireValue(validKey(key) && (input === null || record(input)), '장비 ID 또는 설정이 올바르지 않습니다.');
    if (input === null) delete items[key];
    else items[key] = checkedItem(key, input, items[key]);
  }
  for (const [key, input] of Object.entries(edits.synergies)) {
    requireValue(validKey(key) && (input === null || record(input)), '시너지 ID 또는 설정이 올바르지 않습니다.');
    if (input === null) delete synergies[key];
    else synergies[key] = checkedSynergy(key, input, schools, roles, units, maxLevel);
  }
  const components = Object.fromEntries(Object.entries(items).filter(([, item]) => item.type === 'component'));
  const recipes = Object.create(null);
  const rewards = Object.keys(components);
  for (const [key, item] of Object.entries(items)) {
    if (item.type === 'reward') rewards.push(key);
    if (item.type !== 'recipe') continue;
    const [a, b] = item.parts;
    requireValue(Object.hasOwn(components, a) && Object.hasOwn(components, b), `${item.name}의 재료는 기본 장비여야 합니다.`);
    requireValue(!recipes[a + '+' + b], `${item.name}의 재료 조합은 이미 사용 중입니다.`);
    const entry = { ...item, color: components[a].color, color2: components[b].color };
    items[key] = recipes[a + '+' + b] = recipes[b + '+' + a] = entry;
  }
  return { items, components, recipes, synergies, rewards };
}
