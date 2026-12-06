import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import Header from "@/components/Header";
import HomeEmptyState from "@/components/home/HomeEmptyState";
import HomeFilterBar from "@/components/home/HomeFilterBar";
import HomePlaceSection from "@/components/home/HomePlaceSection";
import ShareButton from "@/components/places/ShareButton";
import ChooseNeighborhoodButton from "@/components/search/ChooseNeighborhoodButton";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getDefaultDog } from "@/lib/dogs/queries";
import { getFavoritePlaceIds } from "@/lib/favorites/queries";
import { DEFAULT_RADIUS_METERS, parseUrlCoord, summarizeOrigin } from "@/lib/geo/origin";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { NEIGHBORHOOD_URL_PARAM } from "@/lib/neighborhoods/cookie";
import { getRequestOrigin } from "@/lib/neighborhoods/request-origin";
import { selectHomeSections } from "@/lib/places/home-sections";
import { DEFAULT_PLACE_LIST_PARAMS, parsePlaceListParams } from "@/lib/places/place-list-params";
import { getPlaces } from "@/lib/places/queries";
import { parseListShareConditions, toListShareQuery, toUrlSearchParams } from "@/lib/seo/list-share";
import { describeListShare } from "@/lib/seo/list-share-description";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

/**
 * 이 페이지의 title·description·canonical·hreflang.
 *
 * locale마다 다시 만든다 — 한국어 문구가 영어 페이지로 넘어가지 않게 한다.
 */
export async function generateMetadata({
  params: paramsPromise,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const { locale } = await paramsPromise;
  if (!isSupportedLocale(locale)) return {};
  const [t, share] = await Promise.all([
    getTranslations({ locale, namespace: "seo" }),
    searchParams.then((raw) =>
      describeListShare(locale, parseListShareConditions(toUrlSearchParams(raw))),
    ),
  ]);

  // 공유 링크(`?n=…&size=…`)면 조건을 제목·설명·미리보기 이미지에 담는다.
  return publicPageMetadata({
    locale,
    path: "/",
    title: share.title ?? t("home.title"),
    description: share.title ? t("share.description", { title: share.title }) : t("home.description"),
    siteName: t("siteName"),
    shareQuery: toListShareQuery(share.conditions),
  });
}

interface HomeProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/** 쿼리에서 문자열 값만 남긴다. 링크를 만들 때 나머지 파라미터를 보존하는 데 쓴다. */
function toStringQuery(raw: Record<string, string | string[] | undefined>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(raw).flatMap(([key, value]) => (typeof value === "string" ? [[key, value]] : [])),
  );
}

/**
 * 홈 (DESIGN.md v3.0 §5 Home): 카테고리 줄 → 크기 칩 → 내 주변 → 최근 확인된 곳.
 *
 * 공개 장소 전체를 거리순으로 한 번 조회하고 섹션을 거기서 고른다. 기준점이 있으면 섹션 1은 반경 안만,
 * 모자라면 `조금 더 가면 있는 곳`이 반경 밖 가까운 곳으로 채운다. `radius=all`이면 반경 없이 모두 보여 준다.
 */
export default async function Home({ params, searchParams }: HomeProps) {
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "ko";
  const t = await getTranslations("home");
  const tSize = await getTranslations("search.dog.size");
  const query = toStringQuery(await searchParams);
  const showAllDistances = query.radius === "all";

  const user = await getCurrentUser();
  // 주소에 크기가 없으면 대표 반려견(처음 등록한 반려견) 크기로 거른다(설계 O1).
  const defaultDog = await getDefaultDog(user?.id);
  const defaultSize = defaultDog?.size ?? "all";
  const { category, filters } = parsePlaceListParams(new URLSearchParams(query), {
    dogSize: defaultSize,
  });
  const origin = await getRequestOrigin({
    user,
    urlCoord: parseUrlCoord(query.lat, query.lng),
    urlNeighborhoodId: query[NEIGHBORHOOD_URL_PARAM] ?? null,
    locale,
  });
  const hasOrigin = origin.kind !== "none";

  const [places, favoritePlaceIds] = await Promise.all([
    getPlaces({
      lat: hasOrigin ? origin.lat : undefined,
      lng: hasOrigin ? origin.lng : undefined,
      sort: hasOrigin ? "distance" : "recent",
    }),
    user ? getFavoritePlaceIds(user.id) : Promise.resolve<string[]>([]),
  ]);

  const referenceDate = new Date();
  const { nearby, nearbyCount, inRadiusCount, further, recent } = selectHomeSections({
    places,
    category,
    dogSize: filters.dogSize,
    referenceDate,
    radiusMeters: hasOrigin && !showAllDistances ? DEFAULT_RADIUS_METERS : undefined,
  });

  const hasConditions = category !== "all" || filters.dogSize !== "all";
  // 공유 링크: 홈이 실제로 거른 조건(카테고리·크기)과 동네만 싣는다. 현재 위치 좌표는 싣지 않는다.
  const shareConditions = {
    neighborhoodId: origin.kind === "neighborhood" ? origin.neighborhood.id : null,
    category,
    filters: { ...DEFAULT_PLACE_LIST_PARAMS.filters, dogSize: filters.dogSize },
  };
  const [share, tShare] = await Promise.all([
    describeListShare(locale, shareConditions),
    getTranslations("seo"),
  ]);
  const shareQuery = toListShareQuery(shareConditions);
  // 조건 풀기: 대표 반려견이 있으면 `size=all`을 남겨야 크기 조건이 실제로 풀린다.
  const clearedQuery = {
    ...Object.fromEntries(
      Object.entries(query).filter(([key]) => key !== "category" && key !== "size"),
    ),
    ...(defaultDog ? { size: "all" } : {}),
  };

  function renderNearbyEmpty() {
    if (places.length === 0) return <HomeEmptyState kind="noPlaces" />;
    if (inRadiusCount === 0 && hasOrigin && !showAllDistances) {
      return (
        <HomeEmptyState
          kind="outsideRadius"
          actionHref={{ pathname: "/", query: { ...query, radius: "all" } }}
        />
      );
    }
    if (hasConditions) {
      return <HomeEmptyState kind="noMatch" actionHref={{ pathname: "/", query: clearedQuery }} />;
    }
    return null;
  }

  function nearbyTitle() {
    if (origin.kind === "current") return t("nearby.titleCurrent");
    if (origin.kind === "neighborhood") return t("nearby.titleNeighborhood");
    return t("nearby.titleNone");
  }

  /** 시안의 부제: `{동네} 반경 3km · {크기} 입장 가능 · {N}곳`. 고르지 않은 조각은 뺀다. */
  function nearbySummary() {
    const originName =
      origin.kind === "neighborhood" ? origin.neighborhood.label : t("nearby.currentPlace");
    const parts = [
      hasOrigin && !showAllDistances
        ? t("nearby.radius", { place: originName, km: DEFAULT_RADIUS_METERS / 1000 })
        : null,
      filters.dogSize !== "all" ? t("nearby.sizeOk", { size: tSize(filters.dogSize) }) : null,
      t("nearby.count", { count: nearbyCount }),
    ];
    return parts.filter(Boolean).join(" · ");
  }

  function renderNearbySubtitle() {
    return (
      <>
        {nearbySummary()}
        {" · "}
        {hasOrigin ? (
          <Link
            href={{ pathname: "/places", query }}
            className="inline-flex min-h-11 items-center font-semibold text-content underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t("nearby.viewAll")}
          </Link>
        ) : (
          <ChooseNeighborhoodButton>{t("nearby.chooseNeighborhood")}</ChooseNeighborhoodButton>
        )}
      </>
    );
  }

  return (
    <>
      <Header searchOrigin={summarizeOrigin(origin)} searchDog={defaultDog} />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1440px] px-6 pb-16 lg:px-10">
        <HomeFilterBar
          category={category}
          size={filters.dogSize}
          defaultSize={defaultSize}
          query={query}
        />

        <HomePlaceSection
          id="home-nearby"
          title={nearbyTitle()}
          subtitle={renderNearbySubtitle()}
          action={
            <ShareButton
              path={`/${locale}${shareQuery ? `?${shareQuery}` : ""}`}
              title={share.title ?? tShare("home.title")}
              label={tShare("share.shareList")}
              className="shrink-0"
            />
          }
          places={nearby}
          favoritePlaceIds={favoritePlaceIds}
          referenceDate={referenceDate}
          empty={renderNearbyEmpty()}
        />

        {further.length > 0 && (
          <HomePlaceSection
            id="home-further"
            className="mt-14"
            title={t("further.title")}
            subtitle={t("further.subtitle", { km: DEFAULT_RADIUS_METERS / 1000 })}
            places={further}
            favoritePlaceIds={favoritePlaceIds}
            referenceDate={referenceDate}
          />
        )}

        {recent.length > 0 && (
          <HomePlaceSection
            id="home-recent"
            className="mt-14"
            title={t("recent.title")}
            subtitle={t("recent.subtitle")}
            places={recent}
            favoritePlaceIds={favoritePlaceIds}
            referenceDate={referenceDate}
          />
        )}
      </main>
      <footer className="border-t border-border bg-surface py-8">
        <p className="mx-auto max-w-[1440px] px-6 text-xs text-content-muted lg:px-10">
          {t("footer")}
        </p>
      </footer>
    </>
  );
}
