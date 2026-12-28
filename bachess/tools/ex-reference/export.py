"""Offline exports for the EX reference. Uses only Python's standard library."""
import argparse
import csv
import json
import sqlite3
from pathlib import Path

SOURCE = Path(__file__).with_name('ex.json')
SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE students (
    student_id INTEGER PRIMARY KEY, unit_key TEXT UNIQUE, name TEXT, motion_set INTEGER,
    primary_group TEXT REFERENCES skills(group_id) DEFERRABLE INITIALLY DEFERRED, forms TEXT
);
CREATE TABLE skills (
    group_id TEXT PRIMARY KEY, student_id INTEGER REFERENCES students, title TEXT,
    duration_frames INTEGER, cast_range INTEGER, visual_status TEXT, data TEXT NOT NULL
);
CREATE TABLE entities (
    group_id TEXT REFERENCES skills, entity_id INTEGER, kind TEXT, binding TEXT, data TEXT,
    PRIMARY KEY(group_id,entity_id)
);
CREATE TABLE events (
    group_id TEXT REFERENCES skills, parent_entity INTEGER, ordinal INTEGER, phase TEXT,
    frame INTEGER NOT NULL, weight INTEGER, entity_id INTEGER, data TEXT,
    FOREIGN KEY(group_id,entity_id) REFERENCES entities,
    FOREIGN KEY(group_id,parent_entity) REFERENCES entities
);
CREATE TABLE effects (
    effect_id TEXT, level INTEGER, kind TEXT, template TEXT, parameters TEXT,
    PRIMARY KEY(effect_id,level)
);
CREATE TABLE actions (
    group_id TEXT, entity_id INTEGER, ordinal INTEGER, trigger_type TEXT, delay INTEGER,
    effect_id TEXT, data TEXT, FOREIGN KEY(group_id,entity_id) REFERENCES entities
);
CREATE TABLE visual_cues (group_id TEXT REFERENCES skills, role TEXT, binding TEXT, data TEXT);
CREATE INDEX event_lookup ON events(group_id,parent_entity,ordinal);
CREATE INDEX action_lookup ON actions(group_id,entity_id);
CREATE VIEW releases AS
    SELECT students.unit_key, students.name, skills.title, events.group_id, events.ordinal,
           events.frame, events.weight, entities.kind, entities.entity_id
    FROM events JOIN skills USING(group_id) JOIN students USING(student_id)
    JOIN entities USING(group_id,entity_id)
    WHERE events.parent_entity IS NULL AND events.phase='release';
CREATE VIEW skill_effects AS
    SELECT DISTINCT students.unit_key, skills.group_id, effects.*
    FROM actions JOIN skills USING(group_id) JOIN students USING(student_id)
    JOIN effects USING(effect_id);
"""


def encode(x):
    return json.dumps(x, ensure_ascii=False, separators=(',', ':'))


def records(data):
    for student in data['students']:
        groups = dict.fromkeys(g for slots in student['forms'].values() for g in slots if g)
        for group in groups:
            yield student, group, data['skills'][group]


def visual_status(skill):
    visual = skill['visual']
    if visual is None:
        return 'missing'
    if visual['cues']:
        return 'cues'
    return 'guide' if visual['guide'] else 'empty'


def database(data, dest):
    db = sqlite3.connect(':memory:')
    db.executescript(SCHEMA)
    for field in ('version', 'source', 'revisions', 'tables'):
        db.execute('INSERT INTO metadata VALUES(?,?)', (field, encode(data[field])))
    for s in data['students']:
        db.execute('INSERT INTO students VALUES(?,?,?,?,?,?)',
                   (s['id'], s['key'], s['name'], s['motion'], s['primary'], encode(s['forms'])))
    for key, effect in data['effects'].items():
        for i, kind in enumerate(effect['types']):
            params = dict(effect.get('fixed', {}))
            params.update({k: v[i] for k, v in effect.get('byLevel', {}).items() if v[i] is not None})
            db.execute('INSERT INTO effects VALUES(?,?,?,?,?)',
                       (key, i+1, kind, effect['templates'][i], encode(params)))
    for student, group, skill in records(data):
        db.execute('INSERT INTO skills VALUES(?,?,?,?,?,?,?)',
                   (group, student['id'], skill['name'], skill['duration'], skill['range'],
                    visual_status(skill), encode(skill)))
        for idx, obj in enumerate(skill['entities']):
            db.execute('INSERT INTO entities VALUES(?,?,?,?,?)',
                       (group, idx, obj['type'], obj['binding'], encode(obj)))
            for j, action in enumerate(obj.get('actions', [])):
                for effect in action['effects']:
                    if effect not in data['effects']:
                        raise ValueError(effect)
                    db.execute('INSERT INTO actions VALUES(?,?,?,?,?,?,?)',
                               (group, idx, j, action['trigger'], action.get('delay'), effect, encode(action)))
        for parent, node in [(None, skill), *enumerate(skill['entities'])]:
            for j, event in enumerate(node.get('events', [])):
                db.execute('INSERT INTO events VALUES(?,?,?,?,?,?,?,?)',
                           (group, parent, j, event['phase'], event['frame'], event.get('weight'),
                            event['entity'], encode(event)))
        for cue in (skill['visual'] or {}).get('cues', []):
            binding = cue.get('EntityName') or cue.get('LogicEffectName') or cue.get('BattleItemName')
            db.execute('INSERT INTO visual_cues VALUES(?,?,?,?)', (group, cue['role'], binding, encode(cue)))
    db.commit()
    output = sqlite3.connect(dest)
    try:
        db.backup(output)
    finally:
        output.close()
        db.close()


STATUS = {'missing': '시각 자료 미확인', 'empty': '개별 단서 없음',
          'guide': '범위 가이드만', 'cues': '연출 단서 확인'}


def overview(data):
    for s, group, skill in records(data):
        entities = skill['entities']
        frames = [event['frame'] for event in skill['events'] if event['phase'] == 'release']
        effects = sorted({data['effects'][key]['types'][4] for obj in entities
                          for a in obj.get('actions', []) for key in a['effects']})
        shapes = set()
        for obj in entities:
            if 'Radius' in obj:
                shapes.add('{} R{}{}'.format(obj['type'].replace('Entity', ''), obj['Radius'],
                                            f" {obj['Degree']}°" if 'Degree' in obj else ''))
            elif 'ObbArea' in obj['type']:
                shapes.add(f"직사각형 {obj['Width']}×{obj['Height']}")
        yield [s['id'], s['key'], s['name'], '포함' if s['motion'] else '기타', group, skill['name'],
               '선택' if 'choices' in skill else '실행', ' / '.join(map(str, skill['cost'])),
               skill['duration'], skill['range'], len(frames), ', '.join(map(str, frames)),
               ' / '.join(sorted(shapes)), ', '.join(effects), STATUS[visual_status(skill)],
               ', '.join(sorted({c['role'] for c in (skill['visual'] or {}).get('cues', [])}))]


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('directory', type=Path)
    args = parser.parse_args()
    args.directory.mkdir(exist_ok=True, parents=True)
    data = json.loads(SOURCE.read_text(encoding='utf-8'))
    database(data, args.directory / 'PC-EX.sqlite')
    with (args.directory / 'PC-EX.csv').open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.writer(f)
        writer.writerow(['ID', '유닛 키', '학생', '모션 105명', '스킬 그룹', 'EX 이름', '유형',
                         '코스트 Lv.1~5', '전체 프레임', '시전 거리', '최상위 발동 수', '발동 프레임',
                         '범위 단서', '직접 연결 효과 종류 Lv.5', '시각 자료 상태', '연출 단서 종류'])
        writer.writerows(overview(data))
    template = SOURCE.with_name('report.html').read_text(encoding='utf-8')
    report = template.replace('/*DATABASE*/null', encode(data).replace('<', '\\u003c'))
    (args.directory / 'PC-EX.html').write_text(report, encoding='utf-8')
