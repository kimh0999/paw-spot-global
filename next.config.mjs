import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/**
 * Content-Security-Policy — **아직 보고 전용이다.**
 *
 * `Content-Security-Policy-Report-Only`로 내보내므로 무엇도 차단하지 않는다.
 * 위반만 브라우저 콘솔에 남긴다. 강제로 바꾸기 전에 남은 조건은
 * `docs/02-design/CSP-적용-현황.md`에 적었다.
 *
 * 출처는 코드에서 실제로 불러오는 것만 넣었다.
 * - `script-src`: 우리 번들과 NAVER Maps JS(`lib/maps/naver-maps-loader.ts`가
 *   `oapi.map.naver.com`에서 스크립트를 붙이고, SDK가 인증·지도 스타일을 JSONP로
 *   `oapi.map.naver.com`·`nrbe.map.naver.net`에서 받는다). **`unsafe-inline`·`unsafe-eval`을 넣지 않았다** —
 *   위반을 지우려고 넣으면 CSP를 두는 이유가 없어진다. Next의 하이드레이션 인라인
 *   스크립트가 여기서 걸리며, 그것이 nonce가 필요한지 판단할 근거다.
 * - `style-src`에만 `unsafe-inline`을 둔다. Tailwind·Next·지도 SDK가 인라인 스타일을 쓰고,
 *   스타일 인라인은 스크립트 인라인과 위험이 다르다.
 * - `img-src`에 `https:`를 연 것은 장소 사진(`thumbnailUrl`)이 관리자가 넣는 외부 주소라
 *   호스트를 미리 셀 수 없기 때문이다. 스킴은 `lib/validation/url.ts`가 http/https로 막는다.
 * - `font-src`는 `'self'`면 충분하다. `next/font/google`이 빌드 때 내려받아
 *   `/_next/static/media`에서 직접 서빙한다(빌드 CSS에 외부 폰트 URL이 없다).
 *   Google 지도가 Roboto를 부르던 `fonts.googleapis.com`·`fonts.gstatic.com`은 지도 교체로 뺐다.
 * - `connect-src`의 네이버 출처는 지도 SDK가 타일·설정을 받는 곳이다. **키를 넣은 실제 화면에서
 *   위반 보고로 다시 확인해야 한다** — 하위 도메인을 넓게 열었다. SDK의 오류 수집
 *   (`kr-col-ext.nelo.navercorp.com`)은 지도 동작과 무관해 넣지 않았다.
 * - `frame-ancestors 'none'`으로 다른 사이트가 이 화면을 감싸지 못하게 한다.
 */
const cspReportOnly = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self' https://accounts.google.com",
  "script-src 'self' https://oapi.map.naver.com https://*.map.naver.net",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  "connect-src 'self' https://*.map.naver.com https://*.map.naver.net",
  "frame-src 'self' https://accounts.google.com",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 격리 실행용. 두 번째 dev 서버를 띄울 때 **빌드 산출물까지 나눈다** —
  // `.next`를 공유하면 이미 떠 있는 서버의 캐시를 서로 덮어쓴다.
  //   NEXT_DIST_DIR=.next-test DATABASE_URL=<격리 DB> npx next dev -p 3100
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // 공유 미리보기 이미지(`app/api/og`)가 실행 중에 읽는 한글 폰트. 코드에서 import하지 않아 추적에 안 잡힌다.
  outputFileTracingIncludes: {
    "/api/og": ["./src/assets/fonts/**/*"],
  },
  turbopack: {
    resolveAlias: {
      "tw-animate-css": "./node_modules/tw-animate-css/dist/tw-animate.css",
      "shadcn/tailwind.css": "./node_modules/shadcn/dist/tailwind.css",
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy-Report-Only", value: cspReportOnly },
          // CSP를 모르는 브라우저를 위한 최소한의 보완. `frame-ancestors`와 같은 뜻이다.
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
