# 블루 아카이브 유닛 이미지 카탈로그

2026-12-01에 추가 학생 124명의 최종 이미지 묶음을 저장소에 등록했습니다.
기존 20명의 툰 이미지는 `bachess/public/units/toon-pixel-test-20261117/`에 있고,
추가 124명은 `bachess/public/units/bluearchive-expansion/`에 있습니다.

## PC판 상점과 전투 연결

기존 툰 20명과 추가 이미지 124명을 학생 ID로 대조해 144명을 PC 상점과 봇 편성에 등록했습니다. 한국어·영어 이름과 이미지 파일의 짝을 [PC 학생 데이터](../bachess/public/js/pc-students.js)에 기록했습니다. 세리카와 이즈나, 하스미와 와카모처럼 예전 카탈로그에서 ID가 다른 학생의 이미지에 연결됐던 항목을 각각의 학생으로 분리했습니다. 아리스의 기존 내부 키 `alice`에는 `aris` 이미지를 연결합니다.

혼용됐던 일곱 항목은 아래와 같습니다. 이제 양쪽 학생이 각각 해당 초상화와 시트를 사용합니다.

| 기존 유닛 키 | 예전에 연결된 다른 학생 |
| --- | --- |
| `serika` 세리카 | 이즈나 |
| `hanako` 하나코 | 나츠 |
| `momoi` 모모이 | 마키 |
| `mutsuki` 무츠키 | 네루 |
| `kayoko` 카요코 | 하루나 |
| `hasumi` 하스미 | 와카모 |
| `mari` 마리 | 히후미 |

SchaleDB의 이미지 목록과 공개 한국어·영어 보관본을 기준으로 학생 ID를 확인했습니다. 최신 SchaleDB에 대한 직접 접근이 제한되어 GAGETHER로 학생 정보와 EX 기술을 대조하고, 모든 학생의 동일한 능력치 기준을 얻기 위해 Global 공개 자료의 레벨 100 성장 공식 기준값을 사용했습니다. 장비, 인연, 별 등급 보너스를 더하기 전 값입니다. [SchaleDB 학생 목록](https://schaledb.com/student) · [SchaleDB 한국어 보관본](https://github.com/SchaleDB/SchaleDB/blob/main/data/kr/students.json) · [SchaleDB 영어 보관본](https://github.com/SchaleDB/SchaleDB/blob/main/data/en/students.json) · [GAGETHER 학생 목록](https://gagether.wiki/en/games/bluearchive/characters?region=kr) · [Global 자료 기준 커밋](https://github.com/arisu-archive/bluearchive-data/tree/c99245ef2a88a4dc872703538fb9a0ae69a06bf9/ExcelDB)

### 능력치 환산

- **체력**은 원본 체력을 같은 총기의 원본 체력 중앙값으로 나눈 뒤 600을 곱하고 정수로 반올림합니다.
- **공격력**은 원본 공격력을 같은 총기의 원본 공격력 중앙값으로 나눈 뒤 총기별 기준 공격력을 곱하고 소수 첫째 자리까지 반올림합니다.
- **방어력**은 원본 방어 수치 25당 샬레 오토 배틀의 기본 피해 감소율 1%p로 환산합니다. 반올림 때문에 최종 기본 피해 감소율에는 최대 0.5%p 차이가 생깁니다.
- **사거리와 공격 속도**는 총기 유형별 상수를 사용합니다. 표는 1성 기본값이며 장비와 시너지는 전투 중 별도로 적용됩니다.

| 총기 | 인원 | 사거리(칸) | 공격 속도(회/초) | 체력 범위 | 공격력 범위 | 기본 피해 감소율 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| SG 샷건 | 16 | 1 | 0.75 | 252–780 | 33.8–169.9 | 7–44% |
| SMG 기관단총 | 19 | 2 | 2.10 | 297–896 | 18.8–43.8 | 4–41% |
| AR 돌격소총 | 31 | 3 | 1.15 | 402–629 | 28.6–54.7 | 4–16% |
| HG 권총 | 33 | 3 | 1.05 | 397–726 | 19.2–82.4 | 4–26% |
| MG 기관총 | 10 | 4 | 2.40 | 507–612 | 17.3–32.2 | 18–20% |
| SR 저격총 | 23 | 6 | 0.55 | 439–721 | 50.2–107.4 | 4–15% |
| GL 유탄발사기 | 5 | 4 | 0.80 | 431–639 | 35.5–83.6 | 4–5% |
| RL 로켓발사기 | 3 | 5 | 0.60 | 599–603 | 54.4–89.7 | 5% |
| RG 레일건 | 2 | 6 | 0.60 | 590–610 | 65.5–74.5 | 16–17% |
| MT 박격포 | 1 | 5 | 0.65 | 600 | 59.0 | 19% |
| FT 화염방사기 | 1 | 2 | 2.00 | 600 | 28.0 | 31% |

### 스킬과 표시

144명의 스킬은 EX 기술의 전투 역할을 샬레 오토 배틀의 마나, 칸 단위 판정, 발동 규칙과 자체 이펙트에 맞춰 구성했습니다. 아루는 단일 공격 후 같은 위치에서 범위 폭발을 일으킵니다. 코하루의 투척은 같은 곳의 적에게 피해를 주고 아군을 회복합니다. 와카모의 표식은 아군이 준 피해를 누적한 뒤 폭발하며, 히후미의 유인 장치는 일정 시간 적의 공격을 끌어당깁니다. 대상 지정, 지속 시간, 자원 소비 방식은 자동 전투에 맞췄습니다. 지형·장갑 조건, 카드 복제, 여러 배치물을 고르는 등의 특수 행동은 현재 엔진으로 구현할 수 있는 가까운 동작으로 바꿨습니다. [아루 EX 자료](https://gagether.wiki/en/games/bluearchive/characters/10000) · [라브 EX 자료](https://gagether.wiki/en/games/bluearchive/characters/16018?region=kr)

추가 초상화와 전장 시트는 필요한 학생을 볼 때 불러옵니다. 512px 프레임을 잘라 보드 표시용 256px 캔버스에 저장합니다. 이전 편집기 데이터의 이름·소속·무기가 예전 표시와 일치하는 혼용 항목은 당시 화면에 표시된 학생에게 이어집니다.

## 추가 학생 파일

| 경로 | 내용 |
| --- | --- |
| [sheets/](../bachess/public/units/bluearchive-expansion/sheets/) | 124명의 1536×1024px 투명 RGBA 시트 |
| [icons/](../bachess/public/units/bluearchive-expansion/icons/) | 시트 위 중앙에서 추출한 512×512px 정면 아이콘 124장 |
| [manifest.json](../bachess/public/units/bluearchive-expansion/manifest.json) | 학생 ID, 이름, 이미지 경로, 기본 의상 참조 URL |
| [students.csv](../bachess/public/units/bluearchive-expansion/students.csv) | 한글 이름과 파일의 대응표 |
| [preview-all.png](../bachess/public/units/bluearchive-expansion/preview-all.png) | 추가 학생 124명 전체 미리보기 |
| [previews/](../bachess/public/units/bluearchive-expansion/previews/) | 정면과 전장 표시 크기의 비교 |
| [direction-repair/](../bachess/public/units/bluearchive-expansion/direction-repair/) | 52명의 방향 수정 이력, 전후 비교와 최종 검수 이미지 |
| [repository-import.json](../bachess/public/units/bluearchive-expansion/repository-import.json) | 전달 ZIP 해시, 등록 범위와 파일 검사 결과 |

전장 시트 한 칸은 **512×512px**입니다. 화면 기준 윗줄은 앞 왼쪽 / 앞 중앙 / 앞 오른쪽,
아랫줄은 뒤 왼쪽 / 뒤 중앙 / 뒤 오른쪽입니다. 기존 20명 시트의 256px 프레임과 크기가 다르므로
이 추가 시트를 렌더러나 편집기에 연결할 때 프레임 크기를 512px로 지정해야 합니다.

이번 등록에는 이미지 269개(시트 124장, 아이콘 124장, 미리보기·비교 21장)가 포함됩니다.
방향 오류가 확인된 52명의 80개 프레임을 다시 생성한 최종본을 사용했습니다.
그 외 72명의 그림은 이전 전달본을 유지했으며, 판단이 모호했던 13명은 이번 52명의 수정 범위에 포함되지 않습니다.

이미지 아카이브 등록 당시에는 플레이 가능한 학생 등록이 별도 작업이었습니다.
실제 PC 학생의 능력치·스킬·상점 구성은 `bachess/public/js/data.js`와 `unit-edits.js`에서 관리합니다.
이 변경의 범위는 이미지 파일과 출처·검수 자료의 저장소 등록입니다.

## 검사

- 전달한 `bluearchive-base-students-124-direction-fixed.zip`의 이미지 269개가 저장소 복사본과 같은 SHA-256인지 확인했습니다. CSV 3개의 줄바꿈은 저장소 형식에 맞춰 LF로 정리했고, 나머지 출처 파일도 전달본과 일치합니다.
- 124개 시트와 744개 프레임의 크기·RGBA 모드·투명도·잘림 여백, 정면 아이콘 124개의 픽셀 일치를 확인했습니다.
- 방향 수정 52명의 최종 시트 해시가 생성 단계의 검수 기록과 같은지 확인했습니다.
- `node bachess/tools/check-toon-zip.mjs`로 기존 학생 20명의 PNG 42개와 방향 프레임 120개 검사를 통과했습니다.
