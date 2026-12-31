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

## 도트 EX 훈련장과 내보내기

[자료 구성과 단위](PACK.md)를 확인하세요. 도트 모드는 PC 훈련장에서만 활성화합니다. 사용자 영상 구간과 [통합 자료](../../../docs/EX-81.zip)에 대응하는 프로젝트 학생 시트를 입력으로 씁니다. 3D 관절 키프레임은 포함하지 않습니다. 준비와 반동, 손발, 무기와 소품을 프레임별로 그리며 도트 축소와 공용 팔레트에는 Forge의 `hibit_fx.pixelize`를 사용합니다.

재생성에는 Agent Sprite Forge 1.1.2 커밋 `6b4e565a14712af701d94acd13cdbbeb1633d14a`와 저장소 루트의 Python requirements.txt, Node 24와 @napi-rs/canvas가 필요합니다. 엑셀은 openpyxl, 단일 HTML은 esbuild를 사용합니다. 아래 명령은 bachess 폴더에서 실행합니다.

```sh
forge=/path/to/agent-sprite-forge
export OPENBLAS_NUM_THREADS=1
python -B tools/ex-forge/pixel.py "$forge"
python -B tools/ex-forge/layers.py "$forge"
python -B tools/ex-forge/index.py
node tools/ex-forge/export-pixel.mjs /tmp/EX-Pixel-Pack
python -B tools/ex-forge/workbook.py /tmp/EX-Pixel-Pack
node tools/ex-forge/package.cjs /tmp
node --test tools/test-*.mjs
```

내보내기 스크립트는 목록용 avatars.png도 갱신합니다. 각 학생의 전체 시트는 선택 시에만 읽습니다. 배포된 훈련장 주소는 `ex-lab.html?pixel=1#shiroko`이며, 오프라인에서는 EX-Pixel.html을 엽니다.
