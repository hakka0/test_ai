// Shared by the game, the standalone editor, and its save endpoint.
const number = (label, initial, min, max, step = 0.1) => ({ label, initial, min, max, step });
const choice = (label, initial, options) => ({ label, initial, options });
const optional = (field) => ({ ...field, optional: true });
const unitScope = { enemy: '적', ally: '아군 (자신 포함)', otherAlly: '다른 아군', all: '양 팀', self: '자신' };
const radius = number('반경 (칸)', 2, 0.1, 12);
const duration = number('지속 시간 (초)', 3, 0.1, 30);
const count = number('최소 인원', 3, 1, 18, 1);
const hp = number('체력 비율 이하 (%)', 30, 1, 100, 1);
const countArea = {
  count, radius,
  center: choice('집계 중심', 'target', { self: '시전자', target: '첫 단계의 중심 유닛' }),
};

export const RULE_EVENTS = {
  manaFull: '마나 충전 완료', battleStart: '전투 시작', afterAttack: '기본 공격 직후',
  onDamaged: '피격 직후 (배리어 포함)', onKill: '적 처치 직후', interval: '일정 시간마다',
};

export const RULE_FIELDS = {
  trigger: choice('발동 계기', 'manaFull', RULE_EVENTS),
  display: optional(choice('발동 표시', 'cast', { cast: '스킬 사용 표시', passive: '조용히 적용' })),
  match: choice('조건 결합', 'all', { all: '모두 만족 (AND)', any: '하나 이상 만족 (OR)' }),
  cooldown: number('재사용 대기 시간 (초)', 1, 0, 60),
  limit: number('전투당 발동 횟수 (0 = 제한 없음)', 0, 0, 100, 1),
  manaCost: number('소모 마나', 0, 0, 1000, 1),
  fullManaCost: optional(number('충전 발동 마나 (0 = 최대 마나)', 0, 0, 1000, 1)),
  interval: number('발동 간격 (초)', 3, 0.1, 60),
};

export const CONDITIONS = {
  selfHp: { label: '내 체력 비율', fields: { percent: hp } },
  targetHp: { label: '첫 단계 중심 유닛의 체력 비율', fields: { percent: hp } },
  enemyCount: { label: '범위 내 적 수', fields: countArea },
  areaTargets: { label: '첫 단계의 유효 대상 수', fields: { count: number('최소 대상 수', 1, 1, 18, 1) } },
  allyStudent: { label: '특정 학생과 함께 편성', fields: { studentId: number('학생 출처 ID', 10000, 1, 1000000, 1) } },
  allyCount: { label: '범위 내 아군 수 (자신 포함)', fields: countArea },
  elapsed: { label: '전투 경과 시간', fields: { seconds: number('최소 경과 시간 (초)', 5, 0, 75) } },
  mana: { label: '현재 마나', fields: { amount: number('최소 마나', 30, 0, 1000, 1) } },
  charges: { label: '시전자가 쌓은 충전', fields: { count: number('최소 충전', 2, 1, 30, 1) } },
  allySchool: { label: '같은 소속으로 출전한 학생 수', fields: { count } },
  devicesBelow: { label: '내가 소환한 장치 수가 기준 미만', fields: { count } },
  roll: { label: '이번 발동의 무작위 결과', fields: {
    from: number('최솟값 (%)', 0, 0, 100, 1), to: number('최댓값 (%)', 33, 0, 100, 1),
  } },
};

export const TARGET_FIELDS = {
  anchor: choice('중심 유닛', 'nearestEnemy', {
    self: '시전자', currentEnemy: '현재 공격 대상', nearestEnemy: '가장 가까운 적', strongestAlly: '공격력이 가장 높은 다른 아군',
    lowestAlly: '체력 비율이 가장 낮은 아군 (자신 포함)', lowestOtherAlly: '체력 비율이 가장 낮은 다른 아군',
    previousArea: '직전 단계와 같은 위치', eventUnit: '공격 대상·공격자·처치 대상',
  }),
  search: number('중심 유닛 탐색 거리 (칸)', 5, 0.1, 16),
  team: choice('효과를 받는 대상', 'enemy', unitScope),
  shape: choice('판정 모양', 'single', {
    single: '중심 유닛 1명', circle: '원형', line: '전방 직선', cone: '전방 부채꼴',
    cross: '십자', cluster: '겹치는 원형', chain: '연쇄 대상',
  }),
  radius,
  length: number('길이 (칸)', 4, 0.1, 16),
  width: number('폭 (칸)', 1.5, 0.1, 12),
  angle: number('열림각 (°)', 90, 10, 180, 1),
  limit: number('대상 수 제한 (0 = 범위 내 전체)', 0, 0, 18, 1),
  count: optional(number('겹치는 원형 수', 3, 1, 7, 1)),
};

export const STEP_FIELDS = { delay: number('효과 적용까지 대기 (초)', 0, 0, 10) };

const amount = number('고정량', 50, 0, 100000);
const attack = number('공격력 배율', 1, 0, 100);
const percent = number('대상 최대 체력 비율 (%)', 20, 0, 100, 1);
const chance = optional(number('적용 확률 (%)', 100, 0, 100));
const stat = choice('대상 능력치', 'attack', {
  attack: '공격력', speed: '공격 속도', defense: '방어력', range: '공격 사거리', pierce: '방어 관통',
  walk: '이동 속도', crit: '치명타 확률', critDamage: '치명타 피해', skill: '스킬 위력', hurt: '받는 피해',
  dodge: '회피', accuracy: '명중', healTaken: '받는 회복', manaRate: '마나 획득',
});
const adjustment = number('증감 (%)', 20, -80, 200, 1);
const pulses = number('발동 간격 (초)', 1, 0.1, 10);

const legacyStatusStats = {
  mysticDamage: ['attack', 1], sonicDamage: ['attack', 1], poisonTaken: ['defense', -1], chillRate: ['speed', -1],
};

export function normalizeLegacyRuleEffect(effect) {
  if ((effect?.kind !== 'adjust' && effect?.kind !== 'aura') || !Object.hasOwn(legacyStatusStats, effect.stat)) return effect;
  const [nextStat, direction] = legacyStatusStats[effect.stat];
  const percent = Math.min(adjustment.max, Math.max(adjustment.min, effect.percent * direction));
  return { ...effect, stat: nextStat, percent };
}

export const EFFECTS = {
  damage: { label: '피해', fields: {
    amount, attack, chance,
    critical: optional(choice('치명타', 'none', { none: '발생하지 않음', always: '확정' })),
    falloff: optional(number('관통할 때마다 피해 감소 (%p)', 0, 0, 100)),
    pierce: optional(number('대상 방어율 무시 (%)', 0, 0, 100, 1)),
    skipFirst: optional(choice('직선 첫 대상', 'no', { no: '포함', yes: '제외' })),
    size: optional(choice('대상 크기', 'any', { any: '전체', large: '대형', medium: '중형', small: '소형' })),
  } },
  healthDamage: { label: '대상 체력 비례 피해', fields: {
    attack, high: number('대상 체력이 가득할 때 위력 배율', 2, 1, 5),
  } },
  heal: { label: '회복', fields: { amount, percent, edgeBonus: optional(number('연쇄의 첫·마지막 대상 추가 회복', 0, 0, 10000, 1)) } },
  shield: { label: '보호막', fields: {
    amount, percent, duration, refund: optional(number('만료 시 남은 보호막의 체력 전환율 (%)', 0, 0, 100, 1)),
    recharge: optional(number('다른 보호막으로 보충되는 양 (0 = 보충 없음)', 0, 0, 10000, 1)),
    defense: optional(number('보호막 유지 중 방어력 증가 (%)', 0, 0, 200, 1)),
  } },
  buff: { label: '공격력·공격 속도 강화', fields: {
    attack: number('공격력 증가 (%)', 20, 0, 500, 1),
    speed: number('공격 속도 증가 (%)', 20, 0, 500, 1), duration,
  } },
  taunt: { label: '도발 부여', fields: { duration } },
  stun: { label: '행동 방해', fields: { duration } },
  control: { label: '상태 이상', fields: {
    mode: choice('상태 이상', 'stun', { stun: '기절', provoke: '도발', fear: '공포', confusion: '혼란' }),
    duration, chance,
  } },
  focus: { label: '아군 집중 공격 지시', fields: { duration } },
  cleanse: { label: '해로운 효과 제거', fields: {} },
  periodic: { label: '지속 피해·회복', fields: {
    mode: choice('주기 효과', 'damage', { damage: '피해', heal: '회복', missingHeal: '잃은 체력 비례 회복' }),
    scope: choice('주기 판정', 'unit', { unit: '처음 맞힌 대상', area: '고정된 범위', follow: '이동하는 시전자 중심 범위' }),
    amount, attack, percent, interval: pulses, duration,
  } },
  aura: { label: '범위 안에서만 능력치 증감', fields: { stat, percent: adjustment, duration } },
  healOnHit: { label: '피격 회복', fields: { amount, duration } },
  strain: { label: '자기 체력 소모', fields: {
    percent,
    basis: choice('체력 기준', 'current', { current: '현재 체력', max: '최대 체력' }),
  } },
  manaDiscount: { label: '다음 EX 마나 비용 감소', fields: {
    percent, count: number('적용될 EX 사용 횟수', 1, 1, 5, 1),
  } },
  reload: { label: '즉시 다음 기본 공격 준비', fields: {} },
  attackForm: { label: '기본 공격 형태 변경', fields: {
    attack, duration,
    hits: number('기본 공격당 명중 수 (0 = 기본값)', 0, 0, 12, 1),
    angle: number('기본 공격 부채꼴 각도 (0 = 단일)', 0, 0, 180, 1),
    critical: optional(choice('치명타', 'normal', { normal: '기본 확률', always: '확정' })),
  } },
  charge: { label: '시전자 충전 증감', fields: {
    amount: number('충전 증감량', 1, -30, 30, 1), cap: number('충전 상한', 3, 1, 30, 1),
  } },
  mark: { label: '피해 표식', fields: {
    mode: choice('표식 방식', 'stored', { stored: '피해를 모아 폭발', extra: '아군 명중마다 추가 피해' }),
    percent: number('모으는 피해 비율 (%)', 45, 1, 100, 1),
    attack: number('피해 상한 또는 추가 피해의 공격력 배율', 2, 0.01, 30),
    duration,
  } },
  adjust: { label: '능력치 증감', fields: {
    stat, percent: adjustment, duration: { ...duration, max: 75 },
    charged: optional(choice('충전 조건', 'no', { no: '지속 시간 기준', yes: '충전이 남아 있을 동안' })),
    size: optional(choice('대상 크기', 'any', { any: '전체', large: '대형', medium: '중형', small: '소형' })),
  } },
  deploy: { label: '지원 장치 배치', fields: {
    mode: choice('장치 종류', 'turret', {
      turret: '사격 장치', decoy: '유인 장치', medic: '회복 장치', cover: '엄폐물', tank: '포격 차량',
    }),
    health: number('시전자 최대 체력 비율 (%)', 28, 1, 200, 1),
    power: number('시전자 공격력 비율 (%)', 45, 1, 200, 1),
    duration, limit: optional(number('동시 배치 수', 1, 1, 5, 1)),
    weapon: optional(choice('장치 무기', 'AR', { AR: '돌격소총', SG: '샷건', SR: '저격총', cycle: '샷건 → 돌격소총 → 저격총' })),
  } },
  move: { label: '위치 이동', fields: {
    motion: choice('이동 방식', 'push', { push: '밀쳐내기', pull: '시전자 쪽으로 당기기', dash: '대상 쪽으로 돌진', gather: '범위 중심으로 모으기' }),
    distance: number('이동 거리 (칸)', 0.6, 0, 4),
  } },
  mana: { label: '마나 회복', fields: { amount: number('회복량', 20, 0, 1000, 1) } },
};

export const VISUAL_FIELDS = {
  kind: choice('이펙트 모양', 'ring', {
    field: '범위 표시', ring: '확산 고리', flash: '섬광', sparks: '불꽃',
    beam: '광선', salvo: '집중 포격', electric: '전기 방전', heal: '회복 파동',
    shield: '보호막 전개', smoke: '연막', mark: '조준 표식', dash: '이동 궤적',
  }),
  color: { label: '색상', initial: '#ffac45', color: true },
  duration: number('재생 시간 (초)', 0.6, 0.1, 5),
  size: number('크기 배율', 1, 0.1, 4),
  opacity: number('불투명도 (%)', 85, 10, 100, 1),
};

export const RULE_LIMITS = { rules: 8, conditions: 8, steps: 8, effects: 8, visuals: 4 };

export function fieldDefaults(fields) {
  return Object.fromEntries(Object.entries(fields).map(([id, field]) => [id, field.initial]));
}

export function newCondition(kind) { return { kind, ...fieldDefaults(CONDITIONS[kind].fields) }; }
export function newEffect(kind) { return { kind, ...fieldDefaults(EFFECTS[kind].fields) }; }
export function newVisual() { return fieldDefaults(VISUAL_FIELDS); }
export function newStep() {
  return { ...fieldDefaults(STEP_FIELDS), target: fieldDefaults(TARGET_FIELDS), effects: [newEffect('damage')], warning: [], impact: [newVisual()] };
}
export function newRule() {
  return { ...fieldDefaults(RULE_FIELDS), conditions: [], steps: [newStep()] };
}

export const VISUAL_PRESETS = [
  { name: '주황 경고 범위', value: { ...newVisual(), kind: 'field', color: '#ff9a35', opacity: 90 } },
  { name: '금빛 폭발 고리', value: { ...newVisual(), kind: 'ring', color: '#ffbc45', size: 1.3 } },
  { name: '하늘색 섬광', value: { ...newVisual(), kind: 'flash', color: '#60dfff', duration: 0.35 } },
  { name: '보라색 불꽃', value: { ...newVisual(), kind: 'sparks', color: '#e792ff', duration: 0.8 } },
];

export const RULE_PRESETS = [
  {
    name: '적이 모이면 지연 폭발',
    value: {
      ...newRule(), conditions: [newCondition('enemyCount')],
      steps: [{
        ...newStep(), delay: 0.6, target: { ...fieldDefaults(TARGET_FIELDS), shape: 'circle' },
        warning: [VISUAL_PRESETS[0].value], impact: [VISUAL_PRESETS[1].value, VISUAL_PRESETS[3].value],
      }],
    },
  },
  {
    name: '위기 시 배리어',
    value: {
      ...newRule(), trigger: 'onDamaged', limit: 1, conditions: [newCondition('selfHp')],
      steps: [{
        ...newStep(), target: { ...fieldDefaults(TARGET_FIELDS), anchor: 'self', team: 'self' },
        effects: [newEffect('shield')], impact: [VISUAL_PRESETS[2].value],
      }],
    },
  },
  {
    name: '전투 시작 시 주변 아군 강화',
    value: {
      ...newRule(), trigger: 'battleStart', limit: 1,
      steps: [{
        ...newStep(), target: { ...fieldDefaults(TARGET_FIELDS), anchor: 'self', team: 'ally', shape: 'circle' },
        effects: [newEffect('buff')], impact: [VISUAL_PRESETS[2].value],
      }],
    },
  },
];

function validateFields(input, fields, path) {
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => {
    const value = input?.[key] ?? (field.optional ? field.initial : undefined);
    const valid = field.options ? typeof value === 'string' && Object.hasOwn(field.options, value)
      : field.color ? typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value)
      : Number.isFinite(value) && value >= field.min && value <= field.max && (field.step !== 1 || Number.isInteger(value));
    if (!valid) throw new Error(`${path}의 ‘${field.label}’ 값을 확인하세요.`);
    return [key, value];
  }));
}

function validateList(list, min, max, path, validate) {
  if (!Array.isArray(list) || list.length < min || list.length > max) {
    throw new Error(`${path} 항목은 ${min}~${max}개여야 합니다.`);
  }
  return list.map((value, index) => validate(value, `${path} ${index + 1}`));
}

function validateKind(value, types, path) {
  const kind = value?.kind;
  if (typeof kind !== 'string' || !Object.hasOwn(types, kind)) throw new Error(`${path}의 종류를 선택하세요.`);
  if (types === EFFECTS) value = normalizeLegacyRuleEffect(value);
  return { kind, ...validateFields(value, types[kind].fields, path) };
}

export function validateRuleVisual(visual, path = '이펙트') {
  return validateFields(visual, VISUAL_FIELDS, path);
}

export function validateSkillStep(step, path = '단계') {
  return {
    ...validateFields(step, STEP_FIELDS, path),
    target: validateFields(step?.target, TARGET_FIELDS, `${path} 대상`),
    effects: validateList(step?.effects, 1, RULE_LIMITS.effects, `${path} 효과`, (value, label) => validateKind(value, EFFECTS, label)),
    warning: validateList(step?.warning, 0, RULE_LIMITS.visuals, `${path} 경고 이펙트`, validateRuleVisual),
    impact: validateList(step?.impact, 0, RULE_LIMITS.visuals, `${path} 적용 이펙트`, validateRuleVisual),
  };
}

export function validateSkillRule(rule, path = '규칙') {
  const steps = validateList(rule?.steps, 1, RULE_LIMITS.steps, `${path} 단계`, validateSkillStep);
  if (steps[0].target.anchor === 'previousArea') throw new Error(`${path}의 첫 단계는 시작 위치를 지정해야 합니다.`);
  return {
    ...validateFields(rule, RULE_FIELDS, path),
    conditions: validateList(rule?.conditions, 0, RULE_LIMITS.conditions, `${path} 조건`, (value, label) => validateKind(value, CONDITIONS, label)),
    steps,
  };
}

export function validateSkillRules(rules, manaMax) {
  const result = validateList(rules, 1, RULE_LIMITS.rules, '규칙', validateSkillRule);
  for (const [index, rule] of result.entries()) {
    const cost = rule.trigger === 'manaFull' ? rule.fullManaCost : rule.manaCost;
    if (cost > manaMax) {
      throw new Error(`규칙 ${index + 1}의 소모 마나는 최대 마나 이하여야 합니다.`);
    }
  }
  return result;
}

function describeCondition(condition) {
  switch (condition.kind) {
    case 'selfHp': return `자신의 체력 ${condition.percent}% 이하`;
    case 'targetHp': return `중심 유닛의 체력 ${condition.percent}% 이하`;
    case 'elapsed': return `전투 시작 ${condition.seconds}초 이후`;
    case 'mana': return `현재 마나 ${condition.amount} 이상`;
    case 'charges': return `충전 ${condition.count}개 이상`;
    case 'allySchool': return `같은 소속 학생 ${condition.count}명 이상 출전`;
    case 'devicesBelow': return `내 소환 장치 ${condition.count}개 미만`;
    case 'roll': return `무작위 구간 ${condition.from}–${condition.to}%`;
    case 'areaTargets': return `첫 단계 유효 대상 ${condition.count}명 이상`;
    case 'allyStudent': return `지정 학생(${condition.studentId})과 함께 편성`;
    case 'enemyCount':
    case 'allyCount': {
      const center = condition.center === 'self' ? '자신' : '중심 유닛';
      const team = condition.kind === 'enemyCount' ? '적' : '아군';
      return `${center} 주변 ${condition.radius}칸에 ${team} ${condition.count}명 이상`;
    }
  }
}

export function describeRules(rules, scale = 1) {
  if (!rules?.length) return '발동 규칙을 추가하세요.';
  const descriptions = rules.slice(0, 3).map((rule) => {
    const trigger = rule.trigger === 'interval' ? `${rule.interval}초마다` : RULE_EVENTS[rule.trigger];
    const join = rule.match === 'all' ? ' 그리고 ' : ' 또는 ';
    const conditions = rule.conditions.length ? ` · ${rule.conditions.map(describeCondition).join(join)}` : '';
    const steps = rule.steps.slice(0, 2).map(({ target, effects, delay }) => {
      const shape = TARGET_FIELDS.shape.options[target.shape];
      const geometry = ['circle', 'cluster', 'chain'].includes(target.shape) ? ` ${target.radius}칸`
        : ['line', 'cone', 'cross'].includes(target.shape) ? ` ${target.length}칸` : '';
      const wait = delay ? `${delay}초 후 ` : '';
      const labels = effects.map((effect) => {
        if (effect.kind === 'adjust' || effect.kind === 'aura') {
          return `${stat.options[effect.stat]} ${effect.percent > 0 ? '+' : ''}${effect.percent}% (${effect.duration}초)`;
        }
        if (effect.kind === 'periodic') return `${effect.duration}초간 ${effect.interval}초마다 ${EFFECTS.periodic.fields.mode.options[effect.mode]}`;
        if (effect.kind === 'control') {
          return `${EFFECTS.control.fields.mode.options[effect.mode]} (${effect.duration}초)`;
        }
        if (effect.kind === 'shield') {
          const value = [effect.amount ? Math.round(effect.amount * scale) : '',
            effect.percent ? `최대 체력의 ${Math.round(effect.percent * scale * 10) / 10}%` : ''].filter(Boolean).join(' + ');
          const details = [
            effect.defense ? `유지 중 방어력 +${effect.defense}%` : '',
            effect.refund ? `만료 시 남은 양의 ${effect.refund}% 회복` : '',
          ].filter(Boolean).join(' · ');
          return `보호막 ${value || '0'} (${effect.duration}초)${details ? ' · ' + details : ''}`;
        }
        if (effect.kind === 'damage' && effect.critical === 'always') return '확정 치명 피해';
        return EFFECTS[effect.kind].label;
      });
      return `${wait}${shape}${geometry} ${labels.join('·')}`;
    });
    return `${trigger}${conditions} · ${steps.join(' → ')}${rule.steps.length > 2 ? ` 외 ${rule.steps.length - 2}단계` : ''}`;
  });
  if (rules.length > 3) descriptions.push(`외 ${rules.length - 3}개 규칙`);
  return descriptions.join(' / ');
}
