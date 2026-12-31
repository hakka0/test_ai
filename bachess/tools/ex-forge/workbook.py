"""Assemble a filterable Korean workbook from the exported PC trial data."""
import csv
import json
import sys
from pathlib import Path

from openpyxl import Workbook
from openpyxl.formatting.rule import DataBarRule
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

folder = Path(sys.argv[1])
db = json.loads((folder / 'EX-Pixel-values.json').read_text(encoding='utf8'))
book = Workbook()
book.remove(book.active)


def table(title, header, data, widths, color, freeze='C2'):
    sheet = book.create_sheet(title)
    sheet.sheet_view.showGridLines = False
    sheet.sheet_properties.tabColor = color
    sheet.freeze_panes = freeze
    sheet.append(header)
    for row in data:
        sheet.append(row)
    sheet.auto_filter.ref = sheet.dimensions
    assert len(widths) == sheet.max_column
    for i, size in enumerate(widths, 1):
        sheet.column_dimensions[get_column_letter(i)].width = size
    for n, row in enumerate(sheet.rows, 1):
        sheet.row_dimensions[n].height = 34 if n == 1 else 32
        fill = color if n == 1 else ('EFF6FB' if n % 2 == 0 else 'FFFFFF')
        for c in row:
            c.fill = PatternFill('solid', fgColor=fill)
            c.font = Font(name='맑은 고딕', size=10, bold=n == 1 or c.column == 1,
                          color='FFFFFF' if n == 1 else '143350')
            c.alignment = Alignment(vertical='center', wrap_text=True, indent=1)
            if isinstance(c.value, float):
                c.number_format = '0.0####'
    return sheet


table('읽는 법', ['도트 EX', 'PC 훈련장의 수치와 판정 기준'], [
    ['대상', '기본 학생 81명 · EX 82개. 토키 장갑 전환과 변신 후 관통 사격을 분리했습니다.'],
    ['성급별 결과', '1~3성 기본 배치 246건에 코유키 폭탄과 네루 저체력 조건 9건을 더했습니다.'],
    ['피해', '장비와 시너지 없이 방어력 0, 체력 4,000인 표적에게 EX 한 번으로 입힌 총피해입니다. 적중한 대상 수를 함께 확인하세요.'],
    ['표시값', '회복과 보호막은 각 이벤트를 반올림한 합계입니다. 피격 회복과 표식은 추가 공격이 없으면 수치가 0일 수 있습니다.'],
    ['계수', '단계별 효과에서 공격력 계수 1은 공격력 100%입니다. 기본 피해에 성급 배율, 방어, 치명타, 대상별 보정 등을 적용합니다.'],
    ['범위', '반경과 길이, 폭은 칸 수입니다. 연쇄의 반경은 다음 대상을 찾는 거리입니다.'],
    ['시간', '단계별 효과의 전투 초는 시전 이후 경과 시간입니다. 실제 훈련은 1틱에 시작합니다. 1틱은 1/60초입니다.'],
    ['근거', '원본 EX 레벨별 값은 함께 제공한 EX-81.zip에서 확인하세요. 이 파일은 오토체스 수치입니다. 아즈사와 히후미의 연타 간격은 추정값입니다.'],
    ['그림', '키로 actors와 ranges의 PNG를 찾을 수 있습니다. 도트 프레임은 기존 학생 그림을 바탕으로 새로 그렸습니다. 소환체 상세는 제외했습니다.']
], [21, 100], '143350', 'B2')

with (folder / 'EX-Pixel-values.csv').open(encoding='utf-8-sig') as f:
    header, *summary = csv.reader(f)
for row in summary:
    for col in [5, *range(7, 24)]:
        x = float(row[col])
        row[col] = int(x) if x.is_integer() else x
sheet = table('성급별 결과', header, summary,
              [16,20,36,21,22,10,16,19,17,20,22,25,16,13,14,14,13,14,14,13,12,16,16,18,30,53,29], '145981')
for col, color in [('H','7FD4F2'),('K','77E1BD'),('L','B7AFFB')]:
    sheet.conditional_formatting.add(f'{col}2:{col}{len(summary)+1}', DataBarRule(
        start_type='num', start_value=0, end_type='max', color=color))

shapes = dict(single='단일', circle='원형', line='직선', cone='부채꼴', chain='연쇄', cluster='다중 원형', cross='십자')
teams = dict(self='자신', ally='아군', enemy='적군', otherAlly='다른 아군')
kinds = dict(damage='피해', healthDamage='체력 비례 피해', heal='회복', shield='보호막', control='제어',
             focus='집중 공격', mark='표식', cleanse='정화', strain='체력 소모', healOnHit='피격 회복',
             adjust='능력치 변경', periodic='지속 효과', aura='영역 효과')
basis = {'release':'발동', 'internal':'내부 타격', 'delayed-child':'지연 후속', 'estimated':'간격 추정', 'board':'기존 전투 간격'}
rows, art, events = [], [], []
for key, s in db['skills'].items():
    ref = s['reference']
    art.append([s['name'], key, s['skill']['name'], s['plan']['label'], ref['group'], ref['video'],
                next(iter(ref['clips'].values()), '자료 없음'), s['impactRow'], ' · '.join(ref['common'])])
    for result in s['results']:
        for log in result['displayLog']:
            idx = log['unit']
            unit = result['initial'][idx]
            events.append([s['name'], key, result['star'], result['condition'], log['tick'],
                           round(log['tick']/60, 5), '시전자' if idx == 0 else '적' if unit['team'] else '아군',
                           idx, log['type'], log['amount'], log.get('damage')])
    for ri, rule in enumerate(s['skill']['rules']):
        variant = next((r['condition'] for r in s['results'] if r['ruleIndex'] == ri), '예비 규칙')
        for index, step in enumerate(rule['steps'], 1):
            t = step['target']
            shape = t['shape']
            for e in step['effects']:
                rows.append([s['name'], key, variant, index, round(step['atTick']/60, 5), basis[step['basis']],
                             teams[t['team']], shapes[shape], t['search'],
                             t['radius'] if shape in ('circle','chain','cluster') else None,
                             t['length'] if shape in ('cone','line','cross') else None,
                             t['width'] if shape in ('line','cross') else None, t['angle'] if shape=='cone' else None,
                             t['count'] if shape=='cluster' else None, t['limit'] or None, kinds[e['kind']],
                             e.get('stat',e.get('mode')), e.get('amount'), e.get('attack'), e.get('percent'),
                             e.get('duration'), e.get('interval'), e.get('critical'), e.get('pierce')])
table('단계별 효과', ['학생','키','조건','단계','전투 초','시점 근거','대상','범위','탐색','반경','길이','폭','각도','원 개수','대상 상한','효과','세부 유형','고정값','공격력 계수','비율(%)','지속 초','주기 초','치명 조건','관통(%)'],
      rows, [16,21,16,10,14,18,15,16,10,10,10,10,10,12,14,21,19,11,16,13,12,12,14,12], '117970')
table('타격과 회복 기록', ['학생','키','성급','조건','전투 틱','전투 초','대상','배치 번호','효과','표시값','실제 피해'],
      events, [16,21,10,16,13,14,15,15,15,13,21], '925329')
table('그림과 출처', ['학생','키','EX','연출','그룹','영상 위치(초)','EX 클립(초)','충격 시트 행','공용 이펙트 식별자'],
      art, [16,21,36,27,22,17,16,17,76], '5F5099')
book.save(folder / 'EX-Pixel.xlsx')
print(len(rows), 'effect rows')
