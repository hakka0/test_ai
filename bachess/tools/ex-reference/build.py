"""Build the PC EX research index from pinned public numeric tables, offline by default."""
import argparse
import hashlib
import json
import subprocess
import urllib.request
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = 'arisu-archive/bluearchive-data'
REVISIONS = {'gl': 'f1b2ef4e562ea6c4eb234c3ecab504f644dd0b2e',
             'jp': 'd1fe1c6cb46a3328c0a6e4e8f7dae80a1ae59773'}
TABLES = {'Student': 'LevelSkillDataDBSchema/Student',
          'SkillVisualEffectDataDBSchema': 'SkillVisualEffectDataDBSchema/Student',
          'LogicEffectDataDBSchema': 'LogicEffectDataDBSchema/LogicEffect_PC',
          **{name: 'ExcelDB/' + name for name in
             ('CharacterSkillListExcel', 'SkillExcel', 'LocalizeSkillExcel')}}
CHECKSUMS = {
    'gl/Student': 'bda9faf70f6737c3a76e6a0da5266716a8ed31af1ba2fcbc48acdbd11a005ff3',
    'gl/SkillVisualEffectDataDBSchema': '30c866def47184e54e09c7a65246b22439fcce636df4b2b22b44ac0e138cb3aa',
    'gl/LogicEffectDataDBSchema': '45cf58e082e2b34b6d8d312471ac6ad191199119b395ccc73fd99d7e8141cb2d',
    'gl/CharacterSkillListExcel': '03eba5eb96ccacf1b9ce7656060c2446cdca70cbfae7ac032b8c5926de0ac5da',
    'gl/SkillExcel': '3f38bc02f8a1fda499ce5170e442aff55e2f93087ac1d8914fbf14e8086cff4a',
    'gl/LocalizeSkillExcel': 'ce5b3f61f76ad49778e8ecd5b27f6ff8f352b1c576698528d567cc6a540eead1',
    'jp/Student': '7a46bdf6de32c2ff2036d6ff4596a9c9508b31baf0913c9dc87c6b089babdce5',
}
LEVELS = range(1, 6)
TAGS = {1: 'start', 2: 'release', 4: 'end'}


def roster():
    script = """import { PC_STUDENTS } from '../../public/js/pc-students.js';
    import { exPlans } from '../../public/js/ex-plans.js';
    console.log(JSON.stringify(PC_STUDENTS.map(s => ({
      id:s.studentId, key:s.key, name:s.name, title:s.ability.name,
      motion:Object.hasOwn(exPlans,s.key)
    }))));"""
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '-e', script], cwd=HERE))


def load(cache, table, region='gl', download=False):
    path = cache / region / (table + '.json')
    if download and not path.exists():
        url = f'https://raw.githubusercontent.com/{SOURCE}/{REVISIONS[region]}/{TABLES[table]}.json'
        with urllib.request.urlopen(url, timeout=120) as response:
            body = response.read()
    else:
        body = path.read_bytes()
    if hashlib.sha256(body).hexdigest() != CHECKSUMS[region + '/' + table]:
        raise ValueError(f'Unexpected source revision for {path}')
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)
    return json.loads(body)['data_list']


def values(data, key):
    if isinstance(data, list):
        for item in data:
            yield from values(item, key)
    if isinstance(data, dict):
        for name, item in data.items():
            if name == key:
                yield item
            yield from values(item, key)


def pick(obj, keys):
    return {key: obj[key] for key in keys.split() if key in obj}


def targeting(source):
    result = dict(source.get('EssentialCandidateRule', {}))
    sort = source.get('TargetSortRule', {})
    if sort.get('IsValid'):
        result['sort'] = sort
    options = source.get('OptionalCandidateRule', {})
    # Only retain enabled filters. Some inactive filters contain nonzero enum defaults.
    for key, value in options.items():
        if isinstance(value, dict):
            if value.get('IncludeType') or value.get('ConstraintType') or value.get('KeyString'):
                result[key] = value
        elif value:
            result[key] = value
    return result


def visual_cues(data):
    """Keep timing and role, never files, paths or particle definitions."""
    if data is None:
        return None
    cues = []

    def collect(obj, role, binding):
        if isinstance(obj, list):
            for item in obj:
                collect(item, role, binding)
        if not isinstance(obj, dict):
            return
        if obj.get('PrefabPath') or obj.get('LinkedEffectPrefabPaths'):
            timing = pick(obj, 'StartDelaySecond DurationSecond MaxDurationSecond DestroyDelaySecond '
                               'KeepVisualUntilArrival RemoveWhenSkillCancel')
            cues.append(dict(binding, role=role, **timing))
        for key, child in obj.items():
            if isinstance(child, (dict, list)):
                collect(child, key, binding)

    for section, key in [('ActionEffects', 'Frame TriggerTag'), ('EntityEffects', 'EntityName'),
                         ('LogicEffectVisuals', 'LogicEffectName'), ('BattleItems', 'BattleItemName')]:
        for item in data[section]:
            collect(item, section, pick(item, key))
    return {'guide': bool(data.get('GuidePrefabPath')), 'cues': cues}


def compile_timeline(data):
    # References are local to one skill. Repeated bullets share the same entity
    # only when all projected fields agree, never just because the names match.
    entities = []

    def events(rows):
        result = []
        for row in rows:
            obj = row.get('Entity') or row.get('AreaData')
            event = {'phase': TAGS[row['Tag']] if 'Tag' in row else 'spawn',
                     'frame': row['Frame'], 'entity': entity(obj) if obj else None}
            if 'DamageDistributeRate' in row:
                event['weight'] = row['DamageDistributeRate']
            for field in ('SpawnCondition', 'SpawnConditionParameter',
                          'SpawnConditionParameterForTag', 'SpawnConditionCheckTarget',
                          'SpawnCheckLogicEffetTemplateId', 'InvokerDirectionOverride',
                          'UsePlayTrackBranch', 'PlayTrackBranch'):
                if field == 'PlayTrackBranch' and not row.get('UsePlayTrackBranch'):
                    continue
                if row.get(field):
                    event[field] = row[field]
            result.append(event)
        return result

    def entity(obj):
        result = {'type': obj['$type'].removesuffix('DAO'), 'binding': obj.get('EntityName')}
        result.update(pick(obj, 'SpawnRate SpawnDelay SpawnPositionType SpawnDirectionType '
                           'DestinationType ProjectileType Speed FireDelayFrame SplashDelayFrame '
                           'Width Height ShapeType Radius ExcludeRadius Degree AngleOffset '
                           'HitFrames Duration Interval AllowDuplicateHit CollisionProperty '
                           'ReduceDamageRatePerHit MaxReducedDamageRate SplashEachTarget '
                           'SpawnRule FrameToHit BounceRadius TargetCount EffectRadius '
                           'ActiveDelayInFrame RecognitionRadius CheckCollisionType ExpireDistance '
                           'MaxPiercingCount Piercing HitCheckCouplingKey MovingAreaOption '
                           'OffsetDirectionType DestinationOffsetDirectionType ApplyType DecideTiming'))
        for key in ('AttachTarget', 'AttachSpawnTarget', 'CheckBlockHit', 'IsStickToTargetAfterHit',
                    'RemoveEntityIfSkillCancel', 'RemoveEntityIfSameEntitySpawn',
                    'RemoveEntityIfAttachSpawnTargetDie', 'OverrideSkillStartTimingWithSpawnerSpawn',
                    'ApplyMovingAreaBeforeActivation', 'UseLinkedSummons', 'UseLinkedFormation'):
            if obj.get(key):
                result[key] = True
        for key, item in obj.items():
            if 'Offset' in key and isinstance(item, dict) and any(item.values()):
                result[key] = item
            if key == 'EntityTimeline':
                result['events'] = events(item)
            elif isinstance(item, dict) and '$type' in item:
                result.setdefault('children', {})[key] = entity(item)
            elif isinstance(item, list) and item and isinstance(item[0], dict) and '$type' in item[0]:
                for action in item:
                    if action['$type'] != 'LevelOneTimeAbilityDAO':
                        raise ValueError(action['$type'])
                    ref = {'trigger': key, 'delay': action['StartDelay'],
                           'effects': action['LogicEffectGroupIds']}
                    if action.get('Modifiers'):
                        ref['conditions'] = action['Modifiers']
                    if action.get('IsReferenceSkillSlot'):
                        ref['slot'] = action['ReferenceSkillSlot']
                    result.setdefault('actions', []).append(ref)
        if obj.get('LogicEffectGroupIds'):
            result.setdefault('actions', []).append({
                'trigger': 'direct', 'effects': obj['LogicEffectGroupIds']})
        if obj.get('OverrideTargetingRule'):
            result['target'] = targeting(obj)
        if result not in entities:
            entities.append(result)
        return entities.index(result)

    timeline = {'range': data['Range'], 'target': targeting(data),
                'duration': data.get('Duration'), 'events': events(data.get('EntityTimeline', [])),
                'main': entity(data['MainEntityData']), 'entities': entities}
    timeline.update(pick(data, 'MinRange Angle InvokerDirection RotateInvokerDirectionEveryFrame'))
    if data.get('RootMotionMoveData'):
        timeline['movement'] = entity(data['RootMotionMoveData'])
    if data.get('SelectableExSkillList'):
        timeline['choiceSlots'] = data['SelectableExSkillList']
    expected = {i for ids in values(data, 'LogicEffectGroupIds') for i in ids}
    if expected != {i for ids in values(entities, 'effects') for i in ids}:
        raise ValueError('Missing effect binding for ' + data['SkillDataKey'])
    return timeline


def effects_index(keys, rows):
    raw = defaultdict(dict)
    for row in rows:
        if row['Level'] in LEVELS:
            raw[row['GroupId']][row['Level']] = row['Data']
    output = {}
    pending = set(keys)
    while pending:
        key = pending.pop()
        if key in output:
            continue
        levels = [raw[key][i] for i in LEVELS]
        effect = {'types': [x['$type'].removesuffix('EffectDAO') for x in levels],
                  'templates': [x['TemplateId'] for x in levels]}
        for field in dict.fromkeys(k for row in levels for k in row):
            if field in ('name', '$type', 'Level', 'GroupId', 'TemplateId', 'CommonVisualId',
                         'CommonVisualHash', 'Channel', 'Category', 'PriorityWhenSameFrame'):
                continue
            vals = [x.get(field) for x in levels]
            if 'LogicEffectGroupId' in field:
                for val in vals:
                    if isinstance(val, str) and val:
                        pending.add(val)
                        if val not in effect.setdefault('links', []):
                            effect['links'].append(val)
            if any(x != vals[0] for x in vals):
                effect.setdefault('byLevel', {})[field] = vals
            elif vals[0] is not None and vals[0] != '':
                effect.setdefault('fixed', {})[field] = vals[0]
        output[key] = effect
    return dict(sorted(output.items()))


def build(cache, download):
    def read(table, region='gl'):
        return load(cache, table, region, download)

    students = roster()
    forms = defaultdict(dict)
    selected = {s['id'] for s in students}
    for row in read('CharacterSkillListExcel'):
        sid = row['character_skill_list_group_id']
        form = row['form_index']
        slots = [None if g == 'EmptySkill' else g for g in row['ex_skill_group_id']]
        if sid in selected and forms[sid].setdefault(form, slots) != slots:
            raise ValueError(f'EX slot conflict for {sid}')
    titles = {r['key']: r['name_kr'] for r in read('LocalizeSkillExcel')}
    levels = defaultdict(dict)
    for row in read('SkillExcel'):
        levels[row['group_id']][row['level']] = row
    skills = {}
    for student in students:
        slots = forms[student['id']]
        student['forms'] = {str(n): slots[n] for n in sorted(slots)}
        student['primary'] = next(group for group in slots[0] if group)
        for group in dict.fromkeys(g for gs in slots.values() for g in gs if g):
            rows = [levels[group][i] for i in LEVELS]
            if len({(r['skill_data_key'], r['visual_data_key']) for r in rows}) != 1:
                raise ValueError('Level-specific timeline for ' + group)
            first = rows[0]
            skills[group] = {'name': titles[first['localize_skill_id']],
                             'cost': [r['skill_cost'] for r in rows],
                             'levelIds': [r['id'] for r in rows],
                             'timelineKey': first['skill_data_key'], 'visualKey': first['visual_data_key']}
        if student.pop('title') != skills[student['primary']]['name']:
            raise ValueError(f"Review Korean title for {student['key']}")
    keys = {s['timelineKey'] for s in skills.values()}
    timelines = {r['Key']: r['Data'] for r in read('Student') if r['Key'] in keys}
    jp = {r['Key']: r['Data'] for r in read('Student', 'jp') if r['Key'] in keys}
    visuals = {r['Key']: r['Data'] for r in read('SkillVisualEffectDataDBSchema')}
    for group, skill in skills.items():
        data = timelines[skill['timelineKey']]
        timeline = compile_timeline(data)
        compare = compile_timeline(jp[skill['timelineKey']])
        for field in ('frame', 'phase', 'weight', 'duration'):
            if list(values(timeline, field)) != list(values(compare, field)):
                raise ValueError(f'Regional difference in {group} {field}')
        skill.update(timeline)
        skill['visual'] = visual_cues(visuals.get(skill['visualKey']))
    for student in students:
        primary = skills[student['primary']]
        if 'choiceSlots' in primary:
            primary['choices'] = [g for g in student['forms']['0'][1:] if g]
            if len(primary['choices']) != len(primary['choiceSlots']):
                raise ValueError('Unresolved EX choices')
    effects = effects_index({i for ids in values(skills, 'effects') for i in ids},
                            read('LogicEffectDataDBSchema'))
    return {'version': 1, 'source': SOURCE, 'revisions': REVISIONS, 'tables': TABLES,
            'students': students, 'skills': skills, 'effects': effects}


def write(data, path):
    # One record per line keeps reviews of subsequent data refreshes manageable.
    def dump(x):
        return json.dumps(x, ensure_ascii=False, separators=(',', ':'))
    blocks = []
    for key, value in data.items():
        if key in ('skills', 'effects'):
            body = '{\n' + ',\n'.join(dump(k) + ':' + dump(v) for k, v in value.items()) + '\n}'
        elif key == 'students':
            body = '[\n' + ',\n'.join(map(dump, value)) + '\n]'
        else:
            body = dump(value)
        blocks.append(dump(key) + ':' + body)
    path.write_text('{\n' + ',\n'.join(blocks) + '\n}\n', encoding='utf-8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('cache', type=Path)
    parser.add_argument('--download', action='store_true', help='Fetch missing public JSON tables')
    parser.add_argument('--output', type=Path, default=HERE / 'ex.json')
    args = parser.parse_args()
    write(build(args.cache, args.download), args.output)
