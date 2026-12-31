# PC EX 스킬 참조 데이터

[ex.json](ex.json)은 PC 학생 144명의 EX 조사 자료다. 학생 ID와 유닛 키로 연결하며, 발동 시점과 개별 효과를 조회하는 데 사용한다. 게임 번들, 시작 캐시, 전투 규칙과 모바일판은 이 파일을 읽지 않는다. PC에서 현재 사용하는 공격 수와 타이밍은 별도로 유지된다.

## 바로 보기

[GitHub에서 학생별 수치 조회](../../../docs/PC-EX.md) · [오프라인 파일 4종](../../../docs/PC-EX.zip)

GitHub에서 ZIP을 열었을 때는 **Download raw file**을 누른다. 내려받은 파일의 압축을 풀고 PC-EX.html을 브라우저로 열면 학생 검색과 레벨 선택을 사용할 수 있다. 소스 폴더의 report.html은 내보내기용 템플릿이다.

## 조회 및 재생성

이 디렉터리에서 Python 3.10 이상으로 실행한다. 검증과 원본 대조에는 Node.js 22.18 이상이 필요하다.

```sh
python3 -B export.py ../../../.tmp/ex
cp ../../../.tmp/ex/PC-EX.md ../../../.tmp/ex/PC-EX.zip ../../../docs/
python3 -B test_reference.py
```

내보낸 폴더의 PC-EX.html은 네트워크 없이 검색할 수 있다. PC-EX.csv는 스킬 그룹당 한 줄이며, PC-EX.sqlite는 지역 시간축과 레벨별 효과를 조회할 때 사용한다. 출력 폴더에 같은 이름의 파일이 있으면 갱신한다.

```sql
SELECT frame, weight, kind FROM releases WHERE unit_key='shiroko' ORDER BY ordinal;
SELECT unit_key, template FROM skill_effects WHERE level=5 AND kind='Shield';
SELECT parent_entity, frame, weight FROM events
WHERE group_id='CH0069Ex01' AND parent_entity IS NOT NULL ORDER BY parent_entity, ordinal;
```

공개 수치표를 다시 받아 대조하려면 다음을 실행한다. 캐시가 있으면 다운로드를 생략할 수 있다.

```sh
python3 -B build.py ../../../.tmp/ex-source --download --output ../../../.tmp/rebuilt.json
cmp ex.json ../../../.tmp/rebuilt.json
```

[글로벌판](https://github.com/arisu-archive/bluearchive-data/tree/f1b2ef4e562ea6c4eb234c3ecab504f644dd0b2e)에서 학생별 EX 슬롯, 한국어 이름, 레벨 1~5, 판정, 연출 관련 수치를 추렸다. [일본판](https://github.com/arisu-archive/bluearchive-data/tree/d1fe1c6cb46a3328c0a6e4e8f7dae80a1ae59773)과 이벤트 프레임, 단계 및 가중치를 대조한다. 원본을 갱신할 때는 build.py의 커밋, 파일별 SHA-256, 새 유형과 슬롯, 지역 차이를 검토하고 새 캐시를 사용한다. 이름이 다르거나 참조가 누락되면 생성을 중단한다.

## 읽는 방법

- students의 motion은 [기존 105명](../../../docs/EX_MOTION.md)에 해당한다. forms는 형태별 슬롯 배열이다. 토키의 빈 슬롯은 null로 남겼다. 라브의 primary는 선택 메뉴이며 두 실행 그룹이 choices에 들어 있다. 전체 147개 그룹 중 146개에 실행 타임라인이 있다.
- skills의 events는 시전 시작 기준이다. release는 발동이며 투사체 도착 시간과 다르다. duration은 원본 전투 프레임으로, 클립 길이나 오토체스의 틱과 독립적이다. 거리와 각도는 원본 표의 값을 유지했다.
- entity 값은 해당 스킬의 entities 배열 인덱스다. main은 대표 범위 참조이므로 별도 공격으로 더하지 않는다. children은 파생 오브젝트, 내부 events는 그 오브젝트의 상대 프레임이다. SQLite에서 parent_entity가 NULL인 행만 최상위 이벤트다. 반복 발사는 같은 오브젝트 정의를 공유할 수 있다.
- weight는 10000이 기준 계수 100%다. 발동 수와 타수는 다르며 합계가 100%를 넘을 수 있다. 미카의 부모와 하위 이벤트에 표시된 같은 가중치를 중복 합산하지 않는다. HitFrames는 범위 내부의 판정 시점이며 실제 명중 횟수는 위치와 중복 허용 여부에도 달려 있다.
- actions의 effects는 효과 그룹을 가리킨다. types, templates, byLevel 배열은 Lv.1부터 순서대로 읽는다. fixed는 공통값이다. 변동 항목의 null은 해당 레벨에 필드가 없음을 뜻한다. 원본의 조건 코드와 수치 단위를 유지했으며 모든 Duration이 프레임 단위인 것은 아니다. 예를 들어 유우카 보호막의 Duration은 밀리초다. 효과 목록은 조건에 따라 실행될 수 있는 후보를 포함한다.
- visual.cues는 역할과 시간 단서다. 122개 그룹에서 590개를 확인했다. 나머지는 가이드만 13개, 개별 단서가 없는 레코드 10개, 레코드 미확인 2개다. 발사, 피격 재질 등 선택적으로 실행되는 단서를 모두 동시 재생하면 안 된다. 실제 이미지와 파티클, 영상은 포함하지 않았다.
