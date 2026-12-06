import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";

import { DEFAULT_LOCALE } from "@/lib/constants";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { parseListShareConditions } from "@/lib/seo/list-share";
import { describeListShare } from "@/lib/seo/list-share-description";

/**
 * 공유 미리보기 이미지(카카오톡·메신저 카드). `publicPageMetadata`가 `og:image`로 이 주소를 건다.
 *
 * 글자는 주소에서 받지 않는다 — 허용 목록으로 걸러진 조건과 DB에 있는 동네만 그린다.
 * 받은 문자열을 그대로 그리면 누구나 이 도메인 이름으로 아무 문구의 이미지를 만들 수 있다.
 *
 * 폰트는 Noto Sans KR Bold를 KS X 1001 한글 2,350자 + ASCII로 줄인 것이다(OFL, 같은 폴더의 라이선스).
 * 그 밖의 글자는 이미지에서 빠질 수 있다. 배포 번들에는 `next.config.mjs`의 `outputFileTracingIncludes`로 넣는다.
 */
const fontData = readFile(join(process.cwd(), "src/assets/fonts/NotoSansKR-Bold-subset.otf"));

const SIZE = { width: 1200, height: 630 };
/** 미리보기는 자주 바뀌지 않는다. 메신저가 다시 긁어도 하루는 CDN이 답한다. */
const CACHE_CONTROL = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

// ImageResponse는 Tailwind를 읽지 못해 인라인 스타일만 받는다. 값은 globals.css 토큰과 같다.
const COLOR = {
  canvas: "#ffffff",
  primary: "#3e3272", // --color-primary
  text: "#1a1815", // --color-text
  textSecondary: "#57514a", // --color-text-secondary
  border: "#e7e0d5", // --color-border
};

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const rawLocale = params.get("locale");
  const locale = rawLocale && isSupportedLocale(rawLocale) ? rawLocale : DEFAULT_LOCALE;

  const [share, tSeo, font] = await Promise.all([
    describeListShare(locale, parseListShareConditions(params)),
    getTranslations({ locale, namespace: "seo" }),
    fontData,
  ]);
  // 조건이 없으면 서비스 소개 카드다.
  const headline = share.title ? share.subject : tSeo("home.title");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: COLOR.canvas,
          fontFamily: "Noto Sans KR",
        }}
      >
        <div style={{ display: "flex", fontSize: 36, color: COLOR.primary }}>{tSeo("siteName")}</div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          {share.neighborhood && (
            <div style={{ display: "flex", fontSize: 44, color: COLOR.textSecondary }}>{share.neighborhood}</div>
          )}
          <div style={{ display: "flex", fontSize: 84, color: COLOR.text, lineHeight: 1.2 }}>{headline}</div>
          {share.conditionLabels.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 16, marginTop: 28 }}>
              {share.conditionLabels.map((label) => (
                <div
                  key={label}
                  style={{
                    display: "flex",
                    fontSize: 34,
                    color: COLOR.primary,
                    border: `3px solid ${COLOR.primary}`,
                    borderRadius: 999,
                    padding: "8px 28px",
                  }}
                >
                  {label}
                </div>
              ))}
            </div>
          )}
        </div>

        <div
          style={{
            display: "flex",
            fontSize: 30,
            color: COLOR.textSecondary,
            borderTop: `2px solid ${COLOR.border}`,
            paddingTop: 24,
          }}
        >
          {tSeo("share.tagline")}
        </div>
      </div>
    ),
    {
      ...SIZE,
      fonts: [{ name: "Noto Sans KR", data: font, style: "normal", weight: 700 }],
      headers: { "Cache-Control": CACHE_CONTROL },
    },
  );
}
