# PDF 기반 장비 툰 일러스트 — 2026-12-10

사용자가 제공한 3쪽 PDF의 애용품 55종과 기본 장비 10종을 게임의 기존 장비/학생과 같은 화풍으로 제작했습니다. [이미지 묶음과 사용법](../../../bachess/public/equipment/expansion/README.md), [브라우저 도감](../../../bachess/public/equipment/expansion/index.html), [전체 메타데이터](../../../bachess/public/equipment/expansion/manifest.json), [조합 CSV](../../../bachess/public/equipment/expansion/recipes-55.csv).

PDF의 이름·캐릭터 ID·조합 번호를 유지합니다. 상위 55종은 모두 다른 캐릭터의 애용품이며, 같은 재료 조합 10쌍을 포함합니다. 예비인 우미카의 인형은 제외합니다. 기본 10종의 게임 내 능력치와 전체 55개 조합의 경기 적용은 별도이며 이번 변경은 이미지·대응표·검토용 도감입니다.

## 검증

- 기본 10종 + 상위 55종 = 서로 다른 투명 배경 PNG 65개, 각 256×256. 가장자리 투명 여백 25px 이상.
- 10종의 순서 없는 중복 조합 55개와 실제 재료 배정이 완전히 일치합니다. 같은 재료 10쌍, 서로 다른 재료 45쌍입니다.
- 제공 PDF에서 추출한 55개 이름과 캐릭터 ID는 확인된 SchaleDB 데이터의 애용품 이름과 모두 일치합니다. 그림 제작은 PDF 속 이미지에 근거했습니다.
- 모든 개별 PNG는 스프라이트의 해당 프레임과 픽셀 단위로 일치합니다. 65개 이미지 해시는 서로 다릅니다.
- Chromium 1400×1000·1024×768에서 65개 이미지 로딩, 종류/재료/이름 필터, 상세의 캐릭터/조합, PNG 저장과 Escape 닫기를 확인했습니다. JS/HTTP 오류와 가로 넘침이 없었습니다.
- 인쇄용 A4 PDF 4쪽을 내보내고 기본 10종 및 상위 01~20/21~40/41~55의 그림과 한글 이름을 확인했습니다.
- [화면 및 측정](../../screenshots/equipment-pdf55/results.json).

## 55종 대응표

| 번호 | 조합 | 애용품 | 캐릭터 | PNG |
| --- | --- | --- | --- | --- |
| 01 | 모자 + 모자 | 학생들의 감사장 | 카호 | `advanced/bond_01.png` |
| 02 | 모자 + 머리핀 | 복각 한정판 콜렉션 | 모미지 | `advanced/bond_02.png` |
| 03 | 모자 + 목걸이 | 휴대용 게임기 | 미도리 | `advanced/bond_03.png` |
| 04 | 모자 + 배지 | 시로코의 드론 | 시로코 | `advanced/bond_04.png` |
| 05 | 모자 + 가방 | 해진 명찰 | 미야코 | `advanced/bond_05.png` |
| 06 | 모자 + 장갑 | 화려한 꽃무늬 양산 | 와카모(수영복) | `advanced/bond_06.png` |
| 07 | 모자 + 시계 | 네루의 스카잔 | 네루 | `advanced/bond_07.png` |
| 08 | 모자 + 신발 | 사오리의 마스크 | 사오리 | `advanced/bond_08.png` |
| 09 | 모자 + 부적 | 새드 버니 보온병 | 미유 | `advanced/bond_09.png` |
| 10 | 모자 + 팔토시 | 케이스에 담긴 낡은 게임기 | 모모이 | `advanced/bond_10.png` |
| 11 | 머리핀 + 머리핀 | 비밀 버킷리스트 | 노노미 | `advanced/bond_11.png` |
| 12 | 머리핀 + 목걸이 | 하나에의 선물 주머니 | 하나에(크리스마스) | `advanced/bond_12.png` |
| 13 | 머리핀 + 배지 | 메이드 머리띠 | 아리스(메이드) | `advanced/bond_13.png` |
| 14 | 머리핀 + 가방 | 낡은 정의실현부 명부 | 하스미 | `advanced/bond_14.png` |
| 15 | 머리핀 + 장갑 | 고성능 헤드셋 | 토키 | `advanced/bond_15.png` |
| 16 | 머리핀 + 시계 | 모모프렌즈 스페셜 티포트 | 히후미(수영복) | `advanced/bond_16.png` |
| 17 | 머리핀 + 신발 | 유우카의 함수 계산기 | 유우카 | `advanced/bond_17.png` |
| 18 | 머리핀 + 부적 | 어디서든 입장권 | 호시노 | `advanced/bond_18.png` |
| 19 | 머리핀 + 팔토시 | 마이스터의 고글 | 히비키 | `advanced/bond_19.png` |
| 20 | 목걸이 + 목걸이 | 보물 가득 파우치 | 치세(수영복) | `advanced/bond_20.png` |
| 21 | 목걸이 + 배지 | 아테나 3호 | 하레 | `advanced/bond_21.png` |
| 22 | 목걸이 + 가방 | 행운의 모형 핫도그 | 이즈미 | `advanced/bond_22.png` |
| 23 | 목걸이 + 장갑 | 사야의 스케이트보드 | 사야(사복) | `advanced/bond_23.png` |
| 24 | 목걸이 + 시계 | 꿈이 담긴 벚꽃색 앞치마 | 미모리 | `advanced/bond_24.png` |
| 25 | 목걸이 + 신발 | 바람이 오는 소리 | 치세 | `advanced/bond_25.png` |
| 26 | 목걸이 + 부적 | 패트롤 헤드폰 | 스즈미 | `advanced/bond_26.png` |
| 27 | 목걸이 + 팔토시 | 물품 관리대장 | 히나타 | `advanced/bond_27.png` |
| 28 | 배지 + 배지 | 손때 묻은 다구 세트 | 시즈코 | `advanced/bond_28.png` |
| 29 | 배지 + 가방 | 히나의 선도부 완장 | 히나 | `advanced/bond_29.png` |
| 30 | 배지 + 장갑 | 비밀을 감추는 여우 가면 | 와카모 | `advanced/bond_30.png` |
| 31 | 배지 + 시계 | 세리카의 스포츠백 | 세리카 | `advanced/bond_31.png` |
| 32 | 배지 + 신발 | 맛집 순방 수첩 | 준코 | `advanced/bond_32.png` |
| 33 | 배지 + 부적 | 이야기로 배우는 속담과 사자성어 | 마시로 | `advanced/bond_33.png` |
| 34 | 배지 + 팔토시 | 초냉각 선풍기 | 에이미 | `advanced/bond_34.png` |
| 35 | 가방 + 가방 | 마이스터의 공구 세트 | 우타하 | `advanced/bond_35.png` |
| 36 | 가방 + 장갑 | 단정한 흰색 코사지 | 마리 | `advanced/bond_36.png` |
| 37 | 가방 + 시계 | 보들보들 담요 | 이오리(수영복) | `advanced/bond_37.png` |
| 38 | 가방 + 신발 | 나무 조각상 | 미사키 | `advanced/bond_38.png` |
| 39 | 가방 + 부적 | 아루의 엄청 귀중한 지갑 | 아루 | `advanced/bond_39.png` |
| 40 | 가방 + 팔토시 | 츠루기의 특별한 상자 | 츠루기 | `advanced/bond_40.png` |
| 41 | 장갑 + 장갑 | 목욕 보좌관 | 체리노(온천) | `advanced/bond_41.png` |
| 42 | 장갑 + 시계 | 무시퀸 카드 프로텍터 | 카에데 | `advanced/bond_42.png` |
| 43 | 장갑 + 신발 | 디저트 약탈자 | 요시미 | `advanced/bond_43.png` |
| 44 | 장갑 + 부적 | 나비 모양 날개 장식 | 하루나(체육복) | `advanced/bond_44.png` |
| 45 | 장갑 + 팔토시 | 선도부 비품용 튜브 | 히나(수영복) | `advanced/bond_45.png` |
| 46 | 시계 + 시계 | SRT 기초교범 | 사키 | `advanced/bond_46.png` |
| 47 | 시계 + 신발 | 승부 동전 | 코유키 | `advanced/bond_47.png` |
| 48 | 시계 + 부적 | 모래주머니 | 스미레 | `advanced/bond_48.png` |
| 49 | 시계 + 팔토시 | 토끼꼬리 수류탄 | 아스나(바니걸) | `advanced/bond_49.png` |
| 50 | 신발 + 신발 | 눈물 안경 | 코토리 | `advanced/bond_50.png` |
| 51 | 신발 + 부적 | 한여름의 아이스박스 | 이즈미(수영복) | `advanced/bond_51.png` |
| 52 | 신발 + 팔토시 | 청춘의 하얀 리본 | 렌게 | `advanced/bond_52.png` |
| 53 | 부적 + 부적 | 수상한 고전문학 | 하나코 | `advanced/bond_53.png` |
| 54 | 부적 + 팔토시 | 치나츠의 의학가방 | 치나츠 | `advanced/bond_54.png` |
| 55 | 팔토시 + 팔토시 | 슌의 어린시절 추억 | 슌(어린이) | `advanced/bond_55.png` |
