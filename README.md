# SQUISH DODGE v1.4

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

Cloudflare Pages 설정은 빌드 명령 `npm run build`, 출력 디렉터리 `dist`입니다.
런타임 의존성 및 별도 서버는 없습니다. 최고 점수·최장 생존 시간·음소거 설정은 브라우저에 저장됩니다.
SNS 크롤러용 `og:image`와 `twitter:image`는 기본 배포 주소의 절대 URL을 사용합니다. 도메인 변경 방법은 아래 v1.4 안내를 참고하세요.

자체 검증 결과와 확인 범위는 [docs/MVP_VERIFICATION.md](docs/MVP_VERIFICATION.md)를 참고하세요.

그래픽은 [Pixel Adventure 1 — Pixel Frog](https://pixelfrog-assets.itch.io/pixel-adventure-1)의 CC0 1.0 에셋 중 사용하는 PNG 15개만 포함합니다. 한글 픽셀 폰트는 [Galmuri](https://github.com/quiple/galmuri)(SIL OFL 1.1)를 jsDelivr CDN에서 로드하며, 연결 실패 시 시스템 폰트로 표시됩니다. 프레임·투명 여백 측정값은 [에셋 매니페스트](docs/ASSET_MANIFEST.json)에 기록했습니다.

선별 추출과 측정을 다시 실행하려면 Python 3와 Pillow가 설치된 환경에서 `py -3 scripts/extract-assets.py "원본 ZIP 경로"`를 실행하세요. 이 도구는 게임 실행·빌드에 필요하지 않습니다.

파비콘(64×64), Apple 아이콘(180×180), OG 카드(1200×630)는 포함된 CC0 스프라이트로 생성했습니다. `py -3 scripts/generate-brand-assets.py`로 재현할 수 있습니다.

BGM은 외부 음원 없이 Web Audio로 합성합니다. C장조 `C–G–Am–F / C–G–F–G`의 A/B 구조이며, 2박 마디 8개에 16분 스텝 64개를 담았습니다. 필터를 거친 사각파 리드·삼각파 베이스·킥/하이햇을 사용하고 15/35/60초에 128→136→144→152 BPM으로 올라갑니다. 3페이즈부터 아르페지오를 추가합니다. 25ms 타이머가 100ms 앞의 음을 예약하며, 일시정지·사망·탭 비활성화 때는 예약을 취소하고 약 30ms 페이드로 멈춥니다.

## v1.4 정적 콘텐츠와 검색 안내

게임 아래에는 JavaScript 실행 없이 읽을 수 있는 한국어 소개·조작법·장애물 공략·점수 팁·업데이트 기록이 있습니다. `about.html`, `privacy.html`, `terms.html`은 JS 없이 열리는 개별 정적 페이지이며 Vite 멀티페이지 입력으로 함께 빌드합니다. 게임은 기존 `#app`에만 마운트합니다.

실제 플레이: [SQUISH DODGE](https://squish-dodge.ocdol.workers.dev). 커스텀 도메인을 연결하면 `public/sitemap.xml`의 네 `<loc>`, `public/robots.txt`의 `Sitemap:` 주소, `index.html`의 `og:image`, `twitter:image`, `og:url`과 canonical URL을 실제 HTTPS 도메인으로 바꾼 뒤 다시 빌드하세요. 사이트맵은 XML 네임스페이스와 각 페이지 경로를 유지하고 실제 콘텐츠 변경 시 `lastmod`도 갱신하세요. 하위 경로에 호스팅할 때는 사이트맵 URL에도 해당 경로를 포함하세요. 게임·페이지·에셋의 상대 경로 및 Vite `base: './'`는 유지합니다.

현재 광고 스크립트는 포함하지 않습니다. 향후 실제 광고를 도입할 때 개인정보처리방침의 광고 처리 내용과 필요한 동의 절차를 갱신해야 하며, 정적 안내 추가 자체가 광고 심사 승인을 보장하지는 않습니다.
