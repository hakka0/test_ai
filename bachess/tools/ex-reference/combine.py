"""Join the PC EX reference with verified video positions and public metadata."""
import argparse
import hashlib
import json
import re
import sqlite3
import urllib.request
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from build import HERE, REVISIONS, load, values
from export import database, encode

SCHALE = '70a2c4b8982ca860687898e61848847a60ffe3b8'
MODELS = '2c441585c4aec4c7933dc87c9f59505a6fda0e00'
SOURCES = {
    'students': (f'SchaleDB/SchaleDB/{SCHALE}/data/kr/students.json',
                 '71627a7b39d2a91c126497352a46e06fc7f29b055f2ac2046a732f9f6e22ed13'),
    'LogicEffectCommonVisualExcel': (
        f'arisu-archive/bluearchive-data/{REVISIONS["gl"]}/ExcelDB/LogicEffectCommonVisualExcel.json',
        'b87a14d1e6b48ad55f6282610b60a3cf264e92884b16da294e424211ce8976da')
}
STAGES = ('enter', 'loop', 'apply', 'end', 'removed')
LABELS = {
    'ATK': '공격력', 'DEF': '방어력', 'Dodge': '회피 수치', 'HIT': '명중 수치',
    'CriticalChance': '치명 수치', 'CriticalDamage': '치명 대미지', 'Shield': '보호막',
    'Stunned': '기절', 'Provoke': '도발', 'Fear': '공포', 'AttackSpeed': '공격속도',
    'MoveSpeed': '이동속도', 'Range': '사거리', 'CostChange': '코스트', 'Burn': '화상',
    'Poison': '중독', 'Confusion': '혼란', 'ConcentratedTarget': '집중공격',
    'DamageByHit_Damaged': '약점 파악', 'DotHeal': '지속 회복', 'Fury': '분노',
    'HealEffectiveness': '회복률', 'HealByHit_Damaged': '피격 시', 'FormChange': '폼 변경',
    'EnergyBatteryHalf': '에너지', 'Pray': '기원', 'Stamp': '도장',
    'CH0187Mod': '아비 에슈흐 모드', 'Accumulation': '축적'
}


def read_source(cache, name, download):
    url, checksum = SOURCES[name]
    path = cache / (name + '.json')
    if download and not path.exists():
        with urllib.request.urlopen('https://raw.githubusercontent.com/' + url, timeout=90) as response:
            body = response.read()
    else:
        body = path.read_bytes()
    if hashlib.sha256(body).hexdigest() != checksum:
        raise ValueError(f'Unexpected revision of {name}')
    if not path.exists():
        cache.mkdir(parents=True, exist_ok=True)
        path.write_bytes(body)
    return json.loads(body)


def describe(ex, level):
    text = re.sub(r'<\?(\d+)>', lambda m: ex['Parameters'][int(m[1])-1][level], ex['Desc'])
    text = re.sub(r'<[bcds]:(\w+)>', lambda m: LABELS[m[1]], text)
    return text.replace('/\n', '\n').strip()


def shape(area):
    kind = area['Type']
    if kind == 'Obb':
        return f"직사각형 {area['Width']} × {area['Height']}"
    label = {'Circle': '원', 'Fan': '부채꼴', 'Bounce': '연쇄', 'Donut': '고리'}[kind]
    label += f" 반경 {area['Radius']}"
    if 'ExcludeRadius' in area:
        label += f" · 안쪽 제외 {area['ExcludeRadius']}"
    if 'Degree' in area:
        label += f" · {area['Degree']}°"
    return label


def link_common(data, rows, common):
    """Preserve missing keys. A path is evidence for a stage, not a playback instruction."""
    lookup = {r['string_id']: r for r in common}
    visuals = data['commonVisuals'] = {}
    groups = data['effects']
    for effect in groups.values():
        effect['common'] = [None] * 5
    for entry in rows:
        key, level, row = entry['GroupId'], entry['Level'], entry['Data']
        name = row['CommonVisualId']
        if key not in groups or not name or level not in range(1, 6):
            continue
        groups[key]['common'][level-1] = name
        ident = row['CommonVisualHash']
        if name in visuals:
            if visuals[name]['id'] != ident:
                raise ValueError('Conflicting common visual ID ' + name)
            continue
        ref = lookup.get(ident)
        spec = visuals[name] = dict(id=ident, resolved=ref is not None)
        if ref:
            spec['icon'] = ref['icon_sprite_name']
            spec['stages'] = {
                phase: dict(path=ref[f'particle_{phase}_path'], socket=ref[f'particle_{phase}_socket'])
                for phase in STAGES if ref[f'particle_{phase}_path']
            }


def combine(cache, download=False):
    source = json.loads((HERE / 'ex.json').read_text(encoding='utf8'))
    students = {s['id']: s for s in source['students']}
    wiki = {s['Id']: s for s in read_source(cache, 'students', download)}
    observed = json.loads((HERE / 'video-motion.json').read_text(encoding='utf8'))
    data = {key: source[key] for key in ('version', 'source', 'tables', 'revisions')}
    data['revisions'].update(schale=SCHALE, models=MODELS)
    data['tables']['LogicEffectCommonVisualExcel'] = 'ExcelDB/LogicEffectCommonVisualExcel'
    data['evidence'] = dict(video='Bilibili video #a9b42f0f9849.mp4', durationSeconds=1818.866,
                            frameRate=30, videoPosition='representative second, not cast start',
                            models='kotonbu/BlueArchiveModels', wiki='SchaleDB/SchaleDB/data/kr/students.json')
    data.update(students=[], skills={}, effects={})
    for obs in observed:
        sid = obs['id']
        s, w = students[sid], wiki[sid]
        role = {'Main': '스트라이커', 'Support': '스페셜'}[w['SquadType']]
        if not s['motion'] or not s['name'] == w['Name'] == obs['name'] or role != obs['role']:
            raise ValueError(f'Unexpected identity {sid}')
        data['students'].append({**s, **obs})
        primary = next(sk for sk in w['Skills'] if sk['SkillType'] == 'ex')
        # Only forms that already belong to this PC unit. No vehicle or summon records.
        groups = {s['primary']: primary, **{e['Id']: e for e in primary.get('ExtraSkills', [])}}
        for group in dict.fromkeys(g for form in s['forms'].values() for g in form if g):
            skill = data['skills'][group] = source['skills'][group]
            ex = groups[group]
            if ''.join(skill['name'].split()) != ''.join(ex['Name'].split()):
                raise ValueError('EX name mismatch ' + group)
            if ex['Cost'] != skill['cost'] or ex.get('Duration') != skill['duration']:
                raise ValueError('EX timing or cost mismatch ' + group)
            skill['wiki'] = {k: ex[k] for k in ('Name', 'Radius', 'Range', 'Duration', 'Effects') if k in ex}
            skill['description'] = [describe(ex, i) for i in range(5)]
            skill['shape'] = [shape(area) for area in ex.get('Radius', [])]
            if not skill['shape']:
                # No published guide geometry. Describe who is targeted without inventing a radius.
                skill['targetLabel'] = {2: '자신', 4: '아군 1명', 6: '지정 위치 이동',
                                        8: '적 1명'}[skill['target']['TargetSide']]
                if skill['target']['MaxTargetCount'] > 1:
                    skill['targetLabel'] = f"적 최대 {skill['target']['MaxTargetCount']}명"
            skill['exClips'] = [k for k in obs['clips'] if re.fullmatch(r'Exs_?\d*', k)
                                and (sid != 10062 or k == 'Exs' + group[-2:])]
            direct = list(dict.fromkeys(e for refs in values(skill['entities'], 'effects') for e in refs))
            # Walk linked effects without double-counting repeats or cycles.
            ids = direct.copy()
            for eid in ids:
                effect = data['effects'][eid] = source['effects'][eid]
                ids.extend(n for n in effect.get('links', []) if n not in ids)
            skill['directEffects'], skill['effectIds'] = direct, ids
    link_common(data, load(cache, 'LogicEffectDataDBSchema', download=download),
                read_source(cache, 'LogicEffectCommonVisualExcel', download)['data_list'])
    return data


def make_sql(data, path):
    database(data, path)
    db = sqlite3.connect(path)
    try:
        db.executescript("""
        PRAGMA foreign_keys=ON;
        CREATE TABLE video_motion(student_id INTEGER PRIMARY KEY REFERENCES students,
          second INTEGER, school TEXT, role TEXT, clips TEXT, move TEXT, attack TEXT);
        CREATE TABLE common_visuals(visual_key TEXT PRIMARY KEY, resolved INTEGER, data TEXT);
        CREATE TABLE effect_visuals(effect_id TEXT, level INTEGER, visual_key TEXT REFERENCES common_visuals,
          PRIMARY KEY(effect_id,level), FOREIGN KEY(effect_id,level) REFERENCES effects);
        CREATE TABLE ex_levels(group_id TEXT REFERENCES skills, level INTEGER, cost INTEGER,
          description TEXT, PRIMARY KEY(group_id,level));
        """)
        db.execute('INSERT INTO metadata VALUES(?,?)', ('evidence', encode(data['evidence'])))
        for s in data['students']:
            db.execute('INSERT INTO video_motion VALUES(?,?,?,?,?,?,?)',
                       (s['id'], s['second'], s['school'], s['role'], encode(s['clips']), s['move'], s['attack']))
        for name, v in data['commonVisuals'].items():
            db.execute('INSERT INTO common_visuals VALUES(?,?,?)', (name, v['resolved'], encode(v)))
        for eid, effect in data['effects'].items():
            for level, name in enumerate(effect['common'], 1):
                if name:
                    db.execute('INSERT INTO effect_visuals VALUES(?,?,?)', (eid, level, name))
        for group, skill in data['skills'].items():
            for i, text in enumerate(skill['description']):
                db.execute('INSERT INTO ex_levels VALUES(?,?,?,?)', (group, i+1, skill['cost'][i], text))
        db.commit()
    finally:
        db.close()


def export(data, dest):
    dest.mkdir(parents=True, exist_ok=True)
    raw = encode(data)
    (dest / 'EX-81.json').write_text(raw, encoding='utf8')
    make_sql(data, dest / 'EX-81.sqlite')
    page = (HERE / 'combined.html').read_text(encoding='utf8').replace('/*DATA*/', raw.replace('<', r'\u003c'))
    (dest / 'EX-81.html').write_text(page, encoding='utf8')
    with ZipFile(dest / 'EX-81.zip', 'w') as bundle:
        for ext in ('html', 'json', 'sqlite'):
            path = dest / ('EX-81.' + ext)
            bundle.writestr(ZipInfo(path.name), path.read_bytes(), compress_type=ZIP_DEFLATED)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('cache', type=Path)
    args.add_argument('dest', type=Path)
    args.add_argument('--download', action='store_true')
    cfg = args.parse_args()
    export(combine(cfg.cache, cfg.download), cfg.dest)
