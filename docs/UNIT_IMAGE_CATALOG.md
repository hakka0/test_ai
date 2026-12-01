# 블루 아카이브 유닛 이미지 카탈로그

기존 툰 20명과 추가 124명의 기본 이미지는 `bachess/public/units/students/`에 있습니다. 학생 이미지 ID로 전투 시트와 초상화를 찾을 수 있습니다.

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

PC 학생 144명의 EX 이름은 학생 ID로 한국어 위키 자료와 대조했습니다. SchaleDB 한국어 보관본과 한국어 원문 데이터는 전체 대조에, 가게더는 표기 차이와 추가 EX 단계의 확인에 사용했습니다. 상점 툴팁, 학생 정보, 시전 알림은 같은 이름을 표시합니다. [SchaleDB 한국어 보관본](https://github.com/SchaleDB/SchaleDB/blob/main/data/kr/students.json) · [가게더 한국어 학생 목록](https://gagether.wiki/ko/games/bluearchive/characters?region=kr) · [한국어 원문 기준 데이터](https://github.com/arisu-archive/bluearchive-data/tree/c99245ef2a88a4dc872703538fb9a0ae69a06bf9/ExcelDB)

- 아루의 후속 폭발과 코하루의 피해·회복은 첫 착탄 위치를 공유합니다. 치히로는 중장갑에만 기절을 적용하고, 나기사는 경장갑의 방어를 먼저 낮춥니다. 히비키의 다섯 원은 피해가 겹칠 수 있고, 키쿄의 십자 범위는 경고와 판정이 같은 좌표를 사용합니다. [아루](https://gagether.wiki/ko/games/bluearchive/characters/10000?region=kr) · [치히로](https://gagether.wiki/ko/games/bluearchive/characters/20013?region=kr)
- 케이의 증폭 범위는 진입·이탈을 계속 판정합니다. 라브는 자동 선택으로 헬멧단을 최대 3명까지 소환하며, 소환 한도에 도달하면 가까운 적 사이에 연쇄 공격을 사용합니다. 토키는 변신 후 세 번의 EX 공격을 사용하면 해제됩니다. [케이](https://gagether.wiki/ko/games/bluearchive/characters/10135?region=kr) · [라브](https://gagether.wiki/ko/games/bluearchive/characters/16018?region=kr) · [토키](https://gagether.wiki/ko/games/bluearchive/characters/10062?region=kr)

판정 단위와 피해량·지속 시간은 샬레 오토 배틀의 보드와 전투 길이에 맞춰 환산했습니다. 수동 위치 지정은 자동 대상 선택으로, 코스트 추가 소모와 카드 순환은 충전 및 다음 EX의 마나 규칙으로 표현했습니다. 원작 컷인 없이 게임 캔버스에서 전기, 광선, 포격, 연막과 회복 등의 효과를 그립니다.

PC판은 경기를 시작하기 전에 초상화와 전장 시트를 내려받아 브라우저 캐시에 저장합니다. 캐시 저장을 사용할 수 없는 환경에서는 열린 탭에서 내려받은 파일을 사용합니다. 512px 프레임은 학생이 대기석이나 전장에 나타날 때 보드 표시용 256px 캔버스로 잘라 사용합니다. 이전 편집기 데이터의 이름·소속·무기가 예전 표시와 일치하는 혼용 항목은 당시 화면에 표시된 학생에게 이어집니다.

## 게임 이미지와 검증 자료

| 경로 | 내용 |
| --- | --- |
| [학생 시트](../bachess/public/units/students/sheets/) | 기존 20명의 768×512px 시트와 추가 124명의 1536×1024px 시트 |
| [학생 아이콘](../bachess/public/units/students/icons/) | 기존 20명의 256×256px 초상화와 추가 124명의 512×512px 초상화 |
| [미니언](../bachess/public/units/minions/) | 별빛 전술 연습판 Pages 빌드용 드론과 포탑 |
| [추가 학생 대응표](unit-art/expansion-students.json) | 학생 ID, 한국어·영어 이름, 출처 URL, 시트와 아이콘 경로 |
| [추가 학생 검수 요약](unit-art/expansion-import.json) | 전달 ZIP의 해시, 등록 수량과 파일 검사 결과 |
| [기존 툰 이미지 출처](unit-art/toon-archive-source.json) | 툰 PNG 42개의 크기와 해시 |

전투 시트는 3열×2행입니다. 윗줄은 앞모습, 아랫줄은 뒷모습이며 화면 기준으로 왼쪽·가운데·오른쪽 순서입니다. 학생 대응표의 이미지 경로는 `bachess/public/units/students/` 기준입니다.

방향이 잘못된 52명의 프레임 80개를 다시 생성했습니다. 6명의 7개 행은 좌우 칸을 교환했습니다. 이때의 미리보기, 작업 중 기록, 검수 이미지와 상세 결과는 이미지 등록 당시 커밋에서 확인할 수 있습니다. [추가 학생 이미지 등록 기록](https://github.com/hakka0/test_ai/tree/68ccfb63590326a18ae00cb9b6062888f42df2a2/bachess/public/units/bluearchive-expansion)
