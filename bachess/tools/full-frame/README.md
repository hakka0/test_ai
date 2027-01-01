# PC 훈련장 전신 프레임

기존 추가 학생의 [제작 기록](https://github.com/hakka0/test_ai/blob/68ccfb6/bachess/public/units/bluearchive-expansion/README.md)에는 학생 일러스트와 기존 시트 3장을 참조해 전신 6방향을 생성한 뒤, 틀린 방향을 다시 그렸다고 적혀 있습니다. 초기 20명의 개별 생성 과정은 확인되지 않았습니다.

유우카 동작에서는 같은 순간의 6방향을 한 시트에 담습니다. 매번 새로 그릴 때 생기는 비율 변화를 줄이기 위해 연속 프레임은 이전 작업의 3D 자세 캐시에서 전신을 투영했습니다. 표정, 옷, 무기, 머리카락의 앞뒤 관계는 같은 깊이 버퍼에서 결정됩니다. 시점별로 보이는 부분이 달라지며 좌우 반전이나 파츠 합성을 사용하지 않습니다. 게임 실행 시에는 완성된 전신 한 칸만 그립니다.

|동작|입력 클립|30 fps 표본|정면 카메라 회전량(rad)|
|---|---|---:|---:|
|대기|Normal_Idle|60|−0.47|
|달리기|Move_Ing|18|−0.20|
|기본 공격|Normal_Attack_Start → Ing → End|16 + 18 + 16|−0.47|
|EX|Exs|70|−0.87|

동작별 기준 방향을 한 번 정하고 클립 내에서는 고정합니다. 기본 공격의 0부터 센 19, 22, 26번에 발사 표시가 뜹니다. EX의 42번은 보호막 부여 시점입니다. 동작 비교에서 1.40초, EX 전투에서는 오토체스 발동 시간에 맞춰 35틱입니다. 기존 진영 색과 보호막 이펙트는 별도 레이어입니다.

## PNG에서 게임용 시트 만들기

Node 24와 sharp 0.35.5로 확인했습니다. 저장소 루트에서 실행합니다. 입력 폴더에는 idle, run, attack, ex 하위 폴더가 있고 각 폴더에는 000.png부터 시작하는 1536×1024 투명 PNG가 있어야 합니다. 각 칸은 512×512이고 윗줄은 좌전방·정면·우전방, 아랫줄은 좌후방·후면·우후방입니다. 수정할 때는 같은 시점의 전신 단위로 교체하고 전후 프레임과 발 위치를 비교하세요.

```sh
node bachess/tools/full-frame/pack.cjs yuuka /path/to/sheets
node --test bachess/tools/test-ex-lab.mjs bachess/tools/test-ex-pixel.mjs
node bachess/tools/ex-forge/package.cjs /tmp/pc-lab
```

모든 시점에 같은 배율을 적용해 칸당 252px로 줄인 뒤 2px 여백을 두고 정렬합니다. 결과는 256px 칸이 가로 10개씩 놓이는 방향별 무손실 WebP 24장입니다. 동작이나 방향을 바꿀 때 필요한 두 시트만 디코딩합니다. 다른 학생은 기존 동작을 유지합니다. 추가하려면 해당 학생의 전신 시퀀스와 발동 시점, 자동 방향, 복수 형태 여부를 확인하고 whole-frames.js 및 훈련장 전투의 시간 대응을 지정해야 합니다.

## 기존 자세 캐시에서 PNG 다시 만들기

이 단계는 유우카 전용입니다. 원본 모델과 작업용 캐시는 저장소에 포함하지 않습니다. PNG가 있으면 위 단계부터 시작하면 됩니다. render-yuuka.cpp는 이전 작업에서 저장한 프레임별 정점 배열을 사용합니다. 리틀 엔디언 layout은 정점 수와 삼각형 수(int32), UV(float32 두 개), 삼각형별 정점 인덱스 3개와 재질 번호(int32) 순입니다. tex/0.bin부터 13.bin까지는 폭과 높이(int32) 뒤에 RGBA8이 옵니다. mesh/번호에는 매 시점의 정점별 위치와 법선(float32 여섯 개)이, mesh/o번호에는 루트와 머리 중심 좌표 및 계산기 크기(float32 일곱 개)가 들어갑니다.

```bash
set -eo pipefail
g++ -O3 -std=c++17 bachess/tools/full-frame/render-yuuka.cpp -o /tmp/render-yuuka
render_clip() {
  local clip="$1"
  shift
  mkdir -p "sheets/$clip"
  /tmp/render-yuuka "$CACHE" "$@" | ffmpeg -v error -f rawvideo -pixel_format rgba -video_size 1536x1024 -framerate 30 -i - -start_number 0 "sheets/$clip/%03d.png"
}
render_clip idle -.47 9
render_clip run -.20 31
render_clip attack -.47 13 12 11
render_clip ex -.87 6
```
