# ocdol v2.1

[ocdol 홈](https://ocdol.com/)에서 **▶ 게임 시작하기**를 눌러 [게임 목록](https://ocdol.com/games)으로 이동하면 [SQUISH DODGE](https://ocdol.com/squish-dodge)를 플레이할 수 있습니다.

몸을 홀쭉하게 또는 납작하게 변형하며 낙하 블록과 측면 미사일을 피하는 픽셀 아케이드입니다.
기획 기준은 [docs/GDD.md](docs/GDD.md)입니다. v1.1은 Pixel Adventure 스프라이트를 사용하고 효과음은 코드로 생성합니다. 이미지 로드 전·실패 시에는 코드 도트 그래픽으로 폴백합니다.

```sh
npm install
npm run dev
```

- 이동: `← / →` 또는 `A / D`
- 홀쭉 / 납작: `↑ / ↓` 또는 `W / S` 홀드, 떼면 복귀
- 반대 방향 동시 입력: 마지막에 누른 입력 우선
- 시작 / 재시작: `Space / Enter` 또는 화면 버튼
- 일시정지 / 재개: `P / Esc` 또는 HUD 버튼
- 터치 환경 및 좁은 화면: 하단 버튼에서 이동과 변형을 동시에 홀드
- 환경 설정: HUD의 `⚙`에서 SFX와 BGM을 개별 ON/OFF하고 마스터 볼륨(기본 70%), 화면 흔들림, 터치 패드 AUTO/ON/OFF를 저장합니다. 플레이 중 설정을 열면 일시정지되며 닫은 뒤 `RESUME`으로 안전하게 재개합니다.
- BGM 듣기: 새로고침 → `⚙` → 배경음악 옆 `▶`. 약 한 루프를 듣거나 `■`/`CLOSE`로 정지할 수 있습니다. 미리듣기와 SFX/BGM의 ON 동작은 전체 음소거를 해제합니다. 볼륨 0% 설정은 그대로 유지됩니다.
- HUD의 `♪ / MUTE`는 SFX와 BGM을 함께 끄는 전체 음소거입니다. 개별 SFX/BGM 설정과 별도로 저장됩니다.
- 기록 초기화: 설정의 `RESET RECORD`를 누른 뒤 3초 안에 `CONFIRM?`를 다시 누르면 최고 기록을 지웁니다.
- 결과 공유: 게임오버의 `SHARE`로 점수·생존 시간·최고 기록·게임 URL을 복사합니다. Clipboard API → execCommand → 시스템 공유 순서로 폴백하며 성공 시 `COPIED!`를 1.8초 표시합니다.

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

배포는 Cloudflare Workers Static Assets를 사용합니다. 빌드 명령은 `npm run build`이며, `wrangler.jsonc`가 `./dist`를 정적 에셋 디렉터리로 지정합니다. 커스텀 도메인은 `https://ocdol.com`입니다. 서비스 도메인에서 홈은 `/`, 게임 목록은 `/games`, 게임은 `/squish-dodge`로 제공됩니다.
런타임 의존성 및 별도 서버는 없습니다. 최고 점수·최장 생존 시간·음소거 설정은 브라우저에 저장됩니다.
Canonical URL, 공유 카드, 구조화 데이터, sitemap 및 robots.txt에는 `https://ocdol.com`을 사용합니다.

자체 검증 결과와 확인 범위는 [docs/MVP_VERIFICATION.md](docs/MVP_VERIFICATION.md)를 참고하세요.

그래픽은 [Pixel Adventure 1 — Pixel Frog](https://pixelfrog-assets.itch.io/pixel-adventure-1)의 CC0 1.0 에셋 중 사용하는 PNG 15개만 포함합니다. 한글 픽셀 폰트는 [Galmuri](https://github.com/quiple/galmuri)(SIL OFL 1.1)를 jsDelivr CDN에서 로드하며, 연결 실패 시 시스템 폰트로 표시됩니다. 프레임·투명 여백 측정값은 [에셋 매니페스트](docs/ASSET_MANIFEST.json)에 기록했습니다.

선별 추출과 측정을 다시 실행하려면 Python 3와 Pillow가 설치된 환경에서 `py -3 scripts/extract-assets.py "원본 ZIP 경로"`를 실행하세요. 이 도구는 게임 실행·빌드에 필요하지 않습니다.

24×24 [OD 픽셀 배지](public/ocdol-badge.svg)는 프로젝트의 [B4 시안](docs/icon-drafts/b4-od-pixel-emblem.svg)에 기반합니다. PNG 파비콘(64×64)은 투명 바탕에 3배, Apple 아이콘(180×180)은 Playdate 옐로우 바탕에 6배로 배지를 확대했습니다. OG 카드(1200×630)는 포함된 CC0 스프라이트로 구성합니다. `py -3 scripts/generate-brand-assets.py`로 PNG 세 종을 재현할 수 있습니다.

BGM은 외부 음원 없이 Web Audio로 합성합니다. C장조 `C–G–Am–F / C–G–F–G`의 A/B 구조이며, 2박 마디 8개에 16분 스텝 64개를 담았습니다. 필터를 거친 사각파 리드·삼각파 베이스·킥/하이햇을 사용하고 15/35/60초에 128→136→144→152 BPM으로 올라갑니다. 3페이즈부터 아르페지오를 추가합니다. 25ms 타이머가 100ms 앞의 음을 예약하며, 일시정지·사망·탭 비활성화 때는 예약을 취소하고 약 30ms 페이드로 멈춥니다.

## v2.1 타이틀 홈 · 게임 목록

홈의 OD 배지와 시작 버튼 아래에서 플레이 가이드, 개발 노트, FAQ를 찾아볼 수 있습니다. 홈과 게임 목록 탐색은 JavaScript 없이 동작합니다. JavaScript를 켜면 `/games`의 SQUISH DODGE 카드에 같은 브라우저에 저장된 최고 기록이 표시됩니다. 게임 상세 공략은 `/squish-dodge#guide`에서 읽을 수 있습니다.

홈, 게임 목록, 게임, FAQ, 개발 노트, 소개, 문의, 개인정보처리방침, 이용약관, 404를 Vite 멀티페이지 입력 10개로 빌드합니다. 사이트맵에는 공개 클린 URL 9개를 등록합니다. 홈의 읽을거리 아이콘은 [Pixelarticons](https://pixelarticons.com/)(MIT)를 사용하고, 본문은 Google Fonts의 [IBM Plex Sans KR](https://fonts.google.com/specimen/IBM+Plex+Sans+KR)(SIL OFL 1.1)과 시스템 폴백으로 표시합니다.

빌드 후 `npx wrangler dev`로 Workers 라우팅을 확인할 수 있습니다. 기존 `*.html` 주소 8개는 `public/_redirects`에 따라 클린 URL로 301 이동합니다. `wrangler.jsonc`의 `auto-trailing-slash`와 `404-page` 설정으로 없는 경로와 미등록 `/ads.txt`에서는 커스텀 404 페이지를 HTTP 404로 반환합니다.

애드센스 심사 준비 범위는 가이드·신뢰 페이지·문의처·개인정보처리방침입니다. 실제 심사 신청 시 Search Console에서 색인을 확인하고 발급받은 검증 코드와 `public/ads.txt`를 적용하세요.
