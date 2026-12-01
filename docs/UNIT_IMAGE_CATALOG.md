# 블루 아카이브 유닛 이미지 카탈로그

2026-12-01에 추가 학생 124명의 최종 이미지 묶음을 저장소에 등록했습니다.
기존 20명의 툰 이미지는 `bachess/public/units/toon-pixel-test-20261117/`에 있고,
추가 124명은 `bachess/public/units/bluearchive-expansion/`에 있습니다.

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

이미지 카탈로그 등록과 플레이 가능한 학생의 등록은 별개입니다.
실제 PC 학생의 능력치·스킬·상점 구성은 `bachess/public/js/data.js`와 `unit-edits.js`에서 관리합니다.
이 변경의 범위는 이미지 파일과 출처·검수 자료의 저장소 등록입니다.

## 검사

- 전달한 `bluearchive-base-students-124-direction-fixed.zip`의 이미지 269개가 저장소 복사본과 같은 SHA-256인지 확인했습니다. CSV 3개의 줄바꿈은 저장소 형식에 맞춰 LF로 정리했고, 나머지 출처 파일도 전달본과 일치합니다.
- 124개 시트와 744개 프레임의 크기·RGBA 모드·투명도·잘림 여백, 정면 아이콘 124개의 픽셀 일치를 확인했습니다.
- 방향 수정 52명의 최종 시트 해시가 생성 단계의 검수 기록과 같은지 확인했습니다.
- `node bachess/tools/check-toon-zip.mjs`로 기존 학생 20명의 PNG 42개와 방향 프레임 120개 검사를 통과했습니다.
