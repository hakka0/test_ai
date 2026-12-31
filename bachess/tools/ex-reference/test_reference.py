import json
import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from build import roster
from export import SOURCE, database, markdown, records

DATA = json.loads(SOURCE.read_text(encoding='utf-8'))
SKILLS = DATA['skills']


class EXReference(unittest.TestCase):
    def test_identities_and_groups(self):
        expected = roster()
        self.assertEqual(len(DATA['students']), 144)
        self.assertEqual(sum(x['motion'] for x in DATA['students']), 105)
        self.assertEqual(len({s['id'] for s in DATA['students']}), 144)
        for s, unit in zip(DATA['students'], expected, strict=True):
            for field in ('key', 'name', 'id', 'motion'):
                self.assertEqual(s[field], unit[field])
            self.assertEqual(SKILLS[s['primary']]['name'], unit['title'])
        self.assertCountEqual([k for _, k, _ in records(DATA)], SKILLS.keys())

    def test_timeline_and_effect_references(self):
        self.assertEqual(len(SKILLS), 147)
        for key, skill in SKILLS.items():
            with self.subTest(group=key):
                self.assertEqual(len(skill['cost']), 5)
                self.assertEqual(len(skill['levelIds']), 5)
                entities = skill['entities']
                indexes = range(len(entities))
                self.assertIn(skill['main'], indexes)
                if 'choices' in skill:
                    self.assertFalse(skill['events'])
                    self.assertIsNone(skill['duration'])
                    self.assertTrue(all(SKILLS[c]['events'] for c in skill['choices']))
                else:
                    self.assertEqual(skill['events'][-1]['phase'], 'end')
                    self.assertEqual(skill['events'][-1]['frame'], skill['duration'])
                    self.assertTrue(any(e['phase'] == 'release' for e in skill['events']))
                for obj in [skill, *entities]:
                    for ref in obj.get('children', {}).values():
                        self.assertIn(ref, indexes)
                    for e in obj.get('events', []):
                        self.assertGreaterEqual(e['frame'], 0)
                        if obj is skill:
                            self.assertLessEqual(e['frame'], skill['duration'])
                        if e['phase'] == 'release' or e['entity'] is not None:
                            self.assertIn(e['entity'], indexes)
                    for a in obj.get('actions', []):
                        for ref in a['effects']:
                            self.assertIn(ref, DATA['effects'])
                if skill['visual']:
                    self.assertNotIn('PrefabPath', str(skill['visual']))
        for effect in DATA['effects'].values():
            self.assertEqual(len(effect['types']), 5)
            self.assertEqual(len(effect['templates']), 5)
            for values in effect.get('byLevel', {}).values():
                self.assertEqual(len(values), 5)
            for ref in effect.get('links', []):
                self.assertIn(ref, DATA['effects'])

    def test_release_and_collision(self):
        shiroko = SKILLS['ShirokoEx01']
        shots = [e for e in shiroko['events'] if e['phase'] == 'release']
        self.assertEqual([e['frame'] for e in shots], [78,82,88,93,101,107,114,120,126,130])
        self.assertEqual(sum(e['weight'] for e in shots), 10000)
        self.assertTrue(all(shiroko['entities'][e['entity']]['Speed'] == 800 for e in shots))
        fan = SKILLS['HinaEx01']['entities'][0]
        self.assertEqual((fan['Degree'], fan['Radius'], fan['HitFrames']), (30,1100,[1,6,11]))
        self.assertEqual(fan['CollisionProperty']['TransformCount'], 3)

    def test_separate_clocks(self):
        mika = SKILLS['CH0069Ex01']
        event = next(e for e in mika['events'] if e['weight'] == 5000)
        self.assertEqual(event['frame'], 32)
        children = mika['entities'][event['entity']]['events']
        self.assertEqual([(e['frame'], e['weight']) for e in children], [(5,0),(92,5000)])
        mutsuki = SKILLS['MutsukiEx01']
        projectile = mutsuki['entities'][mutsuki['events'][0]['entity']]
        area = mutsuki['entities'][projectile['children']['AreaSpawnerData']]
        self.assertEqual([e['frame'] for e in area['events']], [20,35,38])
        self.assertTrue(all(mutsuki['entities'][e['entity']]['Radius'] == 125 for e in area['events']))

    def test_variants_and_levels(self):
        self.assertEqual(SKILLS['CH0166SelectEx01']['choices'], ['CH0166Ex01', 'CH0166Ex02'])
        self.assertIsNone(SKILLS['CH0166Ex02']['visual'])
        toki = next(x for x in DATA['students'] if x['key'] == 'toki')
        self.assertEqual(toki['forms']['1'], [None, 'CH0187Ex02'])
        self.assertEqual(DATA['effects']['Chinatsu_Ex01_Effect02']['types'],
                         ['Dummy', 'Dummy', 'Dispel', 'Dispel', 'Dispel'])
        self.assertEqual(DATA['effects']['Yuuka_Ex01_Effect01']['byLevel']['Duration'],
                         [15000,15000,20000,20000,25000])

    def test_github_view(self):
        report = markdown(DATA)
        self.assertEqual(report.count('\n## '), 144)
        for group in SKILLS:
            self.assertEqual(report.count(f'`{group}`'), 1)
        self.assertIn('발동 10회 · 78, 82, 88, 93, 101, 107, 114, 120, 126, 130', report)
        self.assertIn('선택 가능 기술', report)
        self.assertEqual(report.count('변신 후'), 1)
        self.assertEqual(report, (SOURCE.parents[3] / 'docs/PC-EX.md').read_text(encoding='utf-8'))

    def test_sqlite(self):
        with TemporaryDirectory() as root:
            path = Path(root) / 'test.sqlite'
            database(DATA, path)
            db = sqlite3.connect(path)
            self.addCleanup(db.close)
            self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))
            self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(), [])
            self.assertEqual(db.execute('SELECT count(*) FROM releases').fetchone(), (565,))
            self.assertEqual(db.execute('SELECT count(*) FROM effects').fetchone(), (397*5,))
            self.assertEqual(db.execute('SELECT count(*) FROM visual_cues').fetchone(), (590,))
            shields = db.execute("SELECT unit_key FROM skill_effects WHERE level=5 AND kind='Shield'")
            self.assertCountEqual([k for k, in shields], ['yuuka','mari','kaede','kotori','kurumi'])


if __name__ == '__main__':
    unittest.main()
