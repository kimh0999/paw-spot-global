import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getTranslations } from "next-intl/server";
import {
  ChevronLeft,
  CircleHelp,
  Dog,
  DoorOpen,
  Camera,
  Car,
  Clock,
  Globe,
  History,
  Navigation,
  Phone,
  Ruler,
  ShoppingBag,
  Syringe,
  type LucideIcon,
} from "lucide-react";

import PlaceMentionsLink from "@/components/channel/PlaceMentionsLink";
import BeforeYouGoCard from "@/components/places/BeforeYouGoCard";
import ConditionChips from "@/components/places/ConditionChips";
import DogMatchBadge from "@/components/places/DogMatchBadge";
import FavoriteButton from "@/components/places/FavoriteButton";
import Header from "@/components/Header";
import JsonLd from "@/components/seo/JsonLd";
import OpenStatus from "@/components/places/OpenStatus";
import PlaceLocationMap from "@/components/places/PlaceLocationMap";
import PlaceCorrectionDialog from "@/components/places/PlaceCorrectionDialog";
import PlaceThumb from "@/components/places/PlaceThumb";
import ShareButton from "@/components/places/ShareButton";
import VisitRecordDialog from "@/components/places/VisitRecordDialog";
import VisitVerdict from "@/components/places/VisitVerdict";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import { matchDogsToPlace } from "@/lib/dogs/matching";
import { getDefaultDog, getUserDogs, getUserDogsByIds } from "@/lib/dogs/queries";
import { todayInServiceZone } from "@/lib/dates/service-day";
import { parseDogSelection } from "@/lib/dogs/selection";
import { formatDistance, haversineDistance } from "@/lib/geo/distance";
import { parseUrlCoord, summarizeOrigin } from "@/lib/geo/origin";
import { DEFAULT_LOCALE } from "@/lib/constants";
import { displayPlaceName, isSupportedLocale } from "@/lib/i18n/locale";
import { formatAreaLabel } from "@/lib/places/area-label";
import { getRequestOrigin } from "@/lib/regions/request-origin";
import { cn } from "@/lib/utils";
import { safeHttpUrl } from "@/lib/validation/url";
import { getFavoritePlaceIds } from "@/lib/favorites/queries";
import { buildConditionRows } from "@/lib/places/condition-rows";
import { needsRecheck, verificationMethodKey } from "@/lib/places/display";
import { getVisitStatus } from "@/lib/places/eligibility";
import { getItemsToBring } from "@/lib/places/items-to-bring";
import { parsePlaceListParams } from "@/lib/places/place-list-params";
import { groupConsecutiveDays } from "@/lib/places/operating-hours";
import { hasUsablePhoto } from "@/lib/places/photo";
import { buildNaverMapPlaceUrl } from "@/lib/maps/naver-map-url";
import { getPlaceById } from "@/lib/places/queries";
import { noIndexMetadata } from "@/lib/seo/page-metadata";
import { absoluteUrl, alternatesFor } from "@/lib/seo/site";
import { placeJsonLd } from "@/lib/seo/structured-data";
import type { PlaceListItem } from "@/types/place";

/** 행동 버튼 두 개. 행동 카드와 모바일 하단 바가 같은 모양을 쓴다. */
const DIRECTIONS_BUTTON_CLASS =
  "inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-base font-semibold text-primary-foreground outline-none transition-colors hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";
/** 2×2 앞 세 칸의 순서 — `ConditionChips`와 같다(DESIGN.md §6 Condition Chips). */
const SUMMARY_CORE_KEYS = ["indoor", "dogSize", "carrier"] as const;

/** 2×2 칸의 아이콘 (시안). 조건 행 키에 맞춘다. */
const CONDITION_ICON: Record<string, LucideIcon> = {
  indoor: DoorOpen,
  dogSize: Ruler,
  carrier: ShoppingBag,
  vaccination: Syringe,
  leash: Dog,
};

const CALL_BUTTON_CLASS =
  "inline-flex h-12 items-center justify-center gap-2 rounded-lg border border-content bg-canvas px-4 text-base font-semibold text-content outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring";

/** 사이드바 한 묶음. 상자를 겹겹이 두르지 않고 제목과 구분선으로만 나눈다. */
function AsideBlock({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-t border-border pt-4 first:border-t-0 first:pt-0">
      <h2 className="text-xs font-bold uppercase tracking-wide text-content-muted">
        {title}
      </h2>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

interface Props {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{
    dogId?: string;
    dogIds?: string;
    match?: string;
    /** 판정 크기. 없으면 대표 반려견 크기(설계 O1), 그것도 없으면 장소 기준. */
    size?: string;
    /** 현재 위치. 있으면 동네보다 앞서 거리 기준이 된다. */
    lat?: string;
    lng?: string;
  }>;
}

/**
 * 상세 metadata.
 *
 * 조회는 화면과 **같은 `getPlaceById`**를 쓴다 — 공개 조건(`VISIBLE` + 검증 이력 1건 이상)을
 * 통과하지 못한 장소는 여기서도 null이라 비공개 장소의 이름이 metadata로 새어 나가지 않는다.
 *
 * 이름은 `displayPlaceName`이 locale에 맞게 고른다. 영문명이 없으면 한국어명을 그대로 쓰고
 * **번역하지 않는다.**
 */
export async function generateMetadata({
  params: paramsPromise,
}: Props): Promise<Metadata> {
  const { locale, id } = await paramsPromise;
  if (!isSupportedLocale(locale)) return noIndexMetadata;

  const place = await getPlaceById(id);
  if (!place) return noIndexMetadata;

  const t = await getTranslations({ locale, namespace: "seo" });
  const name = displayPlaceName(place, locale).primary;
  const path = `/places/${place.id}`;
  const description = t("placeDetail.description", { name });

  return {
    title: name,
    description,
    alternates: alternatesFor(locale, path),
    openGraph: {
      type: "website",
      siteName: t("siteName"),
      locale,
      url: absoluteUrl(locale, path),
      title: `${name} · ${t("siteName")}`,
      description,
    },
    twitter: { card: "summary", title: `${name} · ${t("siteName")}`, description },
  };
}

export default async function PlaceDetailPage({
  params: paramsPromise,
  searchParams: searchParamsPromise,
}: Props) {
  // Next 15부터 params/searchParams는 Promise다. 기존 참조를 그대로 두기 위해 풀어서 같은 이름에 담는다.
  const [params, searchParams] = await Promise.all([paramsPromise, searchParamsPromise]);
  const { locale, id } = params;
  const safeLocale = isSupportedLocale(locale) ? locale : DEFAULT_LOCALE;

  const place = await getPlaceById(id);
  if (!place) notFound();

  // 목록에서 반려견을 고른 채 들어오면 상세에서도 같은 기준으로 판정한다.
  // 확인되지 않은 dogId는 판정 없이 조용히 지나간다.
  const user = await getCurrentUser();
  const selectedDogs = user
    ? await getUserDogsByIds(user.id, parseDogSelection(searchParams).dogIds)
    : [];
  const favoritePlaceIds = user ? await getFavoritePlaceIds(user.id) : [];
  const isFavorite = favoritePlaceIds.includes(place.id);
  // `방문 기록 남기기`의 "누구와 함께 갔나요?" 선택지. 이름과 id만 넘긴다.
  const visitDogs = user
    ? (await getUserDogs(user.id)).map((dog) => ({ id: dog.id, name: dog.name }))
    : [];
  // 방문 날짜의 기본값·상한. 서버가 받는 "오늘"과 같게 서버에서 정한다.
  const visitToday = todayInServiceZone(new Date());

  const dogMatch = matchDogsToPlace(selectedDogs, {
    indoor: place.condition?.indoor ?? null,
    maxDogSize: place.condition?.maxDogSize ?? null,
    breedRestrictions: place.condition?.breedRestrictions ?? null,
    policyDetails: place.condition?.policyDetails ?? null,
  });

  const t = await getTranslations({ locale: safeLocale, namespace: "places.detail" });
  const tCard = await getTranslations({ locale: safeLocale, namespace: "places.card" });

  const { primary: placeName, secondary: placeNameSecondary } = displayPlaceName(
    place,
    safeLocale,
  );

  const categoryLabel =
    place.category === "cafe"
      ? tCard("category.cafe")
      : place.category === "restaurant"
        ? tCard("category.restaurant")
        : place.category === "travel"
          ? tCard("category.travel")
          : place.category.toUpperCase();

  // 목록·카드와 같은 판정을 쓴다. 기준이 되는 확인일도 같은 `formatVerifiedAt` 결과다.
  // 여기서 90일을 다시 세지 않는다 — 화면마다 경계가 갈라지면 같은 장소가 다르게 보인다.
  const showRecheckBadge =
    place.latestVerification != null &&
    needsRecheck(place.latestVerification.verifiedAt, new Date());

  const mapUrl =
    place.location != null ? buildNaverMapPlaceUrl(place.nameKr, place.address) : null;

  // 거리는 현재 위치가 있을 때만 낸다. 지역에는 기준 좌표가 없다 — 임의의 중심을 만들지 않는다.
  const { origin, canChooseRegion } = await getRequestOrigin({
    user,
    urlCoord: parseUrlCoord(searchParams.lat, searchParams.lng),
    locale: safeLocale,
  });
  const distanceText =
    origin.kind === "current" && place.location != null
      ? formatDistance(
          haversineDistance(origin.lat, origin.lng, place.location.lat, place.location.lng),
          safeLocale,
        )
      : null;
  const referenceDate = new Date();

  /**
   * 목록·카드와 **같은 판정 함수**를 쓰기 위해 상세의 조건을 목록 항목 모양으로 맞춘다.
   * 판정 로직을 이 화면에서 다시 쓰지 않는다 — 다시 쓰면 같은 장소가 화면마다 달라진다.
   */
  const judgmentInput: PlaceListItem = {
    id: place.id,
    nameKr: place.nameKr,
    nameEn: place.nameEn,
    category: place.category,
    address: place.address,
    phone: place.phone,
    location: place.location,
    distanceMeters: null,
    thumbnailUrl: place.thumbnailUrl,
    // 판정은 사진을 보지 않는다. 모양을 맞추기 위한 값이다.
    imageAttribution: place.imageAttribution,
    indoor: place.condition?.indoor ?? null,
    carrierStrollerPolicy: place.condition?.carrierStrollerPolicy ?? null,
    maxDogSize: place.condition?.maxDogSize ?? null,
    leash: place.condition?.leash ?? null,
    muzzle: place.condition?.muzzle ?? null,
    breedRestrictions: place.condition?.breedRestrictions ?? null,
    policyDetails: place.condition?.policyDetails ?? null,
    caution: place.condition?.cautions ?? null,
    latestVerifiedAt: place.latestVerification?.verifiedAt ?? null,
    verificationMethod: place.latestVerification?.method ?? null,
    hours: place.hours,
  };
  // 판정 크기: 주소의 `size` > 대표 반려견 크기 > 장소 기준(`all`). 목록·홈과 같은 규칙이다.
  const defaultDog = await getDefaultDog(user?.id);
  const verdictSize = parsePlaceListParams(
    new URLSearchParams(searchParams.size ? { size: searchParams.size } : {}),
    { dogSize: defaultDog?.size ?? "all" },
  ).filters.dogSize;
  const visitStatus = getVisitStatus(judgmentInput, verdictSize);
  const tSize = await getTranslations({ locale: safeLocale, namespace: "search.dog.size" });
  const verdictBasis = getVerdictBasis();

  /** 판정 위에 붙는 기준. 대표 반려견 크기 그대로면 이름, 고른 크기면 크기, 아니면 없음(장소 기준). */
  function getVerdictBasis() {
    if (verdictSize === "all") return null;
    const name =
      defaultDog && defaultDog.size === verdictSize ? defaultDog.name : tSize(verdictSize);
    return t("verdictBasis", { name });
  }

  // `챙길 것`: 의무로 확인된 이동장·유모차와 준비물. 확인되지 않은 조건은 넣지 않는다.
  const tBring = await getTranslations({ locale: safeLocale, namespace: "places.detail.bring" });
  const itemsToBring = getItemsToBring(judgmentInput, place.condition?.requiredItems ?? []).map(
    (item) => {
      if (item.kind === "carrier") return tBring("carrier", { means: item.means });
      if (item.kind === "poopBag") return tBring("poopBag");
      return item.label;
    },
  );

  const tBeforeYouGo = await getTranslations({
    locale: safeLocale,
    namespace: "places.detail.beforeYouGo",
  });
  // 아래 전체 표와 같은 함수에서 만든다. 요약과 표가 다른 말을 하지 않게 하기 위해서다.
  // 2×2의 4번째 칸: 접종 증명이 확인됐으면 접종, 아니면 목줄(설계서 §6-1). 접종 미확인은 행이 없다.
  const conditionRows = buildConditionRows(place.condition, tBeforeYouGo);
  const fourthRow =
    conditionRows.find((row) => row.key === "vaccination") ??
    conditionRows.find((row) => row.key === "leash");
  // 앞 세 칸은 조건 칩과 같은 순서(실내 → 크기 → 이동장)로 놓는다. 카드에서 본 순서 그대로 읽히게.
  const coreRows = SUMMARY_CORE_KEYS.flatMap((key) => conditionRows.filter((row) => row.key === key));
  const summaryConditions = [...coreRows, ...(fourthRow ? [fourthRow] : [])];

  // 확인 방식은 저장된 영어 라벨이라 그대로 두면 한국어 화면에 `Phone`이 남는다.
  const methodKey = verificationMethodKey(place.latestVerification?.method ?? null);

  /*
    판정 배너 아랫줄 (시안): 언제 어떻게 확인했는지를 판정 바로 아래에서 **한 번만** 말한다.
    오래된 확인은 amber로 재확인 필요를 붙인다 — 동반 불가로 읽히지 않게 danger를 쓰지 않는다
    (DESIGN.md §7 Stale verification).
  */
  const verificationText = place.latestVerification ? (
    <span className={cn("inline-flex flex-wrap items-center gap-x-1", showRecheckBadge && "text-warning")}>
      {showRecheckBadge && <History className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />}
      {tCard("verifiedAt")} {place.latestVerification.verifiedAt}
      {" · "}
      {methodKey ? tCard(`verificationPath.${methodKey}`) : place.latestVerification.method}
      {showRecheckBadge && <span>· {tCard("staleBadge")}</span>}
    </span>
  ) : null;

  // 배너 아랫줄(DESIGN §6 Place Detail Page): `챙길 것 · 확인일·확인 방법`. 둘 다 없으면 줄이 없다.
  const verificationLine =
    itemsToBring.length > 0 || verificationText ? (
      <>
        {itemsToBring.length > 0 && (
          <span className="block font-semibold text-content">
            {tBring("label")} · {itemsToBring.join(", ")}
          </span>
        )}
        {verificationText}
      </>
    ) : null;

  // 공유에는 사용자 좌표가 붙지 않은 정규 경로를 넘긴다.
  const canonicalPath = `/${safeLocale}/places/${place.id}`;
  // 저장된 홈페이지 주소가 http/https가 아니면 링크로 만들지 않는다. 스킴 검사를
  // 넣기 전에 들어간 행이 남아 있을 수 있어서, 화면에서도 한 번 더 본다.
  const websiteHref = safeHttpUrl(place.website);
  const hasContact = place.phone || websiteHref || place.instagram;
  const hasParking = place.parking !== "UNKNOWN" || Boolean(place.parkingNote);

  /**
   * 장소 소개를 어느 언어로 보여줄까.
   *
   * 영어 화면에서 영문 소개가 없으면 **한국어 원문임을 밝히고** 보여준다.
   * 한국어 글을 아무 표시 없이 내보내면 영문 설명이 있는 것처럼 읽힌다.
   */
  /** 소개·이용 안내를 어느 언어로 보여줄지 같은 규칙으로 고른다. */
  const pickText = (kr: string | null, en: string | null) =>
    safeLocale === "en"
      ? en
        ? { text: en, isKoreanSource: false }
        : kr
          ? { text: kr, isKoreanSource: true }
          : null
      : kr
        ? { text: kr, isKoreanSource: false }
        : null;

  const usageGuide = pickText(place.usageGuideKr, place.usageGuideEn);

  const description =
    safeLocale === "en"
      ? place.descriptionEn
        ? { text: place.descriptionEn, isKoreanSource: false }
        : place.descriptionKr
          ? { text: place.descriptionKr, isKoreanSource: true }
          : null
      : place.descriptionKr
        ? { text: place.descriptionKr, isKoreanSource: false }
        : null;

  return (
    <>
      <JsonLd
        data={placeJsonLd({
          place,
          name: displayPlaceName(place, safeLocale).primary,
          url: absoluteUrl(safeLocale, `/places/${place.id}`),
        })}
      />
      {/* 상세도 공통 헤더를 갖는다. 없으면 사용자는 뒤로 가기 말고 이동할 길을 잃는다
          (DESIGN.md §5 Header와 main의 소유 위치). */}
      <Header searchOrigin={summarizeOrigin(origin, canChooseRegion)} searchDog={defaultDog} />

      {/* 모바일 하단 고정 바만큼 아래 여백을 둔다. */}
      <main id="main-content" tabIndex={-1} className="bg-canvas pb-28 lg:pb-20">
        <div className="mx-auto flex max-w-[1120px] flex-col px-6 pt-6">
          <Link
            href="/places"
            className="hidden h-11 items-center gap-1 self-start rounded-md text-sm font-medium lg:inline-flex text-content outline-none transition-colors hover:text-content-secondary focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ChevronLeft className="size-4" strokeWidth={2} aria-hidden="true" />
            {t("back")}
          </Link>

          {/* 제목 줄 (시안): 이름 · 공유 · 저장 → 카테고리 · 지역 · 거리. 확인일은 판정 배너가 말한다. */}
          <div className="mt-2 flex items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold leading-tight text-content sm:text-3xl">
                {placeName}
              </h1>
              {placeNameSecondary && (
                <p className="mt-1 text-base text-content-secondary">{placeNameSecondary}</p>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <ShareButton path={canonicalPath} title={placeName} />
              <FavoriteButton
                placeId={place.id}
                initialFavorite={isFavorite}
                className="h-11 w-11 shrink-0"
              />
            </div>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-content-muted">
            <span>{categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{formatAreaLabel(place.address)}</span>
            {distanceText && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold tabular-nums text-content">{distanceText}</span>
              </>
            )}
          </p>

          {/*
            대표 사진 (시안: 높이 420px). 사진이 없으면 같은 칸에 표지가 놓인다(§6 Place Photo).
            모바일에서는 시안처럼 화면 맨 위 전체 폭으로 올린다.
          */}
          <div className="relative order-first -mx-6 -mt-6 mb-4 lg:order-none lg:mx-0 lg:mb-0 lg:mt-5">
            <PlaceThumb
              category={place.category}
              src={place.thumbnailUrl}
              alt={placeName}
              attribution={place.imageAttribution}
              creditVariant="block"
              className={cn(
                "lg:rounded-card",
                // 표지만 있을 때는 칸을 낮춘다 — 무늬가 첫 화면을 차지해 판정 배너를 밀어내지 않게.
                hasUsablePhoto(place.thumbnailUrl) ? "h-72 sm:h-[420px]" : "h-44 sm:h-56",
              )}
            />
            {/* 모바일(시안): 사진 위 원형 뒤로 가기. 데스크톱은 제목 위 텍스트 링크를 쓴다. */}
            <Link
              href="/places"
              aria-label={t("back")}
              className="absolute left-4 top-4 grid size-11 place-items-center rounded-full bg-canvas text-content shadow-md outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
            >
              <ChevronLeft className="size-5" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          {/*
            본문 2열 — 왼쪽은 **방문 여부를 판단하는 정보**, 오른쪽은 가기로 정한 뒤에
            필요한 행동 카드다. 좁은 폭에서는 판단이 먼저 오도록 한 열로 접힌다.
          */}
          <div className="mt-8 gap-12 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
            <div className="min-w-0">
              {dogMatch && (
                <DogMatchBadge
                  status={dogMatch.status}
                  reason={dogMatch.reason}
                  dogName={selectedDogs.length === 1 ? selectedDogs[0].name : null}
                  className="mb-4"
                />
              )}

              {/* 판정 배너 (시안): 첫 화면 안에서 "들어갈 수 있는가"에 먼저 답한다. */}
              <VisitVerdict
                status={visitStatus}
                tone="banner"
                basis={verdictBasis}
                description={verificationLine}
              />
              {/* 모바일(시안): 칩은 배너 바로 아래. 데스크톱은 행동 카드 안에 있다. */}
              <ConditionChips place={judgmentInput} size="md" className="mt-4 lg:hidden" />
              {/* 주 버튼 `방문 기록 남기기` — 모바일은 판정 바로 아래, 데스크톱은 행동 카드 안. */}
              <VisitRecordDialog placeId={place.id} dogs={visitDogs} today={visitToday} className="mt-4 w-full lg:hidden" />

              {/*
                방문 전 확인할 것 2×2. 아래 전체 표와 **같은 함수·같은 문구**를 쓰므로
                요약에서 자세한 조건으로 넘어갈 때 뜻이 달라지지 않는다.
              */}
              {summaryConditions.length > 0 && (
                <section aria-labelledby="check-before-title" className="py-8">
                  <h2 id="check-before-title" className="text-xl font-bold text-content">
                    {t("checkBefore")}
                  </h2>
                  <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                    {summaryConditions.map((row) => {
                      const Icon = CONDITION_ICON[row.key] ?? CircleHelp;
                      return (
                        <div key={row.key} className="flex items-start gap-3 rounded-lg border border-border p-4">
                          <Icon className="size-6 shrink-0 text-content" strokeWidth={1.75} aria-hidden="true" />
                          <div className="min-w-0">
                            <dt className="text-sm text-content-muted">{row.label}</dt>
                            <dd className="text-base font-semibold text-content">{row.value}</dd>
                          </div>
                        </div>
                      );
                    })}
                  </dl>
                  <a
                    href="#before-you-go-title"
                    className="mt-2 inline-flex h-11 items-center rounded-md text-sm font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t("seeAllConditions")}
                  </a>
                </section>
              )}

              {description && (
                <section className="border-t border-border py-8">
                  <h2 className="text-xl font-bold text-content">
                    {t("about.title")}
                  </h2>
                  {/*
                    영문 소개가 없어 한국어 원문을 보여줄 때는 그렇다고 적는다.
                    표시하지 않으면 영문 설명이 있는 것처럼 읽힌다.
                  */}
                  {description.isKoreanSource && (
                    <p className="mt-1 text-xs text-content-muted">
                      {t("about.koreanSource")}
                    </p>
                  )}
                  <p
                    className="mt-2 whitespace-pre-line text-sm leading-relaxed text-content-secondary"
                    lang={description.isKoreanSource ? "ko" : undefined}
                  >
                    {description.text}
                  </p>
                </section>
              )}

              <BeforeYouGoCard condition={place.condition} locale={safeLocale}>
                {/* `반려견 동반 안내` 맨 아래. 방문 기록과 따로 보낸다(설계서 §3-2). */}
                <PlaceCorrectionDialog placeId={place.id} />
              </BeforeYouGoCard>

              {/* Phase 2: 이웃 후기 섹션이 여기 들어온다(시안의 NeighborReviews). 후기 기능 전까지 그리지 않는다. */}

              {/* 동네 이야기에서 이 장소를 연결한 글 수(채널 설계 §4-6). 스위치가 꺼져 있으면 그리지 않는다. */}
              <PlaceMentionsLink placeId={place.id} locale={safeLocale} />

              {/* 위치 (시안): 주소와 거리, 이 장소 핀 하나만 있는 지도. */}
              {judgmentInput.location && (
                <section aria-labelledby="location-title" className="mt-8 border-t border-border py-8">
                  <h2 id="location-title" className="text-xl font-bold text-content">
                    {t("location.title")}
                  </h2>
                  <p className="mt-1 text-sm text-content-muted">
                    {place.address}
                    {distanceText && ` · ${distanceText}`}
                  </p>
                  <div className="mt-4 h-72 overflow-hidden rounded-card">
                    <PlaceLocationMap place={judgmentInput} />
                  </div>
                </section>
              )}
              <p className="mt-5 text-xs text-content-muted">{t("disclaimer")}</p>
            </div>

            {/* 행동 카드 — lg 이상에서 스크롤을 따라온다. */}
            <aside className="mt-10 space-y-5 rounded-card border border-border bg-canvas p-6 shadow-lg lg:sticky lg:top-28 lg:mt-0">
              <div>
                <OpenStatus
                  hours={place.hours}
                  now={referenceDate}
                  variant="text"
                  className="text-sm font-semibold"
                />
                <ConditionChips place={judgmentInput} size="md" className="mt-3 hidden lg:flex" />
                {/* 모바일에서는 같은 두 버튼이 하단 고정 바에 있다. */}
                <div className="mt-4 hidden flex-col gap-2 lg:flex">
                  {mapUrl && (
                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-track="directions_click"
                      data-track-place={place.id}
                      className={DIRECTIONS_BUTTON_CLASS}
                    >
                      <Navigation className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                      {t("actions.directions")}
                    </a>
                  )}
                  {place.phone && (
                    <a href={`tel:${place.phone}`} className={CALL_BUTTON_CLASS}>
                      <Phone className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                      {t("actions.callInquiry")}
                    </a>
                  )}
                </div>
                <VisitRecordDialog placeId={place.id} dogs={visitDogs} today={visitToday} className="mt-2 hidden w-full lg:flex" />
              </div>
              <AsideBlock title={t("hours.title")}>
                {place.hours ? (
                  <dl className="space-y-1">
                    {groupConsecutiveDays(place.hours).map((group) => (
                      <div key={group.days.join("-")} className="flex gap-3 text-sm">
                        <dt className="w-20 shrink-0 text-content-secondary">
                          {group.days.length > 1
                            ? `${t(`hours.days.${group.days[0]}`)}–${t(`hours.days.${group.days[group.days.length - 1]}`)}`
                            : t(`hours.days.${group.days[0]}`)}
                        </dt>
                        <dd className="tabular-nums text-content">
                          {group.hours
                            ? `${group.hours.open}–${group.hours.close}`
                            : t("hours.closed")}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  // 미등록은 사실대로 말하되 한 줄로 끝낸다. 없는 정보에 큰 자리를 주지 않는다.
                  <p className="flex items-center gap-1.5 text-sm text-content-muted">
                    <Clock className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
                    {t("hours.notProvided")}
                  </p>
                )}
                {place.hoursNote && (
                  <p className="mt-1.5 text-sm text-content-secondary">{place.hoursNote}</p>
                )}
                {/*
                  요일별 시간으로 옮길 수 없는 안내 — 계절별·시설별 시간, `상시 개방`,
                  복잡한 휴무 규칙. **범위를 지우지 않고** 원문 그대로 보여 준다.
                */}
                {usageGuide && (
                  <div className="mt-3 border-t border-border pt-3">
                    <p className="text-xs font-medium text-content-secondary">
                      {t("usageGuide.title")}
                    </p>
                    {usageGuide.isKoreanSource && (
                      <p className="mt-1 text-xs text-content-muted">{t("about.koreanSource")}</p>
                    )}
                    <p
                      className="mt-1 whitespace-pre-line text-sm text-content-secondary"
                      lang={usageGuide.isKoreanSource ? "ko" : undefined}
                    >
                      {usageGuide.text}
                    </p>
                  </div>
                )}
              </AsideBlock>

              {(hasContact || hasParking) && (
                <AsideBlock title={t("info.title")}>
                  <ul className="space-y-2">
                    {hasParking && (
                      <li className="flex items-center gap-2">
                        <Car
                          className="h-4 w-4 shrink-0 text-content-muted"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <span className="text-sm text-content">
                          {place.parking === "UNKNOWN"
                            ? t("parking.unknown")
                            : t(`parking.${place.parking === "AVAILABLE" ? "available" : "unavailable"}`)}
                          {place.parkingNote ? ` · ${place.parkingNote}` : ""}
                        </span>
                      </li>
                    )}
                    {place.phone && (
                      <li className="flex items-center gap-2">
                        <Phone
                          className="h-4 w-4 shrink-0 text-content-muted"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <a
                          href={`tel:${place.phone}`}
                          className="rounded text-sm text-content outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {place.phone}
                        </a>
                      </li>
                    )}
                    {websiteHref && (
                      <li className="flex items-center gap-2">
                        <Globe
                          className="h-4 w-4 shrink-0 text-content-muted"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <a
                          href={websiteHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate rounded text-sm text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          {t("info.website")}
                        </a>
                      </li>
                    )}
                    {place.instagram && (
                      <li className="flex items-center gap-2">
                        <Camera
                          className="h-4 w-4 shrink-0 text-content-muted"
                          strokeWidth={2}
                          aria-hidden="true"
                        />
                        <a
                          href={`https://instagram.com/${place.instagram.replace(/^@/, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate rounded text-sm text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          @{place.instagram.replace(/^@/, "")}
                        </a>
                      </li>
                    )}
                  </ul>
                </AsideBlock>
              )}

              <AsideBlock title={t("verification.title")}>
                {place.latestVerification ? (
                  <dl className="space-y-2 text-sm">
                    <div className="flex gap-3">
                      <dt className="w-24 shrink-0 text-content-secondary">
                        {t("verification.lastVerified")}
                      </dt>
                      <dd className="flex flex-wrap items-center gap-1.5 tabular-nums text-content">
                        {place.latestVerification.verifiedAt}
                        {showRecheckBadge && (
                          <span className="inline-flex items-center gap-1 rounded-sm bg-warning-soft px-1.5 py-0.5 text-xs font-semibold text-warning">
                            <History className="h-3 w-3 shrink-0" aria-hidden="true" />
                            {tCard("staleBadge")}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div className="flex gap-3">
                      <dt className="w-24 shrink-0 text-content-secondary">
                        {t("verification.method")}
                      </dt>
                      <dd className="text-content">
                        {methodKey
                          ? tCard(`verificationPath.${methodKey}`)
                          : place.latestVerification.method}
                      </dd>
                    </div>
                    {place.latestVerification.note && (
                      <div className="flex gap-3">
                        <dt className="w-24 shrink-0 text-content-secondary">
                          {t("verification.note")}
                        </dt>
                        <dd className="min-w-0 text-content">
                          {place.latestVerification.note}
                        </dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <p className="text-sm text-content-muted">
                    {t("verification.notVerified")}
                  </p>
                )}
              </AsideBlock>
            </aside>
          </div>
        </div>
      </main>

      {/* 모바일 하단 고정 바: [전화] 1 : [길찾기] 2. 전화번호가 없으면 길찾기만 전체 폭이다. */}
      {(mapUrl || place.phone) && (
        <div className="fixed inset-x-0 bottom-0 z-drawer border-t border-border bg-surface px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 lg:hidden">
          <div className="mx-auto flex max-w-[1120px] gap-2">
            {place.phone && (
              <a href={`tel:${place.phone}`} className={cn(CALL_BUTTON_CLASS, "flex-1")}>
                <Phone className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                {t("actions.call")}
              </a>
            )}
            {mapUrl && (
              <a
                href={mapUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-track="directions_click"
                data-track-place={place.id}
                className={cn(DIRECTIONS_BUTTON_CLASS, "flex-[2]")}
              >
                <Navigation className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                {t("actions.directions")}
              </a>
            )}
          </div>
        </div>
      )}
    </>
  );
}
