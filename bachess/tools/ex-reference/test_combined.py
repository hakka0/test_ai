"""Validate the distributed offline bundle without re-downloading source tables."""
import json
import re
import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from combine import HERE
from export import records

PACKAGE = HERE.parents[2] / 'docs' / 'EX-81.zip'


class CombinedEX(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with ZipFile(PACKAGE) as bundle:
            cls.data = json.loads(bundle.read('EX-81.json'))
            cls.page = bundle.read('EX-81.html').decode('utf8')
            cls.sql = bundle.read('EX-81.sqlite')

    def test_sources_and_identity(self):
        db = self.data
        roster = json.loads((HERE / 'video-motion.json').read_text(encoding='utf8'))
        self.assertEqual(len({s['id'] for s in db['students']}), 81)
        self.assertEqual(len(db['skills']), 82)
        self.assertEqual({s['id'] for s in db['students'] if s['role'] == '스페셜'}, {26001, 20014, 26004})
        self.assertEqual([s['second'] for s in db['students']], sorted(s['second'] for s in roster))
        for s, note in zip(db['students'], roster, strict=True):
            self.assertLess(s['second'], db['evidence']['durationSeconds'])
            self.assertGreater(s['clips'][s['move']], 0)
            self.assertGreater(s['clips'][s['attack']], 0)
            self.assertEqual(note, {k: s[k] for k in note})
        self.assertEqual(json.loads(self.page.split('id="dataset">')[1].split('</script>')[0]), db)

    def test_links_and_levels(self):
        db = self.data
        missing, linked, recovered, no_clip = set(), set(), set(), set()
        for s, group, g in records(db):
            self.assertEqual(len(g['description']), 5)
            self.assertNotIn('<?', ''.join(g['description']))
            self.assertEqual(g['wiki']['Duration'], g['duration'])
            if not g['exClips']:
                no_clip.add(s['name'])
            for clip in g['exClips']:
                self.assertIn(clip, s['clips'])
                self.assertTrue(re.fullmatch('Exs_?[0-9]*', clip))
            for eid in g['effectIds']:
                keys = db['effects'][eid]['common']
                self.assertEqual(len(keys), 5)
                for key in filter(None, keys):
                    if db['commonVisuals'][key]['resolved']:
                        linked.add(s['id'])
                        if not g['visual']['cues']:
                            recovered.add(s['id'])
                    else:
                        self.assertEqual(key, 'Buff_Dispel')
                        missing.add(s['id'])
        self.assertEqual(no_clip, {'시미코'})
        self.assertEqual((len(linked), len(recovered), len(missing)), (52, 14, 7))
        self.assertEqual(db['effects']['Hoshino_Ex01_Effect03']['common'],
                         [None, None] + ['CrowdControl_Stun'] * 3)
        self.assertEqual(db['skills']['CH0187Ex02']['exClips'], ['Exs02'])
        self.assertEqual(db['skills']['CH0187Ex01']['exClips'], ['Exs01'])
        self.assertNotIn('CH0077RidingEx01', db['skills'])

    def test_sqlite(self):
        with TemporaryDirectory() as work:
            path = Path(work) / "test.sqlite"
            path.write_bytes(self.sql)
            db = sqlite3.connect(path)
            try:
                self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))
                self.assertFalse(db.execute('PRAGMA foreign_key_check').fetchall())
                self.assertEqual(db.execute('SELECT COUNT(*) FROM ex_levels').fetchone(), (410,))
                self.assertEqual(db.execute('SELECT COUNT(*) FROM video_motion').fetchone(), (81,))
                self.assertEqual(db.execute("""
                    SELECT frame, visual_key FROM releases JOIN skill_effects USING(group_id)
                    JOIN effect_visuals USING(effect_id,level)
                    WHERE releases.unit_key='yuuka' AND level=5""").fetchall(), [(42, 'Buff_Shield_On')])
            finally:
                db.close()


if __name__ == '__main__':
    unittest.main()
