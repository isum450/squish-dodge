# ocdol v2.2

[ocdol 홈](https://ocdol.com/)에서 **▶ 게임 시작하기**를 눌러 [게임 목록](https://ocdol.com/games)으로 이동하면 [SQUISH DODGE](https://ocdol.com/squish-dodge)를 플레이할 수 있습니다.

몸을 홀쭉하게 또는 납작하게 변형하며 낙하 블록과 측면 미사일을 피하는 픽셀 아케이드입니다.
기획 기준은 [docs/GDD.md](docs/GDD.md)입니다. Pixel Adventure 스프라이트를 사용하고 효과음은 코드로 생성합니다. 이미지 로드 전·실패 시에는 코드 도트 그래픽으로 폴백합니다.

`grid`의 가로 격자선은 지평선에서 바닥으로 스크롤하고, `forest`의 반딧불이는 천천히 떠다니며 명멸합니다. 사선 공격의 예고 점선은 착지 브래킷 쪽으로 흐릅니다. 네 페이즈의 배경 면 8색과 핵심 게임플레이 7색은 모든 조합에서 WCAG 명도 대비 3:1 이상을 유지합니다.

## v2.2 플레이 가이드

- **CLASSIC**은 매번 새로운 시드로 시작합니다. **DAILY RUN**은 로컬 날짜를 기준으로 같은 날 같은 배경을 사용합니다. 같은 움직임에는 같은 패턴이 재현됩니다. 게이트, 오브 배치와 사선 조준은 플레이어의 위치에 반응합니다.
- 6초부터 **High Star**는 ↑ SLIM, **Low Gem**은 ↓ FLAT으로 모읍니다. 6.5초가 지나면 사라지고, 마지막 1.5초에는 깜빡입니다. 한 번에 +40점, 3연속부터 매번 GOLD +60점입니다. 하나를 놓치면 연속 횟수가 초기화됩니다.
- 40초부터 **Dual Low Pincer**가 양쪽 벽에서 동시에 옵니다. 두 톱날이 모두 지나갈 때까지 ↓를 유지하세요. 45초부터 **Slant**의 주황 점선과 바닥 브래킷이 나타납니다. 경고가 뜬 순간 착지점이 고정되므로 다른 곳으로 이동하세요.
- 생존 1초당 10점, 8px 이내 CLOSE CALL은 장애물마다 한 번 +25점입니다. 게임오버 리포트에는 랭크, 생존 시간, 페이즈, CLOSE와 ORB 횟수, 다음 목표가 표시됩니다. RETRY로 바로 재도전하거나 ◀ TITLE로 돌아가 모드를 바꿀 수 있습니다.

| 페이즈 | 시작 | 배너 | BGM | 추가 패턴 |
| --- | --- | --- | --- | --- |
| P1 | 0초 | WARM UP | 128 BPM | 단발 낙하, 오브, 저공 톱날 |
| P2 | 15초 | SPEED UP! | 136 BPM | 좁은 게이트, 대형 낙하 |
| P3 | 35초 | RUSH! | 144 BPM | 고공 철구, 핀서, 조준 사선 |
| P4 | 60초 | OVERDRIVE! | 152 BPM | 전 패턴 최고 속도와 밀도 |

### 랭크와 스킨

D 0점 · C 200점 · B 450점 · A 800점 · S 1,300점 · S+ 2,000점부터 해당 랭크를 받습니다.

기본 MINT 외에 한 판 600점으로 GOLD, CLOSE CALL 5회로 CYBER, 오브 5개로 SAKURA가 열립니다. 첫 CLOSE CALL, 60초 생존, DAILY 15초 생존을 합쳐 총 6개 업적입니다. 타이틀의 SKINS 또는 설정의 SKINS 탭에서 진행 상황을 보고 스킨을 선택하세요.

브라우저는 업적과 선택 스킨을 `squish_dodge_meta_v1`, 당일 기록을 `squish_dodge_daily_record`에 저장합니다. 날짜가 바뀌면 데일리 기록만 새로 시작합니다. 자정을 넘긴 판은 시작 날짜로 결과를 보여 주고 새 날짜 기록에 합산하지 않습니다. 플레이 도중 저장소를 쓸 수 없어도 게임은 계속됩니다.

### Changelog · v2.2

- 타이틀에 도트 레터링을 적용했습니다. CLASSIC은 매 판 도시 야경(`city`), 별빛 유적(`ruins`), 신스 그리드(`grid`), 달빛 숲(`forest`) 중 하나를 무작위로 선택합니다. 페이즈가 바뀌어도 실루엣은 그대로 유지됩니다.
- 조준 사선, 양방향 핀서, 두 변형 오브, 페이즈 배너와 상태 스트립을 추가했습니다. 변형은 70ms 보간, 발밑 먼지 두 개와 미세 도트 일곱 개, 기존 3종 효과음으로 유지합니다.
- 데일리 런, 랭크, 업적, 스킨, 결과 리포트, 공유 통계와 터치 슬라이드를 추가했습니다.

## 실행과 조작

```sh
npm install
npm run dev
```

- 이동: `← / →` 또는 `A / D`
- 홀쭉 / 납작: `↑ / ↓` 또는 `W / S` 홀드, 떼면 복귀
- 반대 방향 동시 입력: 마지막에 누른 입력 우선
- 시작 / 재시작: `Space / Enter` 또는 화면 버튼
- 일시정지 / 재개: `P / Esc` 또는 HUD 버튼
- 터치 환경 및 좁은 화면: 하단 버튼에서 이동과 변형을 동시에 홀드합니다. 같은 패드 안에서 엄지 슬라이드로 버튼을 바꾸고, 패드 밖으로 나가면 해제합니다.
- 환경 설정: HUD의 `⚙`에서 SFX와 BGM을 개별 ON/OFF하고 마스터 볼륨(기본 70%), 화면 흔들림, 터치 패드 AUTO/ON/OFF를 저장합니다. 플레이 중 설정을 열면 일시정지되며 닫은 뒤 `RESUME`으로 안전하게 재개합니다.
- BGM 듣기: 새로고침 → `⚙` → 배경음악 옆 `▶`. 약 한 루프를 듣거나 `■`/`CLOSE`로 정지할 수 있습니다. 미리듣기와 SFX/BGM의 ON 동작은 전체 음소거를 해제합니다. 볼륨 0% 설정은 그대로 유지됩니다.
- HUD의 `♪ / MUTE`는 SFX와 BGM을 함께 끄는 전체 음소거입니다. 개별 SFX/BGM 설정과 별도로 저장됩니다.
- 기록 초기화: 설정의 `RESET RECORD`를 누른 뒤 3초 안에 `CONFIRM?`를 다시 누르면 두 모드의 최고 기록을 지웁니다. 업적과 스킨은 유지됩니다.
- 결과 공유: 게임오버의 `SHARE`로 점수·생존 시간·최고 기록·모드·랭크·페이즈·CLOSE·ORB·게임 URL을 복사합니다. Clipboard API → execCommand → 시스템 공유 순서로 폴백하며 성공 시 `COPIED!`를 1.8초 표시합니다.

## 검증과 배포

`npm test`는 실제 TypeScript 모듈을 불러와 기존 게임·포털 38개와 신규 게임플레이 35개를 합쳐 총 73개 그룹을 검증합니다. 500시드 × 180초의 120Hz 시뮬레이션으로 게이트 통로와 사선 착지점을 검사하고, 224쌍의 색 대비와 배경 캐시, 엄지 슬라이드, DAILY 키보드 리플레이의 S+ 달성 및 재시작을 확인합니다.

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

배포는 Cloudflare Workers Static Assets를 사용합니다. 빌드 명령은 `npm run build`이며, `wrangler.jsonc`가 `./dist`를 정적 에셋 디렉터리로 지정합니다. 커스텀 도메인은 `https://ocdol.com`입니다. 서비스 도메인에서 홈은 `/`, 게임 목록은 `/games`, 게임은 `/squish-dodge`로 제공됩니다.
런타임 의존성 및 별도 서버는 없습니다. 최고 점수·최장 생존 시간·음소거 설정은 브라우저에 저장됩니다.
Canonical URL, 공유 카드, 구조화 데이터, sitemap 및 robots.txt에는 `https://ocdol.com`을 사용합니다.

초기 MVP 검증 범위는 [docs/MVP_VERIFICATION.md](docs/MVP_VERIFICATION.md)를 참고하세요.

## 에셋과 사운드

그래픽은 [Pixel Adventure 1 — Pixel Frog](https://pixelfrog-assets.itch.io/pixel-adventure-1)의 CC0 1.0 에셋 중 사용하는 PNG 15개만 포함합니다. 한글 픽셀 폰트는 [Galmuri](https://github.com/quiple/galmuri)(SIL OFL 1.1)를 jsDelivr CDN에서 로드하며, 연결 실패 시 시스템 폰트로 표시됩니다. 프레임·투명 여백 측정값은 [에셋 매니페스트](docs/ASSET_MANIFEST.json)에 기록했습니다.

선별 추출과 측정을 다시 실행하려면 Python 3와 Pillow가 설치된 환경에서 `py -3 scripts/extract-assets.py "원본 ZIP 경로"`를 실행하세요. 이 도구는 게임 실행·빌드에 필요하지 않습니다.

24×24 [OD 픽셀 배지](public/ocdol-badge.svg)는 B4 시안에 기반합니다. [검증용 B4 사본](docs/icon-drafts/b4-od-pixel-emblem.svg)은 v2.1 공개 배지에 기존 검사가 지정한 노란 배경을 복원한 파일입니다. PNG 파비콘(64×64)은 투명 바탕에 3배, Apple 아이콘(180×180)은 Playdate 옐로우 바탕에 6배로 배지를 확대했습니다. OG 카드(1200×630)는 포함된 CC0 스프라이트로 구성합니다. `py -3 scripts/generate-brand-assets.py`로 PNG 세 종을 재현할 수 있습니다.

BGM은 외부 음원 없이 Web Audio로 합성합니다. C장조 `C–G–Am–F / C–G–F–G`의 A/B 구조이며, 2박 마디 8개에 16분 스텝 64개를 담았습니다. 필터를 거친 사각파 리드·삼각파 베이스·킥/하이햇을 사용하고 15/35/60초에 128→136→144→152 BPM으로 올라갑니다. 3페이즈부터 아르페지오를 추가합니다. 25ms 타이머가 100ms 앞의 음을 예약하며, 일시정지·사망·탭 비활성화 때는 예약을 취소하고 약 30ms 페이드로 멈춥니다.

## ocdol.com v2.2 배포 구조

홈의 OD 배지와 시작 버튼 아래에서 플레이 가이드, 개발 노트, FAQ를 찾아볼 수 있습니다. 홈과 게임 목록 탐색은 JavaScript 없이 동작합니다. JavaScript를 켜면 `/games`의 SQUISH DODGE 카드에 같은 브라우저에 저장된 최고 기록이 표시됩니다. 게임 상세 공략은 `/squish-dodge#guide`에서 읽을 수 있습니다.

홈, 게임 목록, 게임, FAQ, 개발 노트, 소개, 문의, 개인정보처리방침, 이용약관, 404를 Vite 멀티페이지 입력 10개로 빌드합니다. 사이트맵에는 공개 클린 URL 9개를 등록합니다. 홈의 읽을거리 아이콘은 [Pixelarticons](https://pixelarticons.com/)(MIT)를 사용하고, 본문은 Google Fonts의 [IBM Plex Sans KR](https://fonts.google.com/specimen/IBM+Plex+Sans+KR)(SIL OFL 1.1)과 시스템 폴백으로 표시합니다.

빌드 후 `npx wrangler dev`로 Workers 라우팅을 확인할 수 있습니다. 기존 `*.html` 주소 8개는 `public/_redirects`에 따라 클린 URL로 301 이동합니다. `wrangler.jsonc`의 `auto-trailing-slash`와 `404-page` 설정으로 없는 경로와 미등록 `/ads.txt`에서는 커스텀 404 페이지를 HTTP 404로 반환합니다.

애드센스 심사 준비 범위는 가이드·신뢰 페이지·문의처·개인정보처리방침입니다. 실제 심사 신청 시 Search Console에서 색인을 확인하고 발급받은 검증 코드와 `public/ads.txt`를 적용하세요.
