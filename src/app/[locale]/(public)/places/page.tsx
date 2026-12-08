import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

import { getCurrentUser } from "@/lib/auth/current-user";
import { getDefaultDog, getUserDogsByIds } from "@/lib/dogs/queries";
import { parseDogSelection } from "@/lib/dogs/selection";
import { getFavoritePlaceIds } from "@/lib/favorites/queries";
import { parseUrlCoord, summarizeOrigin } from "@/lib/geo/origin";
import { getPlaces } from "@/lib/places/queries";
import { REGION_URL_PARAM } from "@/lib/regions/cookie";
import { getRequestOrigin } from "@/lib/regions/request-origin";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { parseListShareConditions, toListShareQuery, toUrlSearchParams } from "@/lib/seo/list-share";
import { describeListShare } from "@/lib/seo/list-share-description";
import { publicPageMetadata } from "@/lib/seo/page-metadata";
import PlacesClient from "./PlacesClient";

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
    path: "/places",
    title: share.title ?? t("places.title"),
    description: share.title ? t("share.description", { title: share.title }) : t("places.description"),
    siteName: t("siteName"),
    shareQuery: toListShareQuery(share.conditions),
  });
}

interface PlacesPageProps {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    lat?: string;
    lng?: string;
    sort?: string;
    category?: string;
    q?: string;
    dogId?: string;
    dogIds?: string;
    match?: string;
    /** 공유 링크의 지역(`REGION_URL_PARAM`). */
    r?: string;
  }>;
}

export default async function PlacesPage({
  params,
  searchParams: searchParamsPromise,
}: PlacesPageProps) {
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "ko";
  // Next 15부터 params/searchParams는 Promise다. 기존 참조를 그대로 두기 위해 풀어서 같은 이름에 담는다.
  const searchParams = await searchParamsPromise;
  // 주소의 좌표는 "현재 위치"다. 지도에 내 위치 표시를 하는 것도 이때뿐이다.
  const userLocation = parseUrlCoord(searchParams.lat, searchParams.lng);

  const user = await getCurrentUser();
  // 기준점: 현재 위치 > 지역(주소·계정·쿠키·하나뿐인 지역). 현재 위치면 반경으로 자르지 않고 거리만 붙인다.
  // 지역이면 그 지역 장소만, 거리 없이(설계서 §3-2).
  const { origin, canChooseRegion } = await getRequestOrigin({
    user,
    urlCoord: userLocation,
    urlRegionId: searchParams[REGION_URL_PARAM] ?? null,
    locale,
  });
  const places = await getPlaces({
    lat: origin.kind === "current" ? origin.lat : undefined,
    lng: origin.kind === "current" ? origin.lng : undefined,
    sort: searchParams.sort,
    regionId: origin.kind === "region" ? origin.region.id : undefined,
  });
  const selection = parseDogSelection(searchParams);

  // 남의 반려견·삭제된 반려견·형식이 틀린 id는 여기서 그냥 빠진다.
  // 오류를 띄우지 않고 전체 장소를 그대로 보여준다.
  const [favoritePlaceIds, selectedDogs, defaultDog] = user
    ? await Promise.all([
        getFavoritePlaceIds(user.id),
        getUserDogsByIds(user.id, selection.dogIds),
        getDefaultDog(user.id),
      ])
    : [[], [], null];

  // 반려견 파라미터가 있었는데 확인된 반려견이 그만큼 나오지 않으면 주소를 정리한다.
  // 형식이 틀린 id는 parseDogSelection에서 이미 빠지므로 파라미터 유무를 따로 본다.
  const hasDogParam = Boolean(searchParams.dogId || searchParams.dogIds);
  const hasStaleDogSelection =
    hasDogParam &&
    (selection.dogIds.length === 0 ||
      selectedDogs.length !== selection.dogIds.length);

  return (
    <PlacesClient
      initialPlaces={places}
      userLocation={userLocation}
      favoritePlaceIds={favoritePlaceIds}
      matchDogs={selectedDogs.map((dog) => ({
        id: dog.id,
        name: dog.name,
        size: dog.size,
      }))}
      hasStaleDogSelection={hasStaleDogSelection}
      searchOrigin={summarizeOrigin(origin, canChooseRegion)}
      defaultDog={defaultDog}
    />
  );
}
