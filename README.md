# 샬레 오토 배틀

[게임 시작](https://hakka0.github.io/test_ai/) · [플레이 안내](bachess/README.md) · [학생 144명과 이미지 출처](docs/UNIT_IMAGE_CATALOG.md)

브라우저에서 사용자 1명과 봇 7명이 대전하는 비공식 팬게임입니다. PC에서 **PVP 대전 시작**을 누르면 이미지가 준비됩니다. 상점에서 학생을 구매하고 전장에 배치한 뒤 **준비 완료**를 누르세요.

## 로컬 실행

저장소 루트에서 Python 3으로 정적 파일 서버를 실행합니다.

```sh
python3 -m http.server 3000 --bind 127.0.0.1 --directory bachess/public
```

[로컬 게임](http://127.0.0.1:3000/)을 열어 플레이합니다. 처음에는 PC 기본 이미지 295개를 읽으므로 로딩에 시간이 걸릴 수 있습니다.

[PC EX 스킬 훈련장](http://127.0.0.1:3000/ex-lab.html)에서 [전투 모션을 확인한 학생 105명](docs/EX_MOTION.md)과 히비키·세리나의 기본 EX를 시험할 수 있습니다. 기체를 드래그해 배치를 바꾸고 시간 막대로 착탄 전후를 비교하세요. [훈련장 사용법](docs/MAIN_INTERFACE.md#pc-ex-스킬-훈련장)

## 개발 및 검증

- [bachess/public/](bachess/public/)에 게임 화면, 전투 규칙, 학생 데이터와 이미지가 있습니다.
- [PC 편집기](https://github.com/hakka0/ch_gui)의 게임 경로는 이 저장소의 루트입니다. [편집 데이터 경로](bachess/README.md#pc-유닛-데이터)를 참고하세요.
- [화면과 조작](docs/MAIN_INTERFACE.md) · [EX 스킬 환산](docs/PC_EX_EFFECT_CONVERSIONS.md) · [향후 계획](docs/PLANNED_FEATURES.md)
- [자동 검증 기록](docs/VALIDATION.md) · [화면 검증 기록](docs/SCREEN_QA.md)

Node.js 22.12 이상에서 별도 패키지 설치 없이 아래 명령을 실행할 수 있습니다.

```sh
node --test bachess/tools/test-*.mjs
node bachess/tools/check-toon-zip.mjs
```

## GitHub Pages

[배포 워크플로](.github/workflows/pages.yml)는 `main`에서 `bachess/public/`, `bachess/tools/version-pages.mjs` 또는 워크플로 자체가 바뀔 때 실행됩니다. GitHub Actions에서 수동으로도 실행할 수 있습니다. 게임의 JavaScript 문법을 검사한 뒤 공개 폴더를 복사하고 모듈 주소에 커밋을 붙입니다. [현재 배포된 커밋](https://hakka0.github.io/test_ai/source-version.json)은 문서만 변경했을 때 그대로 유지됩니다.

## 이전 프로젝트

[별빛 전술 보관 브랜치](https://github.com/hakka0/test_ai/tree/archive/legacy-autochess)에는 예전 연습판, 2인 대전 서버, 개발 도구와 [당시 화면 기록](https://github.com/hakka0/test_ai/tree/11c37f8f9627aea7328084c8c22a9dc727c34cf6/docs/screenshots)이 있습니다. 이전 프로젝트를 실행하려면 해당 브랜치의 [실행 안내](https://github.com/hakka0/test_ai/blob/11c37f8f9627aea7328084c8c22a9dc727c34cf6/README.md#별빛-전술-로컬-개발)를 참고하세요.
