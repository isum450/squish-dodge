# SQUISH DODGE v1.4 정적 콘텐츠 · 필수 페이지 · SEO 자체 점검

검증일: 2026-12-09. GDD v1.4 7장 6항·9장의 정적 가이드, 신뢰 페이지 및 SEO 파일 구현 범위입니다. 아래 v1.3 기록은 이전 검증 이력으로 보존합니다.

## 실행 결과

| 항목 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공, 오류 0건 |
| `npm test` | **32개 그룹 통과**: 기존 29개 유지 + v1.4 3개 |
| `npm run build` | 성공, 오류 0건; 런타임 의존성 추가 없음 |
| 멀티페이지 산출물 | `dist/index.html`, `about.html`, `privacy.html`, `terms.html`, `robots.txt`, `sitemap.xml` 6개 모두 존재 |
| 빌드 크기 | main JS 43.89 kB / 게임 CSS 8.82 kB / 공용 정적 CSS 2.36 kB / index HTML 8.46 kB |
| 개발 서버 | `http://127.0.0.1:5173/` HTTP 200, 기존 서버 유지 |
| dist 브라우저 검증 | keep-open preview `http://127.0.0.1:4174/`; 4개 페이지 × PC 1214×714 / 모바일 390×844 |
| 레이아웃·콘솔 | 8개 조합 모두 가로 넘침 0건, 가이드 카드·푸터 내부 잘림 0건, 콘솔 항목·오류 0건 |
| SEO | 네임스페이스 포함 XML 파싱 성공, 중복 없는 URL 4개; robots 크롤 허용·Sitemap 주소 포함 |
| 보호 파일 | 지정 8개 파일 작업 전후 SHA-256 동일 |

## 구현 내용과 검증 범위

`index.html`의 `#app` 뒤에 독창적인 한국어 정적 소개·조작법·5종 장애물 공략·점수와 페이즈 팁·v1.0~v1.4 업데이트 기록 및 공용 푸터를 작성했습니다. JS 실행 전 HTML 원문을 읽는 검증으로 1,000자 이상의 안내, 핵심 키워드와 링크를 확인합니다. `src/main.ts`는 수정하지 않았으며 기존처럼 `#app`에만 마운트합니다.

PC 캐비닛은 380px 폭, 상단 12px 위치를 유지하며 가이드 시작은 y=724로 첫 화면 714px 바깥입니다. 모바일 390×844에서는 기존 터치 패드가 표시되고 상단 게임 전체가 보입니다. 캔버스 논리 해상도 320×400, HUD·오버레이·설정·조작 로직은 유지했습니다. 캔버스와 게임패드의 `touch-action: none`도 브라우저 계산 스타일 및 기존 입력 테스트로 확인했습니다. 게임 영역 바깥을 스크롤하면 가이드 카드로 이어집니다.

`privacy.html`, `terms.html`, `about.html`은 게임 JS나 별도 스크립트 없이 공용 CSS만 사용합니다. 각 페이지에 제목, 홈 복귀, 3개 페이지 상호 푸터 링크, 문의 채널과 해당 고지 내용을 포함합니다. 실제 브라우저에서 푸터를 통한 소개 페이지 이동과 홈 복귀도 확인했습니다. 외부 폰트는 기존 Galmuri CDN을 유지하며 실패 시 시스템 폰트를 사용합니다.

현재 광고 스크립트는 없으며 개인정보처리방침은 향후 AdSense 도입 시 쿠키·맞춤형 광고 처리 안내와 광고 설정 링크를 명시합니다. 실제 광고 도입 및 광고 심사 제출은 이 작업 범위 밖입니다. SEO 기본 도메인은 `https://squish-dodge.pages.dev`이고 README에 사이트맵·robots·OG/Twitter 이미지 도메인 치환 방법을 안내했습니다.

## 자동 검증 추가 3개 그룹

1. 메인 HTML 원문의 `#app` 바깥 가이드, 5종 장애물·조작·점수·템포·업데이트 키워드, 충분한 텍스트 및 법적 링크.
2. 3개 정적 페이지 존재, title·홈·상호 푸터, 스크립트 미포함, localStorage·AdSense·삭제 방법·라이선스·문의 및 스택 고지.
3. TypeScript AST로 Vite `base: './'`와 `build.rollupOptions.input` 4개 입력 확인, robots 지시문·사이트맵 주소 및 XML 네임스페이스·4개 고유 URL 확인.

기존 브랜딩 검증 그룹은 OG/Twitter 이미지가 기본 배포 도메인의 절대 URL을 사용하는 현재 구성을 확인하도록 기대 경로를 갱신했습니다. 물리·입력·공정성·오디오 검증 29개 그룹은 모두 통과합니다. 공정성 검사는 기존과 동일하게 500시드×180초, 교차 패턴 541,677쌍·게이트 11,608개·활성 블록 여유 31,918건을 통과했습니다.

## 브라우저 증빙과 변경 파일

- 핵심 가이드: [desktop-guide.png](evidence/desktop-guide.png), [mobile-guide.png](evidence/mobile-guide.png).
- 개인정보처리방침: [desktop-privacy.png](evidence/desktop-privacy.png).
- 첫 화면: [desktop-index-v14.png](evidence/desktop-index-v14.png), [mobile-index-v14.png](evidence/mobile-index-v14.png).
- 나머지 페이지: `evidence/desktop-{about,privacy,terms}-v14.png`, `evidence/mobile-{about,privacy,terms}-v14.png`.
- 전체 측정값·빈 콘솔 기록: [v14-browser-checks.json](evidence/v14-browser-checks.json).
- 보호 파일 해시: [v14-protected-files.json](evidence/v14-protected-files.json).

변경: `index.html`, `src/style.css`, `vite.config.ts`, `tests/verify.mjs`, `README.md`, `docs/MVP_VERIFICATION.md`.
신규: `about.html`, `privacy.html`, `terms.html`, `src/static-page.css`, `public/robots.txt`, `public/sitemap.xml`, 위 `docs/evidence/` 증빙.
재생성: `dist/`, `.vite/verification/` (제외 산출물).

`AGENTS.md`, `docs/GDD.md`, `src/game/constants.ts`, `spawner.ts`, `engine.ts`, `input.ts`, `bgm.ts`, `audio.ts`는 수정하지 않았습니다. Git 명령은 실행하지 않았습니다. GitHub 저장소 생성·커밋·푸시는 별도 세션 담당 범위입니다.

---

# SQUISH DODGE v1.3 칩튠 BGM 자체 점검

검증일: 2026-12-09. GDD v1.3 6장·7장·9장의 코드 생성 BGM, 페이즈 템포, 개별 사운드 설정과 미리듣기를 반영했습니다.

## 실행 결과

| 항목 | 결과 |
| --- | --- |
| `npm run typecheck` | 성공, 오류 0건 |
| `npm test` | **29개 그룹 통과**: 기존 23개 + BGM 6개, 경고 0건 |
| `npm run build` | 성공, JS 43.85kB / CSS 8.79kB / HTML 1.56kB |
| 개발 서버 | `http://127.0.0.1:5173/` HTTP 200, 기존 keep-open 서버 유지 |
| 정적 빌드 | `http://127.0.0.1:4174/`에서 BGM 미리듣기·오디오 그래프·설정 화면 확인 |
| PC·모바일 UI | 두 서버 모두 카드 경계 이탈·내부 스크롤·텍스트 넘침 0건, 콘솔 오류 0건 |
| 공정성 회귀 | 500시드×180초: 위험 구간 541,677쌍, 게이트 11,608개, 활성 블록 여유 검사 31,918건 통과 |

## 음악 구성

- **64개의 16분 스텝 = 2박 마디 8개**, A 32스텝 / B 32스텝입니다. C장조 `C–G–Am–F / C–G–F–G` 진행을 사용합니다. 음표 사이 쉼과 긴 음을 섞고, 마지막 G4–B4에서 첫 C5로 연결되도록 구성했습니다.
- 리드: 사각파, 2200Hz lowpass, 8ms 어택, 짧은 음과 1.65스텝 길이의 긴 음. 부드러운 감쇠와 25ms 릴리스를 사용합니다.
- 베이스: 삼각파, 850Hz lowpass, C2/C3·G2/G3·A2/A3·F2/F3 옥타브 도약.
- 퍼커션: 125→42Hz의 짧은 사인파 킥과 4800Hz highpass 노이즈 하이햇. 로컬 PRNG로 노이즈 버퍼를 생성하여 게임플레이의 Math.random 스트림을 소비하지 않습니다.
- 3페이즈부터 리드 채널에 작은 아르페지오 포인트를 더합니다. 4페이즈에서는 하이햇 밀도를 높입니다.
- BGM 전용 게인은 마스터 아래 **0.6**으로 연결해 SFX 경로 대비 40% 낮게 설정했습니다. 리드·베이스·킥·하이햇의 개별 레벨도 제한합니다.

| 생존 시간 | BPM | 레이어 |
| --- | --- | --- |
| 0..15초 | 128 | 리드·베이스·가벼운 킥 |
| 15..35초 | 136 | 오프비트 하이햇 추가 |
| 35..60초 | 144 | 아르페지오 추가 |
| 60초 이상 | 152 | 하이햇 밀도 증가 |

128 BPM 미리듣기 한 루프는 약 7.5초입니다. 외부 음원 파일과 새 런타임 의존성은 추가하지 않았습니다.

## 스케줄링·수명 주기

- 25ms setInterval이 AudioContext.currentTime 기준으로 100ms 앞의 노트를 예약합니다. requestAnimationFrame의 빈도와 독립적입니다.
- 타이머가 지연되면 원래 박자 그리드를 유지하며 지난 스텝을 건너뛰고 현재 이후 음만 예약하므로 과거 음이 한꺼번에 재생되지 않습니다.
- paused/dying/over/title, blur/visibilitychange, 전체 음소거, BGM OFF, 볼륨 0%는 스케줄러를 중지합니다. 게인을 약 30ms 동안 낮추고 활성·미래 소스도 정지시킵니다.
- 일시정지는 취소한 미래 스텝과 다음 박자까지의 남은 시간을 보존합니다. 재개 시 이 위치에서 이어갑니다. 새 게임은 스텝 0으로 시작합니다. 음소거 상태에서 새 게임을 시작했다가 나중에 해제해도 스텝 0 리셋 요청이 유지됩니다.
- Engine의 die 경로와 pause 경로에서 오디오 상태를 즉시 알립니다. 피격 SFX가 시작될 때 BGM은 이미 정지 절차에 들어갑니다.
- 미리듣기는 별도의 64스텝 제한으로 한 루프 뒤 자동 종료합니다. ■, 모달 닫기, 새 게임, 탭 비활성화도 미리듣기를 종료합니다.

## 설정·호환성

| 키 | 기본값 | 의미 |
| --- | --- | --- |
| `squish_dodge_sfx_enabled` | true | 효과음 개별 ON/OFF |
| `squish_dodge_bgm_enabled` | true | 배경음악 개별 ON/OFF |
| `squish_dodge_muted` | false | HUD ♪/MUTE의 전체 음소거 |
| `squish_dodge_volume` | 0.7 | SFX와 BGM 공통 마스터 볼륨 |

기존 Audio.muted 읽기·쓰기와 음소거 저장 복원 검증을 유지했습니다. SFX ON, BGM ON, ▶ 미리듣기는 전체 음소거를 해제합니다. 미리듣기를 누르면 BGM도 ON으로 저장합니다. 볼륨 0%는 사용자 설정대로 유지합니다.

설정에 BGM [▶/■] [ON/OFF] 행을 추가하고 패딩·행 간격을 줄였습니다. 크레딧은 `v1.3 · Pixel Adventure 1 (CC0) · Galmuri (OFL)`입니다. 기존 안전 일시정지, 입력 차단, 2단계 기록 초기화, 공유 기능을 유지합니다.

## 자동 검증 추가 6개 그룹

1. 128/136/144/152 경계 매핑, 64스텝 A/B와 8개 코드, C장조 음계·유효 주파수, 페이즈별 하이햇·아르페지오.
2. 25ms 타이머·100ms 룩어헤드, 세 필터, 30ms 정지, 재개 시 스텝/박자 보존, 100초 지연 뒤 노트 폭주 방지.
3. 미리듣기 정확히 64스텝, 한 루프 뒤 타이머 자동 해제, 게임 RNG 미소비.
4. playing 시작, paused/dying/over/title 정지, BGM OFF/전체 음소거/볼륨 0에서 노트 미생성, 음소거 새 게임의 스텝 0 보존, 피격 시 즉시 정지.
5. SFX와 BGM 독립 저장·복원, ON 시 전체 음소거 해제, 미리듣기 토글, 모달 닫기·새 게임 시 종료.
6. blur/visibilitychange에서 미리듣기와 타이머 종료, 복귀 시 미리듣기 자동 재생 및 과거 노트 폭주 없음.

테스트는 실제 Bgm 스케줄러와 오디오 노드 모의 객체를 사용합니다. 기존 물리·이미지·공유·설정 23개 그룹은 그대로 통과합니다.

## 브라우저 증빙

정적 빌드에서 전체 음소거 상태로 ▶를 눌렀을 때 `muted=false`, HUD ♪, 미리듣기 ■ 전환을 확인했습니다. 실제 AudioContext는 running, 마스터 게인은 약 0.7, BGM 게인은 약 0.6이며 lowpass 2200/850Hz와 highpass 4800Hz 노드가 생성됐습니다. 실제 노트 소스 생성도 확인했습니다. 한 루프 자동 종료·정지/재개·버스트 차단은 위 자동 검증으로 확인했습니다. 스피커 음색·체감 밸런스 평가는 사용자가 ▶로 바로 확인할 수 있습니다.

- dist PC 1214×714: [desktop-settings.png](evidence/desktop-settings.png).
- dist 모바일 390×844: [mobile-settings.png](evidence/mobile-settings.png).
- 개발 서버 PC: [desktop-settings-dev.png](evidence/desktop-settings-dev.png).
- 개발 서버 모바일: [mobile-settings-dev.png](evidence/mobile-settings-dev.png).

두 서버·두 화면 크기 모두 카드가 .screen 안에 들어가고 내부 스크롤·텍스트 넘침·클리핑·페이지 가로 넘침이 없음을 좌표와 scrollWidth/scrollHeight로 확인했습니다. 기존 Pixel Adventure·Galmuri·파비콘·OG 이미지는 유지합니다.

## 변경 파일 및 보존 항목

- 신규 `src/game/bgm.ts`: 악보·페이즈 순수 함수, 3채널 합성, 룩어헤드 스케줄러.
- `src/game/audio.ts`: BGM 게인·수명 주기·미리듣기·개별 사운드·마스터 음소거 연결.
- `src/game/settings.ts`: SFX/BGM 키 저장·복원 및 모달 닫기 훅.
- `src/game/engine.ts`: 사망·일시정지 오디오 상태 통지. 물리·히트박스·점수 계산은 변경하지 않았습니다.
- `src/main.ts`, `src/style.css`: BGM 설정 행, ▶/■, ♪/MUTE, v1.3 크레딧 및 무스크롤 배치.
- `tests/verify.mjs`, `README.md`, 이 보고서, 위 설정 화면 증빙 4장.
- `dist/`, `.vite/verification/`은 재생성된 git 제외 산출물입니다.

`AGENTS.md`, `docs/GDD.md`, `constants.ts`, `spawner.ts`의 SHA-256은 작업 전후 동일합니다. 서버는 작업 종료 후에도 유지합니다. 실제 배포와 별도 기기 음향·조작감 최종 평가는 기존 후속 검수로 남습니다.
