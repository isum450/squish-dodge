# SQUISH DODGE — 게임 기획서 (GDD)

> **버전**: v2.3 (`/games` 픽셀 카트리지 카탈로그 · SQUISH DODGE 플레이 보강 · `ocdol.com` OD 픽셀 배지 대표 심볼 · 초심플 타이틀 홈 `/` → 게임 목록 `/games` → 게임 플레이 `/squish-dodge`)<br>
> **장르**: 레트로 픽셀 아케이드 · 변형 회피 서바이벌  
> **플랫폼**: 정적 웹 (PC 키보드 + 모바일 터치) / Cloudflare Workers Static Assets 배포 (`https://ocdol.com`)  
> **목표**: 짧은 한 판에서 이동과 변형을 익히고, 같은 날짜의 패턴에 재도전해 기록과 업적을 쌓는 픽셀 아케이드

---

## 1. 게임 콘셉트 & 핵심 재미

하늘에서 떨어지는 장애물과 좌·우에서 날아오는 장애물을 **이동(←/→)**과 **몸체 변형(↑ 홀쭉 / ↓ 납작)**으로 피해 최대한 오래 살아남는 무한 아케이드 게임입니다.

### 핵심 트레이드오프 (Squash & Stretch)
- **↑ 홀드 (홀쭉 / SLIM)**: 가로 폭이 좁아지고 세로 키가 커짐  
  → 위에서 떨어지는 장애물 사이의 **좁은 틈**을 통과하기 유리, 대신 옆에서 오는 장애물에 맞기 쉬워짐.
- **↓ 홀드 (납작 / FLAT)**: 세로 키가 낮아지고 가로 폭이 넓어짐  
  → 좌·우에서 날아오는 장애물을 **머리 위로 넘겨 피하기** 유리, 대신 위에서 떨어지는 장애물에 맞을 면적이 넓어짐.
- **기본 (NORMAL)**: ↑/↓를 떼면 원래 정사각형 모양으로 복귀.

---

## 2. 조작 방식 (PC + 모바일)

### PC 키보드
| 동작 | 기본 키 | 보조 키 | 방식 |
|---|---|---|---|
| 좌우 이동 | `←` / `→` | `A` / `D` | 누르고 있는 동안 이동 |
| 홀쭉 변형 (SLIM) | `↑` | `W` | **홀드(Hold)** — 떼면 복귀 |
| 납작 변형 (FLAT) | `↓` | `S` | **홀드(Hold)** — 떼면 복귀 |
| 일시정지 / 재개 | `P` / `Esc` | - | 토글 |
| 시작 / 재시작 | `Space` / `Enter` | - | 버튼 트리거 |

- **동시 입력 처리**: `↑`와 `↓`를 동시에 누른 경우 **가장 나중에 누른 키를 우선** 적용하여 빠른 전환 시 입력 씹힘을 방지합니다. (`←`/`→`도 동일)

### 모바일 터치 컨트롤
- 터치 환경(또는 좁은 화면)에서 게임 캔버스 하단에 레트로 게임패드 스타일의 터치 버튼을 표시합니다.
  - 좌측: `[ ◀ ]` `[ ▶ ]` (좌우 이동)
  - 우측: `[ ▲ ]` (홀쭉 홀드) / `[ ▼ ]` (납작 홀드)
- **멀티터치 지원**: 왼손으로 이동하면서 오른손으로 변형 버튼을 동시에 홀드할 수 있어야 합니다(Pointer Events 기반).
- **엄지 슬라이드**는 `bindPad`가 이동 패드와 변형 패드를 각각 처리합니다. 버튼 사이에서는 이전 입력을 유지하고, 옆 버튼에 닿으면 전환합니다. 패드 이탈·취소·포인터 캡처 해제 시 해당 입력을 놓습니다.

---

## 3. 화면 규격 & 플레이어 수치

### 캔버스 규격 (Pixel-Perfect)
- **논리 해상도**: `320 × 400` px (4:5 레트로 아케이드 비율)
- **렌더링**: `imageSmoothingEnabled = false`, CSS `image-rendering: pixelated`로 도트 선명도 유지. 화면 크기에 맞춰 비율을 유지하며 반응형 확대.
- **영역 구성**:
  - 상단 HUD 영역: `y = 0 ~ 36`
  - 플레이 영역: `x = 0 ~ 320`, `y = 36 ~ 356` (실효 플레이 공간 `320 × 320`)
  - 바닥 타일 영역: `y = 356 ~ 400` (`GROUND_Y = 356`, 플레이어 발바닥 고정선)

### 플레이어 형태 및 이동 수치
모든 형태는 바닥선(`GROUND_Y = 356`)에 발이 닿은 상태로 중심 `x` 기준 변형됩니다.

| 상태 | 시각 크기 (W × H) | 히트박스 여백 | 이동 속도 |
|---|---|---|---|
| **NORMAL** (기본) | `32 × 32` px | 사방 `-2px` (`28 × 28`) | `165 px/s` |
| **SLIM** (↑ 홀쭉) | `14 × 60` px | 사방 `-2px` (`10 × 56`) | `175 px/s` |
| **FLAT** (↓ 납작) | `60 × 14` px | 사방 `-2px` (`56 × 10`) | `115 px/s` |

- **변형 전환 속도**: 약 `0.07초(70ms)` 빠른 보간으로 즉각적인 반응성과 말랑한 전환감을 동시에 제공합니다.
- **화면 이탈 방지**: 현재 변형된 폭(`width / 2`) 기준으로 플레이 영역 좌우 벽(`0 ~ 320`) 안에 클램프됩니다.

---

## 4. 장애물(방해물) 시스템 & 공정성 규칙

모든 장애물은 **색상, 실루엣, 발사 전 예고(Telegraph)**로 0.1초 내에 직관적으로 구분되어야 합니다.

### 4.1 위에서 떨어지는 장애물 (Vertical — 주황/빨강 계열 `#ff5a36`)
수직 낙하 시작 전 화면 상단(`y = 38`)에 **`!`** 경고 마커와 낙하 폭 표시를 **`0.45초 ~ 0.60초`**간 깜빡인 뒤 낙하합니다.

1. **단발 낙하 블록 (Drop)**:
   - 크기: 폭 `24 ~ 34px`, 높이 `24 ~ 30px`
   - 속도: `115 → 230 px/s` (시간에 따라 점진 상승)
2. **좁은 틈 게이트 (Narrow Gate)** *(15초 이후 해금)*:
   - 가로로 블록 여러 개가 일렬로 떨어지며 **폭 `26 ~ 30px`의 좁은 안전 통로** 한 개를 형성.
   - 기본(`32px`)·납작(`60px`)으로는 통과하기 어렵고, **↑ 홀쭉(`14px`)**으로 변형하면 쾌적하게 통과 가능.
3. **대형 낙하 블록 (Heavy Block)** *(25초 이후 해금)*:
   - 크기: 폭 `52px`, 높이 `36px`, 다소 느린 속도로 떨어져 좌우 이동 유도.

4. **조준 사선 낙하 (`slant`, 45초 이후)**
   - 수직 스폰 기회마다 22% 확률로 24×24px 사선 공격을 선택합니다. 예고 시작 순간 플레이어 중심 x를 24~296px로 제한해 착지점을 고정합니다. 이후 플레이어를 추적하지 않습니다.
   - 0.55~0.70초 동안 상단 경고와 바닥 브래킷 사이로 주황 점선을 흘려 진행 방향을 알립니다. 발사 후에는 픽셀 꼬리로 수직 낙하와 구별합니다.
   - 세로 속도는 일반 낙하의 85%입니다. 블록 하단이 y=36에서 y=356까지 내려오는 시간에 맞춰 가로 속도의 절댓값을 45~95px/s로 정합니다.

### 4.2 좌·우에서 날아오는 장애물 (Horizontal — 마젠타/시안 계열)
발사 전 해당 방향 벽면에 **`! ▶` / `◀ !`** 경고 배지와 얇은 점선 궤도를 **`0.55초 ~ 0.75초`**간 표시한 뒤 수평 비행합니다.

1. **저공 수평 미사일 (Low Flyer — 마젠타 `#ff3b9a`)** *(8초 이후 해금)*:
   - 높이: `16px`, 위치: **바닥에서 `20px` 위** (`y = GROUND_Y - 36` ~ `GROUND_Y - 20`).
   - 판정 설계:
     - **↓ 납작(`14px`)**: 안전 통과 (`6px` 여유)
     - **기본(`32px`) / ↑ 홀쭉(`60px`)**: 피격
   - 속도: `185 → 310 px/s`
2. **고공 수평 미사일 (High Flyer — 시안 `#38e8ff`)** *(35초 이후 해금)*:
   - 높이: `16px`, 위치: **바닥에서 `38px` 위** (`y = GROUND_Y - 54` ~ `GROUND_Y - 38`).
   - 판정 설계:
     - **기본(`32px`) / ↓ 납작(`14px`)**: 안전 통과
     - **↑ 홀쭉(`60px`)**: 머리 피격 → ↑ 상태를 계속 유지하는 꼼수 방지!

3. **양방향 저공 협공 (Dual Low Pincer, 40초 이후)**
   - 수평 공격을 만들 때 40초부터 22%, 60초부터 30% 확률로 양쪽 벽에서 저공 톱날 두 개를 동시에 발사합니다. 양쪽 모두 예고하며 하나의 공격 구간을 공유합니다. 두 톱날이 지나갈 때까지 FLAT을 유지하면 됩니다.

### 4.3 변형 오브

- 6초부터 한 번에 하나씩 생성합니다. 다음 생성까지 5.5~8.5초, 수명은 6.5초이며 마지막 1.5초에는 점멸합니다. 수직·사선 낙하물과 게이트의 점유 범위를 제외하고 플레이어와 45~135px 떨어진 위치를 우선합니다. 자리가 없으면 0.25초 뒤에 다시 시도합니다.
- **High Star**는 y=300에서 SLIM으로, **Low Gem**은 y=344에서 FLAT으로 수집합니다. 해당 형태를 유지하면서 현재 히트박스가 12×12px 오브와 겹쳐야 합니다. 같은 틱에 피격되면 수집하지 않습니다.
- 기본 +40점, 3연속부터는 매번 GOLD +60점입니다. 수명이 끝나면 연속 횟수는 0으로 돌아갑니다.

### 4.4 공정성 규칙

- 게이트와 모든 수평 공격의 충돌 가능 시간 구간 사이에 0.9초 이상을 둡니다.
- 게이트 틈과 예고·진행 중인 낙하물 사이에는 6px 이상 여유를 둡니다. 사선은 출발부터 착지까지 지나가는 가로 범위 전체를 제외합니다. 게이트 예약 종료 후 0.3초까지 추가 낙하를 보류합니다.

---

## 5. 모드와 점수

### CLASSIC과 DAILY RUN

CLASSIC은 매번 새 시드로 시작합니다. DAILY는 기기 현지 날짜(`YYYY-MM-DD`)에서 Mulberry32 시드를 만들고 장애물·오브·배경을 독립적으로 결정합니다. 같은 날 같은 입력을 재생하면 같은 결과를 얻습니다. 게이트와 오브 위치, 사선 조준에는 플레이어 위치가 반영됩니다.

클래식 최고 점수와 생존 시간은 기존 키를 유지합니다. 당일 기록은 `squish_dodge_daily_record`에 날짜와 함께 저장합니다. 자정을 넘긴 판은 시작 날짜를 기준으로 처리하며 다음 날 기록을 덮어쓰지 않습니다.

### 페이즈 전환

| 페이즈 | 시작 | 배너 | BGM | 추가 패턴 |
| --- | --- | --- | --- | --- |
| P1 | 0초 | WARM UP | 128 BPM | 단발 낙하, 오브, 저공 톱날 |
| P2 | 15초 | SPEED UP! | 136 BPM | 좁은 게이트, 대형 낙하 |
| P3 | 35초 | RUSH! | 144 BPM | 고공 철구, 핀서, 조준 사선 |
| P4 | 60초 | OVERDRIVE! | 152 BPM | 전 패턴 최고 속도와 밀도 |

페이즈 전환 시 경고 띠 아래에 1.8초간 배너를 띄우고 배경 팔레트를 바꿉니다. 바닥에는 형태, 페이즈, CLOSE와 ORB 횟수를 표시합니다.

### 랭크와 업적

생존 1초마다 10점, 8px 이내에서 피격 없이 지나간 장애물마다 CLOSE CALL +25점을 한 번씩 지급합니다. 오브 점수를 합산해 랭크를 정합니다.

D 0점 · C 200점 · B 450점 · A 800점 · S 1,300점 · S+ 2,000점부터 해당 랭크를 받습니다.

기본 MINT 외에 한 판 600점으로 GOLD, CLOSE CALL 5회로 CYBER, 오브 5개로 SAKURA가 열립니다. 첫 CLOSE CALL, 60초 생존, DAILY 15초 생존을 합쳐 총 6개 업적입니다. 타이틀의 SKINS 또는 설정의 SKINS 탭에서 진행 상황을 보고 스킨을 선택하세요.

업적 알림은 순서대로 2.2초씩 표시합니다. 업적과 선택한 스킨은 `squish_dodge_meta_v1`에 보관합니다. RESET RECORD는 두 모드의 최고 기록만 지웁니다.

---

## 6. 비주얼과 사운드

### 도트 레터링과 4종 배경

- 타이틀에 SQUISH와 DODGE를 두 줄의 입체 도트로 그립니다. CLASSIC은 시작할 때 도시 야경(`city`), 별빛 유적(`ruins`), 신스 그리드(`grid`), 달빛 숲(`forest`) 중 하나를 무작위로 고릅니다. DAILY는 날짜마다 고정합니다.
- 페이즈가 바뀌어도 실루엣은 유지합니다. 그리드의 가로선 7줄은 지평선에서 바닥 쪽으로 스크롤하고, 숲에서는 반딧불이 천천히 떠다니며 명멸합니다.
- 네 테마가 공유하는 4페이즈 팔레트에서 배경 면 8색과 플레이어·장애물·오브 핵심 7색의 **224쌍**을 WCAG 상대 휘도 기준으로 검사합니다. 각 쌍의 명도 대비는 **3:1 이상**입니다.
- 320×400 오프스크린 레이어에 배경과 바닥을 캐시합니다. 스킨은 원본의 녹색만 바꿔 재사용하고 이미지 로드 실패 시 코드 도트로 그립니다. 장애물에는 `shadowBlur`를 쓰지 않습니다.
- 변형 연출은 70ms 보간, 발밑 먼지 두 개와 미세 도트 일곱 개, 세 가지 변형음으로 제한합니다. 오브 수집·페이즈 전환·업적 달성은 별도 효과음으로 구분합니다.

### 비주얼 스타일 & 스프라이트 매핑 (`public/assets/pixel-adventure/`)
전체 원본 ZIP을 번들에 포함하지 않고, 실제 사용하는 PNG만 선별 추출해 경량화를 유지합니다.

| 게임 요소 | 적용 에셋 (`Pixel Adventure 1` CC0) | 연출 및 정렬 규칙 |
|---|---|---|
| **배경 폴백** | `Background/Purple.png` (또는 `Blue.png`) | `64×64` 도트 패턴을 천천히 세로 스크롤 + 다크 네이비 반투명 틴트(`rgba(12, 16, 36, 0.58)`)로 장애물·경고선 시인성 유지 |
| **바닥 타일** | `Terrain/Terrain (16x16).png` | 상단 잔디/석재 바닥 타일을 `y = 356..400` 구간에 깔끔하게 타일링 |
| **플레이어** | `Main Characters/Ninja Frog/` (`Idle`, `Run`, `Jump`, `Fall`, `Hit`, `Desappearing`) | 정지 `Idle`, 이동 `Run`(방향 반전), `↑ SLIM` 시 `Jump` 포즈를 `14×60`으로 세로 스트레치, `↓ FLAT` 시 `Fall/Idle` 포즈를 `60×14`로 가로 스쿼시 (발바닥 `GROUND_Y = 356` 고정). 피격 시 `Hit` → `Desappearing` 애니메이션 |
| **단발 낙하 (`Drop`)** | `Traps/Rock Head/Blink (42x42).png` | 눈 깜빡이는 돌 얼굴 블록, 장애물 박스(`24~34px`)에 맞춰 선명하게 렌더링 |
| **좁은 틈 (`Narrow Gate`)** | `Traps/Blocks/Idle.png` | 일렬로 맞물린 석재 블록 벽으로 통로(`26~30px`) 경계를 명확히 표현 |
| **대형 낙하 (`Heavy`)** | `Traps/Spike Head/Blink (54x52).png` | 가시 달린 거대 얼굴 블록 (`52×36` 히트박스 기준 정렬, 위협감 강조) |
| **저공 수평 (`Low Flyer`)** | `Traps/Saw/On (38x38).png` | 고속 회전 톱날 애니메이션 (`22×22`, 중심 `y = 328` — `FLAT` 상단 `y = 342`와 시각적 여유 유지) + 마젠타 경고선 |
| **고공 수평 (`High Flyer`)** | `Traps/Spiked Ball/Spiked Ball.png` | 회전하는 가시 철구 (`20×20`, 중심 `y = 310`) + 시안 경고선로 `Low Flyer`와 형태·색상 이중 구분 |
| **이펙트** | `Other/Dust Particle.png`, `Other/Confetti (16x16).png` | 변형 시 발밑 먼지, `CLOSE CALL(+25)` 시 반짝이 콘페티 추가 |

### 타이포그래피 (UI)
- **한글/영문 픽셀 웹폰트**: `Galmuri11` / `Galmuri9` (SIL OFL 1.1, CDN 로드 + `'Courier New', monospace` 폴백).
- 상단 HUD(`SCORE`, `BEST`, `TIME`, `SFX`, `PAUSE`)와 타이틀·일시정지·게임오버 패널은 선명한 DOM 오버레이로 유지합니다.

### 8비트 효과음 & 배경음악 (Web Audio API — v1.3)
- **효과음 (SFX)**:
  - 변형(`SLIM` / `FLAT` / `NORMAL`): 상승·하강·복귀 3상태 구분 효과음
  - 경고(`!`): 짧은 아케이드 비프음
  - Close Call(`+25`): 경쾌한 상승 2음 칩튠
  - 피격 / 게임오버: 레트로 노이즈 폭발 + 하강 멜로디
- **배경음악 (BGM — 코드 생성 8비트 칩튠 루프)**:
  - 외부 음원 파일 0개, Web Audio API 스케줄러 기반 8마디(64스텝) 경쾌한 C장조 아케이드 루프.
  - **3채널 구성**: 로우패스 필터 적용 사각파 리드(귀 피로 방지) + 삼각파 통통 튀는 베이스 + 짧은 노이즈 킥/하이햇 퍼커션.
  - **페이즈 연동 템포**: Phase 1(`128 BPM`) → Phase 2(`136 BPM`) → Phase 3(`144 BPM`, 아르페지오/리듬 강조) → Phase 4(`152 BPM`).
  - **믹스 & 상태 제어**: BGM은 효과음보다 살짝 낮은 레벨로 믹스하여 경고음·변형음·코인음이 또렷하게 들리도록 유지. `playing` 중에만 재생하고, `paused`/`dying`/`over`/탭 비활성화 시 즉시 정지·일시정지(복귀 시 음 겹침 방지).
  - 상단 HUD 음소거 버튼은 전체 사운드 빠른 음소거, 환경 설정(`⚙`)에서는 **효과음 ON/OFF**, **배경음악 ON/OFF + 미리듣기(`▶`)**, **볼륨(0~100%)**을 개별 제어합니다.

---

## 7. 화면 흐름과 포털 연동

1. **타이틀 화면**:
   - `SQUISH DODGE` 픽셀 타이틀 + 캐릭터 미리보기
   - `CLASSIC` / `DAILY (MM/DD)` 선택, 모드별 최고 기록과 최장 시간, `SKINS` 바로가기
   - 3줄 직관적 조작 가이드 (`← → 이동` / `↑ 홀쭉: 낙하물 틈` / `↓ 납작: 측면 피하기`)
   - `START` 버튼 (`Space`/`Enter`/화면 탭 시작)
2. **플레이 화면**:
   - 상단 HUD: `SCORE`, `BEST`, `TIME` + 우측 콤팩트 액션 버튼 **`SFX 토글`**, **`환경 설정(⚙)`**, **`일시정지(Ⅱ)`**
   - 중앙 캔버스 (`320 × 400` 픽셀 스케일링)
   - 하단 모바일 터치 게임패드 (기본: 터치 기기 또는 좁은 뷰포트에서 자동 표시, 환경 설정에서 `AUTO / ON / OFF` 전환 가능)
3. **게임오버 화면 (캔버스 위 오버레이)**:
   - 랭크, 점수, 시간, 페이즈, CLOSE와 ORB 횟수, 최고 기록과 다음 목표를 표시합니다. 신기록은 `NEW RECORD!` 또는 `DAILY BEST!`로 구분하며 `◀ TITLE`로 돌아가 모드를 바꿀 수 있습니다.
   - `RETRY` 버튼 (`Space`/`Enter`/탭, 오작동 방지 `0.4초` 입력 쿨다운)
   - **`SHARE` (결과 공유) 버튼**: 클릭 시 점수·생존 시간·신기록 여부·모드·랭크·페이즈·CLOSE·ORB·게임 URL을 클립보드에 복사하고 `COPIED!` 피드백을 표시 (클립보드 API 불가 환경에서는 `execCommand` / `navigator.share` 폴백, 버튼 클릭이 배경 탭 재시작으로 전파되지 않아야 함).
4. **환경 설정 패널 (`⚙` — 모달 오버레이)**:
   - 타이틀·플레이·일시정지·게임오버 어디서나 열 수 있으며, **플레이 중 열면 자동으로 일시정지**되어 닫은 뒤 안전하게 재개할 수 있습니다. `Esc` 키 또는 `CLOSE` 버튼으로 닫기 지원.
   - `SETTINGS`와 `SKINS` 두 탭으로 나눕니다. SKINS에서 스킨 4종의 해금 조건 및 업적 6종의 달성 여부를 확인합니다.
   - 제공 항목 (모든 설정값 `localStorage` 영구 저장):
     1. **효과음 (SFX)**: `ON / OFF` 토글 (`localStorage` 저장)
     2. **배경음악 (BGM)**: `ON / OFF` 토글 + **`▶` 미리듣기 버튼** (타이틀/설정 화면에서도 즉시 BGM 청취 가능)
     3. **볼륨 (VOLUME)**: `0% ~ 100%` 마스터 볼륨 슬라이더 (기본 `70%`, 효과음·BGM 전체 반영)
     4. **화면 흔들림 (Screen Shake)**: `ON / OFF` 토글 (기본 `ON`)
     5. **터치 패드 표시**: `AUTO` / `ON` / `OFF` (기본 `AUTO`)
     6. **최고 기록 초기화 (`RESET RECORD`)**: 실수 방지를 위한 **2단계 확인**(1차 클릭 시 확인 문구 전환, 3초 내 재클릭 시 `bestScore`/`bestTime` 초기화 및 즉시 HUD 반영)
   - 하단에 버전 및 에셋·폰트 출처 요약 표시 (`v2.2 · Pixel Adventure 1 (CC0) · Galmuri (OFL)`).
5. **웹 배포 메타데이터 (파비콘 · OG 공유 카드)**:
   - `public/favicon.png` (`64×64`), `public/apple-touch-icon.png` (`180×180`): OD 픽셀 배지
   - `public/og-card.png` (`1200×630`): SNS·메신저 링크 공유용 아케이드 카드 이미지
   - `index.html`: `icon`, `apple-touch-icon`, `og:type`, `og:title`, `og:description`, `og:image`, `twitter:card` 메타 태그 포함
6. **애드센스 대응 정적 콘텐츠 & 필수 신뢰 페이지 (v1.4)**:
   - **게임 화면 비침해 원칙**: 기존 게임 캐비닛·캔버스·HUD·모바일 게임패드 UI와 조작감은 그대로 유지하고, 캐비닛 **하단 스크롤 영역**에 크롤러가 JS 실행 없이 즉시 읽을 수 있는 정적 HTML 콘텐츠를 배치합니다.
   - **게임 페이지 하단 정적 섹션 (`squish-dodge.html#guide`)**:
     - 게임 소개 및 핵심 메커니즘(면적 보존 변형 트레이드오프)
     - PC 키보드 / 모바일 멀티터치 조작 안내
     - 장애물 5종 공략 (`Rock Head`, `Blocks 좁은 틈`, `Spike Head`, `Saw 저공 톱날`, `Spiked Ball 고공 철구`)
     - 점수 시스템(`10점/초`, `CLOSE CALL +25`, 페이즈별 속도·BGM 템포 상승) & 생존 팁
     - 버전 히스토리 (v1.0 MVP ~ v2.2) 및 푸터 네비게이션
   - **필수 정적 페이지 3종 (Vite 멀티페이지 빌드, 통일된 레트로 다크 스타일 + 홈 복귀 링크)**:
     - `privacy.html` (개인정보처리방침: `localStorage` 로컬 저장 항목 명시, 외부 폰트 CDN 및 향후 Google AdSense 쿠키/맞춤형 광고 정책·거부 방법 안내, 문의처)
     - `terms.html` (이용약관: 무료 웹 게임 이용 조건, CC0/SIL OFL 에셋·폰트 라이선스 고지, 면책 조항)
     - `about.html` (소개 및 문의: `POCKET ARCADE · NO. 001 SQUISH DODGE` 제작 소개, 기술 스택, 에셋 크레딧, GitHub Issues `https://github.com/isum450/squish-dodge/issues` 문의 안내)
   - **SEO 기본 파일**: `public/robots.txt`, `public/sitemap.xml` 포함.
7. **`ocdol.com` 도메인 전환 및 애드센스 심사 대응 보강 (v1.5)**:
   - **도메인 및 URL 정합성**:
     - 대표 도메인을 `https://ocdol.com`으로 통일(`canonical`, `og:*`, `twitter:*`, `VideoGame` JSON-LD, `public/robots.txt`, `public/sitemap.xml`).
     - `vite.config.ts`는 `base: '/'`를 사용하고, 모든 HTML 내부 링크는 루트 절대 클린 URL(`/`, `/#guide`, `/faq`, `/devlog`, `/about`, `/contact`, `/privacy`, `/terms`)로 통일해 Cloudflare `307` 리디렉션과 중첩 경로 404 상대경로 깨짐을 원천 차단합니다.
     - `wrangler.jsonc`를 저장소에 포함해 `assets.directory = "./dist"`, `html_handling = "auto-trailing-slash"`, `not_found_handling = "404-page"`를 명시하고, 커스텀 `404.html`(`noindex`)이 미존재 경로와 미등록 `/ads.txt`에서 실제 HTTP 404로 응답하도록 구성합니다.
     - 기존 `*.html` 경로 유입을 위해 `public/_redirects`에 `301` 영구 리디렉션을 추가합니다.
   - **독립 콘텐츠 및 문의처 신뢰 페이지 확충 (멀티페이지 8종 빌드)**:
     - `faq.html` (`/faq`): 게임 규칙·공정성·멀티터치·사운드·로컬 기록·호환성 FAQ.
     - `devlog.html` (`/devlog`): 변형 트레이드오프·0.9초 예약 스포너·Web Audio 칩튠 BGM·픽셀 폴백 개발 노트.
     - `contact.html` (`/contact`): JS 없는 정적 문의 페이지. 운영자(`ocdol / POCKET ARCADE`), 일반 문의 `contact@ocdol.com`, 개인정보 문의 `privacy@ocdol.com`(`mailto:` + 평문 텍스트), 공개 버그 제보 보조 채널(`GitHub Issues`) 안내. 개인 메일·전화번호·주소는 포함하지 않습니다.
     - `privacy.html` (`/privacy`): 비수집 범위를 "게임 플레이 중"으로 한정하고, 이메일 문의 처리 항목·목적·보유 기간(처리 완료 후 1년)·파기·권리 행사·외부 처리(Cloudflare Email Routing/메일 서비스)·개인정보 문의 담당(`privacy@ocdol.com`) 및 Google AdSense 필수 링크(`policies.google.com/technologies/partner-sites`, `adssettings.google.com`, `aboutads.info/choices`, EEA/UK CMP)를 명시합니다.
     - `about.html` (`/about`), `terms.html` (`/terms`): 문의 1순위를 `/contact`와 `contact@ocdol.com`으로 정리합니다.
   - **단일 36px 정적 상단 내비게이션 & 오클릭 방지**:
     - `#app` 내부의 `.masthead`를 제거하고, `● POCKET ARCADE`(홈 `/`) + `가이드 · FAQ · 개발 노트 · 소개 · 문의`를 **단일 36px 정적 `<header class="site-header">`**로 통합합니다(개인정보처리방침·이용약관은 푸터 유지).
     - 홈에서는 헤더 폭을 캐비닛(`min(100%, 486px)`, 낮은 PC `max-height: 780px`에서 `380px`, 모바일 `100%`)에 맞추고, `360px` 이하에서는 브랜드 텍스트를 숨기고 점 아이콘+`aria-label`만 남겨 1줄을 유지합니다. 링크 터치 높이는 `32px` 이상 확보합니다.
     - `playing` 상태에서는 `.site-header`와 `.guide-jump`를 `inert` + 흐림 처리해 플레이 중 오클릭·이탈을 차단하고, `title`/`paused`/`over`에서 복원합니다.
     - 홈의 정적 `<h1>`은 문서 전체에서 단일 `<h1>`으로 유지합니다(게임 오버레이 로고는 `role="heading" aria-level="2"`).
8. **POCKET ARCADE 심플 포털 개편 (v2.0)**:
   - **라우팅 분리 (`base: '/'`, 멀티페이지 9종)**:
     - `/` (`index.html`): **POCKET ARCADE 포털 메인** — 시작 버튼 + 현재 플레이 가능한 게임 리스트 + 간결한 읽을거리·소개·푸터.
     - `/squish-dodge` (`squish-dodge.html`): **NO. 001 SQUISH DODGE 게임 플레이 + 하단 상세 플레이 가이드** (기존 `#app`, `src/main.ts`, `ASSET_MANIFEST` 상대 경로 `./assets/pixel-adventure/...`와 5개 뷰포트 무잘림·`playing` 중 헤더 `inert` 100% 유지).
     - 기존 정적 페이지(`/faq`, `/devlog`, `/about`, `/contact`, `/privacy`, `/terms`, `404.html`)의 가이드 링크는 `/squish-dodge#guide`로, 홈 복귀는 `/` 포털 메인으로 연결합니다.
     - `public/sitemap.xml`은 8개 클린 URL(`/`, `/squish-dodge`, `/faq`, `/devlog`, `/about`, `/contact`, `/privacy`, `/terms`)로 갱신하고, `public/_redirects`에 `/squish-dodge.html /squish-dodge 301`을 추가합니다.
   - **메인(`/`) 디자인 및 동선 (`AGENTS.md` 4장 레퍼런스 기반)**:
     - **레퍼런스 톤**: Playdate Catalog(옐로우 `#ffc800` + 1-bit 잉크 `#111318` + 명확한 카드 위계), PICO-8 BBS(정사각 픽셀 커버·즉시 진입), NES.css(픽셀 베젤·입체 버튼), Pixelarticons(MIT), `Pixel Adventure 1`(CC0 실제 `/og-card.png`·스프라이트), Galmuri·IBM Plex Sans KR(SIL OFL 1.1)을 **심플하고 간결한 길이**로 재해석합니다.
     - **1단: 심플 히어로 + 시작 버튼**: 포털 타이틀(`<h1>`), 짧은 소개, 대표 게임 **`▶ 바로 시작하기`** 버튼(`/squish-dodge`) + `게임 목록 ↓`(`#games`) 보조 링크, 우측(모바일 하단)에 실제 `og-card.png` 픽셀 카트리지 비주얼.
     - **2단: 현재 게임 리스트 (`#games`)**: **실제로 플레이 가능한 게임만 표시**하며 가짜 게임 카드·"Coming Soon"·"CONCEPT"·"준비 중" 문구를 넣지 않습니다. 현재는 **NO. 001 SQUISH DODGE** 카드를 표시하고(클릭 시 `/squish-dodge` 진입, `localStorage` `squish_dodge_best_score` 존재 시 내 최고 기록 배지 표시, 공략 바로가기 `/squish-dodge#guide`), 추후 NO. 002+ 추가 시 동일 그리드에 바로 확장되는 구조로 설계합니다.
     - **3단: 간결한 애드센스 대응 정적 콘텐츠 & 7링크 푸터**: 핵심 공략·개발 노트·FAQ 요약 카드(`/squish-dodge#guide`, `/devlog`, `/faq`) + 짧은 포털 소개 + 7링크 공용 푸터(`/`, `/faq`, `/devlog`, `/about`, `/contact`, `/privacy`, `/terms`). 실제 서비스 화면이므로 가짜 `AD SLOT` 점선 박스는 표시하지 않습니다.
9. **`ocdol.com` OD 픽셀 배지 & 타이틀 홈 `/` → `/games` 분리 (v2.1)**:
   - **대표 브랜드 아이콘 (`OD 픽셀 배지`, B4 시안 채택)**:
     - `docs/icon-drafts/b4-od-pixel-emblem.svg`를 투명 배경 24×24 정밀 픽셀 SVG(`public/ocdol-badge.svg`)로 정식 자산화하고, 동일한 OD 픽셀 배지를 기반으로 `public/favicon.png`(64×64)와 `public/apple-touch-icon.png`(180×180)도 픽셀 보간 없이 선명하게 갱신합니다.
     - 전 페이지 상단 헤더의 브랜드 마크를 `[OD 픽셀 배지] ocdol`로 통일합니다.
   - **3단계 탐색 동선 (`/` → `/games` → `/squish-dodge`, 멀티페이지 10종)**:
     - **`/` (`index.html`) — 초심플 타이틀 홈**:
       - 첫 화면(Playdate 옐로우 `#ffc800`)에는 큰 배너 제목이나 게임 캡처 이미지를 넣지 않고, **중앙에 큼직한 `OD 픽셀 배지` 아이콘 + 간결한 `<h1>` 브랜드 라벨(`ocdol`)과 짧은 한 줄 소개 + 중앙 대형 `▶ 게임 시작하기` 버튼(`/games`)**만 깔끔하게 배치합니다.
       - 스크롤 아래쪽(크림 `#f6f4ec`)에는 애드센스 심사용 간결한 **읽을거리 3카드**(`플레이 가이드` `/squish-dodge#guide`, `개발 노트` `/devlog`, `FAQ` `/faq`)와 짧은 **ocdol 소개·라이선스 크레딧**, 공용 푸터를 유지합니다. 게임 목록 카드는 `/`에 두지 않습니다.
     - **`/games` (`games.html`) — 게임 목록 페이지 신설**:
       - `▶ 게임 시작하기`를 눌렀을 때 진입하는 게임 선택 로비(`<h1>게임 목록</h1>`).
       - 실제 플레이 가능한 게임만 노출(**NO. 001 SQUISH DODGE** 카드: `/og-card.png`, 장르·1판 시간·조작 태그, `localStorage` 최고 기록 배지, 클릭/플레이 버튼으로 `/squish-dodge` 진입, 공략 `/squish-dodge#guide`). 향후 NO. 002+ 추가 시 자동 확장되는 반응형 그리드, 미구현/Coming Soon/가짜 광고 슬롯 0건.
     - **`/squish-dodge` (`squish-dodge.html`)**: 기존 SQUISH DODGE 게임 캐비닛 + 5종 장애물 가이드 100% 유지(상단 헤더의 `게임` 링크를 `/games`로 연결).
   - **SEO · 배포 정합성**:
     - `vite.config.ts` 10개 입력(`games.html` 추가), `public/sitemap.xml` 9개 클린 URL(`/games` 추가), `public/_redirects` 8개 `301` 규칙(`/games.html /games 301` 추가).
   - **문의 이메일 단일화 (`ocdolContact@ocdol.com`)**:
     - 기존에 분리되어 있던 `contact@ocdol.com`(일반 문의)과 `privacy@ocdol.com`(개인정보 문의)을 단일 공식 주소 **`ocdolContact@ocdol.com`**(`mailto:ocdolContact@ocdol.com`, 평문 텍스트)으로 통일합니다.
     - 적용 대상: `contact.html`, `privacy.html`, `about.html`, `terms.html` 및 `tests/verify.mjs`. 메일 수신은 Cloudflare Email Routing을 통해 단일 주소로 포워딩합니다.

10. **게임 플레이 보강과 포털 연결 (v2.2)**
    - `/squish-dodge`는 정적 가이드 제목 하나만 `h1`으로 둡니다. 게임 안의 타이틀은 캔버스에 표시하고 보조 기술에는 2단계 제목으로 제공합니다.
    - 상단 메뉴와 가이드 링크의 Enter·Space 입력은 게임에 전달하지 않습니다. 플레이 중에만 두 영역을 `inert`로 설정하고 다른 상태로 전환하면 복구합니다. 헤더와 게임의 너비는 `src/static-page.css`에서 함께 관리합니다.
    - 홈과 목록은 기존 경로를 유지합니다. 게임 목록의 최고 기록에는 CLASSIC 점수를 표시합니다. 게임 페이지의 가이드와 변경 기록에서 신규 모드, 장애물과 오브, 랭크·업적·스킨, 터치 조작을 안내합니다.

11. **`/games` 픽셀 카트리지 카탈로그 (v2.3)**
    - 시안 v2-1(Playdate·PICO-8 픽셀 카트리지)의 카탈로그 섹션 톤을 `/games`에 적용합니다. 상단의 노란 `게임 목록` 띠와 대표 게임 히어로는 두지 않고, 헤더 바로 아래에 카탈로그를 보여 줍니다.
    - 머리말: `<h1>카트리지 카탈로그</h1>`와 실제 게임 수 배지(`002 CARTRIDGES`)만 둡니다. 제목 위 아이브로와 아래 안내 문구는 넣지 않습니다.
    - 카드: 정사각 커버(게임의 실제 Pixel Adventure 1 스프라이트 `bg`·`terrain`·`frog-idle`·`rock-head`·`saw`로 구성, `NO.001` 라벨, SQUISH/DODGE 픽셀 제목, 우하단 초록 ▶ 버튼) + 본문(제목, 번호·장르, 소개, 1판 시간·조작·인원, 태그, 최고 기록 배지, `▶ 플레이`·`공략`). 데스크톱 3열·태블릿 2열·모바일 1열 그리드이며 게임이 늘면 같은 카드를 추가합니다.
    - NO.002 TETRO BEAT는 공유 이미지의 레인과 매트릭스를 정사각 커버에 배치합니다. 스테이지별 최고 점수 중 최댓값을 표시하고 플레이는 /tetro-beat, 공략은 /tetro-beat#guide로 연결합니다.
    - 두 게임만 등록하며 시안의 필터 칩·`랜덤 한 판`·가짜 카드(PULSE STACK, NEON RICOCHET)는 넣지 않습니다. `/`의 타이틀 홈과 `▶ 게임 시작하기` 동선은 그대로 둡니다.

---

## 8. 기술 스택 & Cloudflare Workers 배포 설계

- **스택**: `Vite` + `TypeScript` + `HTML5 Canvas 2D` + `Web Audio API` (런타임 외부 의존성 0개)
- **정적 빌드**: `npm run build` → `dist/` 폴더에 순수 정적 파일 생성
- **Cloudflare Workers Static Assets 설정 (`wrangler.jsonc`)**:
  - Build command: `npm run build`
  - Assets directory: `./dist` (`html_handling: "auto-trailing-slash"`, `not_found_handling: "404-page"`)
  - Custom Domain: `https://ocdol.com`
- **주요 모듈**:
  - `src/main.ts` — 앱 부트스트랩, UI 이벤트 연결
  - `src/style.css` — 레트로 아케이드 레이아웃 & 모바일 반응형
  - `src/game/rng.ts`, `meta.ts` — 날짜 시드, 모드별 기록과 업적·스킨 관리
  - `src/game/scene.ts` — 도트 레터링, 배경 및 바닥 캐시
  - `src/game/constants.ts` — 게임 수치·색상 상수
  - `src/game/types.ts` — 타입 정의
  - `src/game/audio.ts` — Web Audio 8비트 효과음 생성기
  - `src/game/input.ts` — 키보드 + 멀티터치 통합 입력 매니저
  - `src/game/spawner.ts` — 페이즈별 난이도 & 공정성 보장 스포너
  - `src/game/engine.ts` — 게임 상태, 변형, 충돌, Close Call 로직
  - `src/game/renderer.ts` — 레트로 픽셀 아트 캔버스 렌더러

---

## 9. MVP 완료 조건 (점검 기준)

- [ ] `npm run build`가 에러 없이 성공하고 `dist/` 정적 파일로 실행된다.
- [ ] PC 방향키(`←→↑↓`, `WASD`)로 이동 및 홀드 변형(홀쭉/납작/복귀)이 즉각적이고 부드럽게 동작한다.
- [ ] 모바일/터치 버튼에서 좌우 이동과 변형 홀드의 동시 입력(멀티터치)이 정상 동작한다.
- [ ] 위(Drop / Narrow Gate / Heavy) 및 좌·우(Low Flyer / High Flyer) 장애물이 예고 표시와 함께 스폰된다.
- [ ] `Low Flyer`는 ↓ 납작 시 100% 회피되고, `High Flyer`는 ↑ 홀쭉 시에만 피격된다.
- [ ] `Narrow Gate`와 `Low Flyer`가 회피 불가능하게 겹치지 않는다.
- [ ] 생존 점수, `CLOSE CALL(+25)` 보너스, `localStorage` 최고 기록 저장 및 신기록 표시가 동작한다.
- [ ] 8비트 효과음 재생 및 음소거 토글, 일시정지, 즉시 재시작이 정상 동작한다.
- [ ] `Pixel Adventure 1` (CC0) 선별 스프라이트(`public/assets/pixel-adventure/`)와 `Galmuri` 픽셀 폰트가 PC·모바일에서 선명하게 렌더링되며, 기존 물리·히트박스·공정성 테스트가 100% 통과한다.
- [ ] 이미지 로드 전/실패 시에도 폴백 도형으로 크래시 없이 플레이 가능하다.
- [ ] 파비콘(`favicon.png`, `apple-touch-icon.png`)과 OG 공유 카드(`og-card.png`) 및 메타 태그가 `dist/`에 포함되고 깨지지 않는다.
- [ ] 게임오버 `SHARE` 버튼이 기록 텍스트를 복사하고 `COPIED!` 피드백을 표시하며, 재시작 오동작을 유발하지 않는다.
- [ ] 환경 설정(`⚙`) 패널에서 효과음·볼륨·화면 흔들림·터치 패드 표시 모드·2단계 최고 기록 초기화가 정상 동작하고 `localStorage`에 저장·복원된다.
- [ ] 코드 생성 8비트 칩튠 BGM이 플레이 중 페이즈별 템포(128→136→144→152 BPM)로 부드럽게 루프 재생되며, 일시정지·사망·탭 비활성화 시 깨끗하게 멈추고 설정에서 ON/OFF 및 미리듣기가 동작한다.
- [ ] `index.html` 하단 정적 HTML 콘텐츠, 필수 정적 페이지(`privacy.html`, `terms.html`, `about.html`), `robots.txt`/`sitemap.xml`이 멀티페이지 빌드(`dist/`)에 포함되고 데스크톱·모바일에서 깨짐 없이 탐색 가능하다.
- [ ] 새 GitHub 저장소(`isum450/squish-dodge`)가 생성되고 최신 빌드 통과 상태의 프로젝트가 깔끔하게 푸시된다.
- [ ] v1.5: `https://ocdol.com` 도메인 통일, `base: '/'`·루트 절대 클린 URL·`wrangler.jsonc`(`404-page`)·`public/_redirects`, `/contact`·보강된 `/privacy`, 단일 36px 상단 헤더(`playing` 중 `inert`, 5개 뷰포트 캐비닛 무잘림), 중첩 404 정상 표시 및 `npm run typecheck`·`npm test`·`npm run build` 전체 통과.
- [ ] v2.0: `/` POCKET ARCADE 심플 포털(시작 버튼 → 현재 게임 리스트 → `/squish-dodge` 진입, Playdate·PICO-8·NES.css 톤, 미구현/Coming Soon 0건, 가짜 AD SLOT 0건)과 `/squish-dodge` 게임 페이지 분리, 9개 Vite 입력·8개 사이트맵 URL·301 리디렉션, 데스크톱·모바일 0px 넘침 및 전체 자동 테스트 통과.
- [ ] v2.1: `public/ocdol-badge.svg`(OD 픽셀 배지) 및 `favicon.png`/`apple-touch-icon.png` 통일, `/` 초심플 타이틀 홈(중앙 대표 아이콘 + 대형 `▶ 게임 시작하기` → `/games`)과 `/games` 게임 목록 페이지 분리, 10개 Vite 입력·9개 사이트맵 URL·8개 301 리디렉션, 전 페이지 0px 넘침 및 전체 테스트 통과.
- [ ] v2.2에서는 기존 포털과 함께 120Hz 고정 틱, 500시드 × 180초의 공정성, 사선 착지, 오브 판정, 224쌍 대비, 두 엄지 슬라이드와 DAILY 키보드 리플레이를 검증한다. 게임 가이드는 `/squish-dodge#guide`에 두고, 사이트맵은 게임 URL의 수정일만 2026-12-18로 갱신한다.
- [ ] v2.3: `/games`가 헤더 바로 아래 픽셀 카트리지 카탈로그(정사각 스프라이트 커버 카드, 3·2·1열)로 보이고, 필터·랜덤·가짜 카드 0건, 데스크톱·모바일 0px 넘침 및 전체 테스트 통과.
