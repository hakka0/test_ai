# EX 이펙트 시트 빌드

게임을 실행할 때는 저장소의 `bachess/public/js/ex-atlas.js`를 사용합니다. 프레임을 바꿀 때만 다시 빌드하세요.

1. [Agent Sprite Forge](https://github.com/0x0funky/agent-sprite-forge)의 `skills/generate2dsprite/scripts/hibit_fx.py`가 있는 체크아웃을 준비합니다. 사용한 도구 버전은 1.1.2입니다. 해당 체크아웃의 `requirements.txt`로 Python 의존성을 설치합니다.
2. Node.js에서 `@napi-rs/canvas`를 사용할 수 있게 설정합니다.
3. 저장소 루트에서 다음 명령을 실행합니다.

```sh
node bachess/tools/ex-forge/build.cjs /path/to/agent-sprite-forge
node bachess/tools/test-ex-lab.mjs
```

스크립트는 원, 다각형, 곡선으로 직접 그린 16종의 애니메이션을 각각 12장의 투명 프레임으로 만듭니다. Forge의 `hibit_fx.py pixelize`가 각 시퀀스 전체에 같은 크롭과 축소율을 적용합니다. 출력한 PNG를 56×56 셀로 정렬해 하나의 시트로 묶습니다. 시작할 때 출력되는 임시 디렉터리에 프레임과 Forge의 품질 검사 결과가 남습니다.

`ex-plans.js`에서 학생별 동작, 색상, 이펙트 종류, 연출용 발사 수와 기준 길이를 정합니다. `ex-sequence.js`는 필요한 시트 행만 채색하고 캐시합니다. 공격력과 피해 횟수는 전투 엔진이 결정합니다. [학생별 적용 목록](../../../docs/EX_MOTION.md)
