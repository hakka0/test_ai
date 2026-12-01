// Shared by the game, the standalone editor, and its save endpoint.
const number = (label, initial, min, max, step = 0.1) => ({ label, initial, min, max, step });
const choice = (label, initial, options) => ({ label, initial, options });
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
  match: choice('조건 결합', 'all', { all: '모두 만족 (AND)', any: '하나 이상 만족 (OR)' }),
  cooldown: number('재사용 대기 시간 (초)', 1, 0, 60),
  limit: number('전투당 발동 횟수 (0 = 제한 없음)', 0, 0, 100, 1),
  manaCost: number('소모 마나', 0, 0, 1000, 1),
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
};

export const TARGET_FIELDS = {
  anchor: choice('중심 유닛', 'nearestEnemy', {
    self: '시전자', currentEnemy: '현재 공격 대상', nearestEnemy: '가장 가까운 적',
    lowestAlly: '체력 비율이 가장 낮은 아군 (자신 포함)', lowestOtherAlly: '체력 비율이 가장 낮은 다른 아군',
    previousArea: '직전 단계와 같은 위치', eventUnit: '공격 대상·공격자·처치 대상',
  }),
  search: number('중심 유닛 탐색 거리 (칸)', 5, 0.1, 16),
  team: choice('효과를 받는 대상', 'enemy', unitScope),
  shape: choice('판정 모양', 'single', { single: '중심 유닛 1명', circle: '원형', line: '전방 직선', cone: '전방 부채꼴' }),
  radius,
  length: number('길이 (칸)', 4, 0.1, 16),
  width: number('폭 (칸)', 1.5, 0.1, 12),
  angle: number('열림각 (°)', 90, 10, 180, 1),
  limit: number('대상 수 제한 (0 = 범위 내 전체)', 0, 0, 18, 1),
};

export const STEP_FIELDS = { delay: number('효과 적용까지 대기 (초)', 0, 0, 10) };

const amount = number('고정량', 50, 0, 100000);
const attack = number('공격력 배율', 1, 0, 100);
const percent = number('대상 최대 체력 비율 (%)', 20, 0, 100, 1);
export const EFFECTS = {
  damage: { label: '피해', fields: { amount, attack } },
  healthDamage: { label: '대상 체력 비례 피해', fields: {
    attack, high: number('대상 체력이 가득할 때 위력 배율', 2, 1, 5),
  } },
  heal: { label: '회복', fields: { amount, percent } },
  shield: { label: '배리어', fields: { amount, percent, duration } },
  buff: { label: '공격력·공격 속도 강화', fields: {
    attack: number('공격력 증가 (%)', 20, 0, 500, 1),
    speed: number('공격 속도 증가 (%)', 20, 0, 500, 1), duration,
  } },
  taunt: { label: '도발 부여', fields: { duration } },
  stun: { label: '행동 방해', fields: { duration } },
  cleanse: { label: '해로운 효과 제거', fields: {} },
  mark: { label: '피해 표식', fields: {
    mode: choice('표식 방식', 'stored', { stored: '피해를 모아 폭발', extra: '아군 명중마다 추가 피해' }),
    percent: number('모으는 피해 비율 (%)', 45, 1, 100, 1),
    attack: number('피해 상한 또는 추가 피해의 공격력 배율', 2, 0.1, 12),
    duration,
  } },
  adjust: { label: '능력치 증감', fields: {
    stat: choice('대상 능력치', 'attack', {
      attack: '공격력', speed: '공격 속도', defense: '방어력', range: '공격 사거리',
      walk: '이동 속도', crit: '치명타 확률', skill: '스킬 위력', hurt: '받는 피해',
    }),
    percent: number('증감 (%)', 20, -80, 200, 1), duration,
  } },
  deploy: { label: '지원 장치 배치', fields: {
    mode: choice('장치 종류', 'turret', { turret: '사격 장치', decoy: '유인 장치', medic: '회복 장치' }),
    health: number('시전자 최대 체력 비율 (%)', 28, 1, 100, 1),
    power: number('시전자 공격력 비율 (%)', 45, 1, 150, 1),
    duration,
  } },
  move: { label: '위치 이동', fields: {
    motion: choice('이동 방식', 'push', { push: '밀쳐내기', pull: '시전자 쪽으로 당기기', dash: '대상 쪽으로 돌진' }),
    distance: number('이동 거리 (칸)', 0.6, 0, 4),
  } },
  mana: { label: '마나 회복', fields: { amount: number('회복량', 20, 0, 1000, 1) } },
};

export const VISUAL_FIELDS = {
  kind: choice('이펙트 모양', 'ring', { field: '범위 표시', ring: '확산 고리', flash: '섬광', sparks: '불꽃' }),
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
    const value = input?.[key];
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
    if (rule.trigger !== 'manaFull' && rule.manaCost > manaMax) {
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

export function describeRules(rules) {
  if (!rules?.length) return '발동 규칙을 추가하세요.';
  const descriptions = rules.slice(0, 3).map((rule) => {
    const trigger = rule.trigger === 'interval' ? `${rule.interval}초마다` : RULE_EVENTS[rule.trigger];
    const join = rule.match === 'all' ? ' 그리고 ' : ' 또는 ';
    const conditions = rule.conditions.length ? ` · ${rule.conditions.map(describeCondition).join(join)}` : '';
    const steps = rule.steps.slice(0, 2).map(({ target, effects, delay }) => {
      const shape = TARGET_FIELDS.shape.options[target.shape];
      const geometry = target.shape === 'circle' ? ` ${target.radius}칸`
        : target.shape === 'line' || target.shape === 'cone' ? ` ${target.length}칸` : '';
      const wait = delay ? `${delay}초 후 ` : '';
      return `${wait}${shape}${geometry} ${effects.map((effect) => EFFECTS[effect.kind].label).join('·')}`;
    });
    return `${trigger}${conditions} · ${steps.join(' → ')}${rule.steps.length > 2 ? ` 외 ${rule.steps.length - 2}단계` : ''}`;
  });
  if (rules.length > 3) descriptions.push(`외 ${rules.length - 3}개 규칙`);
  return descriptions.join(' / ');
}
