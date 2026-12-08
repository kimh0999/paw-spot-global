"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  Compass,
  LayoutList,
  MapIcon,
  PawPrint,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";

import Header from "@/components/Header";
import FilterModal from "@/components/places/FilterModal";
import MapPanel from "@/components/places/MapPanel";
import PlaceCard from "@/components/places/PlaceCard";
import PlacePreviewCard from "@/components/places/PlacePreviewCard";
import QuickFilterChips from "@/components/places/QuickFilterChips";
import ShareButton from "@/components/places/ShareButton";
import SortDropdown from "@/components/places/SortDropdown";
import { usePlaceListState } from "@/components/places/hooks/usePlaceListState";
import { useUserLocationQuery } from "@/components/places/hooks/useUserLocationQuery";
import { track } from "@/lib/analytics/client";
import { DOG_MATCH_FILTER_ENABLED } from "@/lib/dogs/constants";
import { filterPlaces, matchesSearchQuery } from "@/lib/places/filtering";
import { getOpenStatus } from "@/lib/places/operating-hours";
import { getDefaultSortOption } from "@/lib/places/place-list-params";
import { toListShareQuery } from "@/lib/seo/list-share";
import {
  matchDogsToPlace,
  type DogMatchResult,
  type MatchableDog,
} from "@/lib/dogs/matching";
import { stripDogSelectionFromUrl } from "@/lib/dogs/selection";
import { comitativeParticle } from "@/lib/i18n/korean-particle";
import { toDogSizeFilter } from "@/lib/places/eligibility";
import {
  isOutsideServiceArea,
  resolveListEmptyReason,
} from "@/lib/places/service-area";
import { cn } from "@/lib/utils";
import type { SearchOriginSummary } from "@/components/search/use-search-state";
import type { DefaultDog } from "@/lib/dogs/queries";
import type { PlaceFilters, PlaceListItem } from "@/types/place";

interface PlacesClientProps {
  initialPlaces: PlaceListItem[];
  userLocation: { lat: number; lng: number } | null;
  favoritePlaceIds?: string[];
  /** URL에서 고른 반려견 중 이 사용자의 것으로 확인된 목록. */
  matchDogs?: MatchableDog[];
  /** 확인되지 않은 dogId가 섞여 있었는지. URL을 조용히 정리하는 데 쓴다. */
  hasStaleDogSelection?: boolean;
  /** 거리 기준점(동네·현재 위치) 요약. 헤더 검색과 정렬 기본값에 쓴다. */
  searchOrigin: SearchOriginSummary;
  /** 대표 반려견. 주소에 크기가 없을 때 이 크기로 거른다. */
  defaultDog?: DefaultDog | null;
}

/** `영업 중` 빠른 필터의 주소 표현. 기존 필터 모델과 따로 둔다 — 시각에 따라 결과가 바뀌는 조건이다. */
const OPEN_NOW_PARAM = "open";
const OPEN_NOW_VALUE = "now";
/** 검색어 입력을 이만큼 멈추면 검색 한 번으로 적는다(측정 기반 §1). */
const SEARCH_TRACK_DELAY_MS = 1500;

/** 운영시간을 모르는 곳은 영업 중으로 치지 않는다 — 확인된 것만 보여 준다(§2.3). */
function isOpenNow(place: PlaceListItem, at: Date) {
  return getOpenStatus(place.hours, at).kind === "open";
}

// 모바일 Bottom Sheet 단계: 결과 수만 → 목록 → 선택한 장소 요약
type SheetState = "peek" | "results" | "selected";

const SHEET_HEIGHT: Record<SheetState, string> = {
  peek: "h-20",
  results: "h-[78%]",
  selected: "h-[70%]",
};

/** 칩·토글처럼 목록 위쪽에 줄지어 서는 컨트롤의 공통 모양. */
const controlChipClass =
  "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring";

export default function PlacesClient({
  initialPlaces,
  userLocation,
  favoritePlaceIds,
  matchDogs,
  hasStaleDogSelection = false,
  searchOrigin,
  defaultDog = null,
}: PlacesClientProps) {
  const t = useTranslations("places");
  const tSeo = useTranslations("seo");
  const tSize = useTranslations("search.dog.size");
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const selectedDogs = useMemo(() => matchDogs ?? [], [matchDogs]);
  // 한 마리만 고른 경우에만 미리보기의 크기 판정을 함께 맞춘다.
  const previewDogSize =
    selectedDogs.length === 1 ? toDogSizeFilter(selectedDogs[0].size) : "all";

  const [referenceDate] = useState(() => new Date());
  const {
    selectedCategory,
    searchQuery,
    setSearchQuery,
    filters,
    setFilters,
    sortOption,
    setSortOption,
    selectedPlaceId,
    hoveredPlaceId,
    setHoveredPlaceId,
    filteredAndSorted,
    selectedPlace,
    activeFilterCount,
    resetConditions,
    handlePlaceSelect,
    clearSelectedPlace,
  } = usePlaceListState({
    initialPlaces,
    referenceDate,
    defaults: {
      sortOption: getDefaultSortOption(searchOrigin.kind === "current"),
      dogSize: defaultDog?.size ?? "all",
    },
  });
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  /**
   * 드로어를 열 때마다 바뀌는 값. `FilterModal`의 `key`로 써서 다시 마운트시키면
   * 임시 선택이 현재 적용값에서 새로 시작한다 (`useEffect`로 prop을 복사하지 않는다).
   */
  const [filterSession, setFilterSession] = useState(0);
  const openFilters = useCallback(() => {
    setFilterSession((session) => session + 1);
    setIsFilterOpen(true);
  }, []);
  const [isSheetListOpen, setIsSheetListOpen] = useState(false);
  const openNow = searchParams.get(OPEN_NOW_PARAM) === OPEN_NOW_VALUE;
  /** 다른 목록 조건과 같이 서버를 다시 부르지 않고 주소만 바꾼다(`usePlaceListState`). */
  const writeOpenNow = useCallback((next: boolean) => {
    const params = new URLSearchParams(window.location.search);
    if (next) params.set(OPEN_NOW_PARAM, OPEN_NOW_VALUE);
    else params.delete(OPEN_NOW_PARAM);
    const query = params.toString();
    window.history.pushState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
  }, []);
  const toggleOpenNow = useCallback(() => writeOpenNow(!openNow), [openNow, writeOpenNow]);
  // 운영시간이 있는 장소가 하나도 없으면 `영업 중`은 늘 0곳이다. 켜진 상태로 들어왔을 때만 끌 수 있게 남긴다.
  const canFilterOpenNow = openNow || initialPlaces.some((place) => place.hours != null);
  const {
    isLocating,
    locationDenied,
    locationBlocked,
    hasLocationInUrl,
    handleMyLocation,
    clearLocation,
  } = useUserLocationQuery();

  // 확인되지 않은 dogId는 오류로 알리지 않고 주소에서만 걷어낸다.
  useEffect(() => {
    if (!hasStaleDogSelection) return;
    router.replace(stripDogSelectionFromUrl(pathname, searchParams.toString()), {
      scroll: false,
    });
  }, [hasStaleDogSelection, router, pathname, searchParams]);

  // 목록 카드를 장소 id로 잡아 둔다. 배열 인덱스는 정렬·필터가 바뀌면 다른 장소를 가리킨다.
  const cardRefs = useRef(new Map<string, HTMLLIElement>());
  // 지도에서 고른 경우에만 스크롤한다. 첫 렌더나 평범한 재렌더로 화면이 튀지 않게 한다.
  const pendingScrollPlaceId = useRef<string | null>(null);

  const handleMarkerSelect = useCallback(
    (placeId: string) => {
      pendingScrollPlaceId.current = placeId;
      handlePlaceSelect(placeId);
    },
    [handlePlaceSelect],
  );

  // 선택이 반영된 뒤에 스크롤한다. 목록에서 걸러진 장소면 ref가 없어 아무 일도 하지 않는다.
  useEffect(() => {
    const placeId = pendingScrollPlaceId.current;
    if (!placeId) return;
    pendingScrollPlaceId.current = null;

    const card = cardRefs.current.get(placeId);
    if (!card) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    // `nearest` — 이미 보이는 카드는 건드리지 않고, 벗어난 만큼만 움직인다.
    card.scrollIntoView({
      block: "nearest",
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  }, [selectedPlaceId]);

  /**
   * 미리보기를 닫고 **방금 보던 카드로 포커스를 돌려준다.**
   * 되돌려 주지 않으면 포커스가 문서 처음으로 튀어, 키보드 사용자는 목록을 처음부터
   * 다시 훑어야 한다 (`DESIGN.md` §11 오버레이와 포커스).
   */
  const pendingFocusPlaceId = useRef<string | null>(null);

  const closePreview = useCallback(() => {
    pendingFocusPlaceId.current = selectedPlaceId;
    clearSelectedPlace();
  }, [selectedPlaceId, clearSelectedPlace]);

  // 목록이 **다시 보이게 된 뒤에** 포커스를 옮긴다. 렌더 전에는 카드가 아직
  // `visibility: hidden`이라 focus()가 아무 일도 하지 않는다.
  useEffect(() => {
    const placeId = pendingFocusPlaceId.current;
    if (!placeId || selectedPlaceId) return;
    pendingFocusPlaceId.current = null;
    cardRefs.current.get(placeId)?.querySelector("button")?.focus();
  }, [selectedPlaceId]);

  /**
   * 선택한 장소를 ESC로 닫는다.
   *
   * Bottom Sheet는 **닫히는 패널이 아니다** — 1단계(결과 개수)가 항상 떠 있고 지도가 그
   * 뒤에서 계속 조작된다. 그래서 `role="dialog"`·`aria-modal`·focus trap을 걸지 않는다.
   * 걸면 지도·헤더·내 위치 버튼이 키보드와 스크린리더에서 잠긴다.
   * 대신 3단계(선택)에서 벗어나는 길만 키보드에 열어 둔다 (`DESIGN.md` §11).
   *
   * 필터 드로어가 열려 있으면 그쪽 ESC가 우선이므로 아무 것도 하지 않는다.
   */
  useEffect(() => {
    if (!selectedPlaceId || isFilterOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closePreview();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [selectedPlaceId, isFilterOpen, closePreview]);

  const dogMatchByPlaceId = useMemo(() => {
    const map = new Map<string, DogMatchResult>();
    if (selectedDogs.length === 0) return map;

    for (const place of initialPlaces) {
      const result = matchDogsToPlace(selectedDogs, place);
      if (result) map.set(place.id, result);
    }
    return map;
  }, [initialPlaces, selectedDogs]);

  const matchDogName = selectedDogs.length === 1 ? selectedDogs[0].name : null;

  function getDogMatch(placeId: string) {
    const result = dogMatchByPlaceId.get(placeId);
    return result ? { ...result, dogName: matchDogName } : undefined;
  }

  // 맞춤 필터가 꺼져 있으면 목록은 그대로 두고 배지만 붙인다.
  // 크기 정보가 없는 장소가 많은 동안 목록에서 사라지는 편이 더 나쁘기 때문이다.
  const dogFilteredPlaces =
    DOG_MATCH_FILTER_ENABLED && selectedDogs.length > 0
      ? filteredAndSorted.filter(
          (place) => dogMatchByPlaceId.get(place.id)?.status !== "MISMATCH",
        )
      : filteredAndSorted;
  const visiblePlaces = openNow
    ? dogFilteredPlaces.filter((place) => isOpenNow(place, referenceDate))
    : dogFilteredPlaces;

  /**
   * 검색 기록(측정 기반 §1) — 사람이 입력했을 때만, 입력을 멈춘 뒤 한 번.
   * 주소의 `?q=`로 열린 검색은 적지 않는다. 결과 수는 **검색어로만** 센다 — 다른 필터 때문에 0건인 것을
   * `결과 0건 검색`에 섞지 않으려고.
   */
  const searchTrackTimerRef = useRef<number | undefined>(undefined);
  const lastTrackedQueryRef = useRef("");
  useEffect(() => () => window.clearTimeout(searchTrackTimerRef.current), []);
  function changeSearchQuery(value: string) {
    setSearchQuery(value);
    window.clearTimeout(searchTrackTimerRef.current);
    const query = value.trim();
    if (query === "" || query === lastTrackedQueryRef.current) return;
    searchTrackTimerRef.current = window.setTimeout(() => {
      lastTrackedQueryRef.current = query;
      const count = initialPlaces.filter((place) => matchesSearchQuery(place, query)).length;
      track({ name: "search", q: query, count });
    }, SEARCH_TRACK_DELAY_MS);
  }

  /**
   * 임시 선택으로 셌을 때 남는 장소 수.
   *
   * 목록이 쓰는 것과 **같은 `filterPlaces`**를 같은 입력으로 부른다. 드로어 버튼의 숫자와
   * 적용 후 결과 개수가 어긋나지 않게 하려는 것이다. 반려견 매칭 층도 `visiblePlaces`와
   * 같은 조건으로 얹는다.
   */
  const countFor = useCallback(
    (next: PlaceFilters) => {
      const conditionFiltered = filterPlaces({
        places: initialPlaces,
        selectedCategory,
        searchQuery,
        filters: next,
        referenceDate,
      });
      const filtered = openNow
        ? conditionFiltered.filter((place) => isOpenNow(place, referenceDate))
        : conditionFiltered;
      if (!DOG_MATCH_FILTER_ENABLED || selectedDogs.length === 0) return filtered.length;
      return filtered.filter(
        (place) => dogMatchByPlaceId.get(place.id)?.status !== "MISMATCH",
      ).length;
    },
    [
      initialPlaces,
      selectedCategory,
      searchQuery,
      referenceDate,
      selectedDogs.length,
      dogMatchByPlaceId,
      openNow,
    ],
  );

  /**
   * 드로어의 선택을 한 번에 적용하고 닫는다.
   *
   * **바뀐 것이 없으면 주소를 건드리지 않는다.** 그래야 히스토리에 빈 항목이 쌓이지 않고,
   * 적용 뒤 뒤로가기 한 번이 곧바로 변경 전 필터로 돌아간다.
   */
  const applyFilters = useCallback(
    (next: PlaceFilters) => {
      const changed = (Object.keys(next) as (keyof PlaceFilters)[]).some(
        (key) => next[key] !== filters[key],
      );
      if (changed) setFilters(next);
      setIsFilterOpen(false);
    },
    [filters, setFilters],
  );

  const favoriteIdSet = useMemo(
    () => new Set(favoritePlaceIds ?? []),
    [favoritePlaceIds],
  );
  const isSelectedFavorite = selectedPlace
    ? favoriteIdSet.has(selectedPlace.id)
    : false;

  // 선택 상태에서 파생한다. 요약을 닫으면 직전 단계(peek 또는 results)로 자연스럽게 돌아간다.
  const sheetState: SheetState = selectedPlace
    ? "selected"
    : isSheetListOpen
      ? "results"
      : "peek";

  // 판정 기준은 서비스 지역 중심이다. 공개된 장소가 어디에 있든 범위는 움직이지 않는다.
  const outOfServiceArea = isOutsideServiceArea(userLocation);

  // 결과 수를 줄이는 조건. 정렬·위치는 결과 수를 바꾸지 않으므로 세지 않는다.
  const hasNarrowedConditions =
    openNow ||
    activeFilterCount > 0 ||
    selectedCategory !== "all" ||
    searchQuery.trim() !== "";

  // 빈 화면의 원인이 다르면 다음 행동도 달라야 한다 (D-11). 우선순위는 순수 함수가 정한다.
  function getEmptyState() {
    const reason = resolveListEmptyReason({
      outsideServiceArea: outOfServiceArea,
      hasNarrowedConditions,
    });

    if (reason === "out-of-service-area") {
      return {
        icon: Compass,
        message: t("list.serviceArea.outOfRange"),
        actionLabel: t("list.serviceArea.viewPlaces"),
        onAction: clearLocation,
      };
    }

    if (reason === "filtered-out") {
      return {
        icon: PawPrint,
        message: t("list.empty"),
        actionLabel: t("list.resetFilters"),
        onAction: () => {
          writeOpenNow(false);
          resetConditions();
        },
      };
    }

    // 공개된 장소 자체가 없다. 지울 필터가 없으므로 버튼을 주지 않는다.
    return {
      icon: PawPrint,
      message: t("list.emptyNoPlaces"),
      actionLabel: null,
      onAction: null,
    };
  }

  const emptyState = getEmptyState();
  const EmptyIcon = emptyState.icon;

  const previewCard = selectedPlace ? (
    <PlacePreviewCard
      place={selectedPlace}
      referenceDate={referenceDate}
      onClose={closePreview}
      userLocation={userLocation}
      isFavorite={isSelectedFavorite}
      dogSize={previewDogSize}
      dogName={matchDogName}
    />
  ) : null;

  // 목록 머리 문구 (시안): 기준점 이름과, 크기를 골랐으면 그 크기.
  const originLabel =
    searchOrigin.kind === "region" && searchOrigin.label
      ? t("list.heading.region", { region: searchOrigin.label })
      : searchOrigin.kind === "current"
        ? t("list.heading.aroundMe")
        : null;
  const listTitle = getListTitle();
  // 공유 링크: 지금 고른 지역·필터만 싣는다. 현재 위치(`lat`·`lng`)와 반려견 선택은 빠진다.
  const shareQuery = toListShareQuery({
    regionId: searchOrigin.regionId,
    category: selectedCategory,
    filters,
  });
  // 공유 문구에는 반려견 이름과 `내 주변`을 넣지 않는다 — 이름은 받는 사람과 무관하고, 링크에 위치가 없다.
  const shareTitle = [
    searchOrigin.kind === "region" ? originLabel : null,
    filters.dogSize === "all"
      ? t("list.heading.title")
      : t("list.heading.titleWithSize", { size: tSize(filters.dogSize) }),
  ]
    .filter(Boolean)
    .join(" · ");
  const listShareButton = (
    <ShareButton
      path={shareQuery ? `${pathname}?${shareQuery}` : pathname}
      title={shareTitle}
      label={tSeo("share.shareList")}
      className="shrink-0"
    />
  );

  /** 목록 머리 제목: 대표 반려견 크기 그대로면 이름으로, 고른 크기면 크기로, 아니면 기본 문구. */
  function getListTitle() {
    if (filters.dogSize === "all") return t("list.heading.title");
    if (defaultDog && defaultDog.size === filters.dogSize) {
      return t("list.heading.titleWithDog", {
        name: defaultDog.name,
        particle: comitativeParticle(defaultDog.name),
      });
    }
    return t("list.heading.titleWithSize", { size: tSize(filters.dogSize) });
  }

  /** 목록 위쪽 컨트롤·배너는 모바일에서 `results` 단계에서만 보인다. */
  const listOnlyFlex = sheetState === "results" ? "flex" : "hidden";
  const listOnlyBlock = sheetState === "results" ? "block" : "hidden";

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-surface">
      <Header searchOrigin={searchOrigin} searchDog={defaultDog} />

      <main id="main-content" tabIndex={-1} className="relative flex min-h-0 flex-1">
        {/*
          탐색 컬럼 — lg 이상에서는 지도 왼쪽의 고정 컬럼, 그 아래에서는 지도 위 Bottom Sheet.
          선택한 장소는 **이 컬럼을 덮는다**. 세 번째 컬럼을 만들면 지도가 비교할 수 없을
          만큼 좁아지고, 미리보기도 조건 문장을 한 줄에 담지 못한다 (`DESIGN.md` §5).
        */}
        <section
          aria-label={t("list.title")}
          className={cn(
            "absolute inset-x-0 bottom-0 z-bottom-sheet flex flex-col overflow-hidden rounded-t-sheet border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-lg",
            "transition-[height] duration-standard ease-standard motion-reduce:transition-none",
            SHEET_HEIGHT[sheetState],
            // lg에서는 컬럼이 되지만 `relative`는 유지한다 — 선택한 장소 패널이 이 컬럼
            // 안에만 덮여야 하고, 기준이 없으면 화면 전체를 덮는다.
            "lg:relative lg:inset-auto lg:z-auto lg:h-auto lg:w-[420px] lg:shrink-0 lg:rounded-none lg:border-r lg:border-t-0 lg:pb-0 lg:shadow-none lg:transition-none",
          )}
        >
          {/*
            결과 수 고지 (`DESIGN.md` §11).

            화면의 결과 수 표시는 두 곳 다 조건부로 숨는다 — 모바일 컨트롤은 `selected`
            단계에서, 데스크톱 줄은 `lg` 미만에서. `display:none`인 요소는 live region으로
            동작하지 않으므로, 어느 단계에서든 살아 있는 sr-only 영역을 따로 둔다.

            **선택 고지는 여기서 하지 않는다.** `PlacePreviewCard`가 선택이 바뀔 때 제목
            (`tabIndex={-1}`)으로 포커스를 옮기고 스크린리더가 그걸 읽는다. 같은 내용을
            live region으로 또 내보내면 한 번의 선택이 두 번 읽힌다.
          */}
          <p role="status" className="sr-only">
            {t("list.resultCount", { count: visiblePlaces.length })}
          </p>

          {/*
            미리보기가 덮는 동안 목록은 **보이지 않게** 둔다.
            `display:none`이 아니라 `visibility:hidden`이라 스크롤 위치가 그대로 남고,
            동시에 가려진 카드가 Tab 순서와 스크린리더에서 빠진다 — 덮인 목록으로 포커스가
            들어가면 사용자는 보이지 않는 곳을 조작하게 된다.
          */}
          <div className="flex min-h-0 flex-1 flex-col">
          {/* 시트 손잡이 — 모바일에서 끌어올릴 영역임을 알리는 장식 */}
          <span
            className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border-strong lg:hidden"
            aria-hidden="true"
          />

          {/* 모바일 시트 컨트롤 — 결과 수 + 목록/지도 전환 */}
          <div
            className={cn(
              "flex shrink-0 items-center justify-between gap-2 px-4 py-2 lg:hidden",
              sheetState === "selected" && "hidden",
            )}
          >
            <p className="text-sm font-bold text-content">
              {t("list.resultCount", { count: visiblePlaces.length })}
            </p>
            <div className="flex items-center gap-2">
              {listShareButton}
              <button
                type="button"
                onClick={() => setIsSheetListOpen((prev) => !prev)}
                aria-expanded={isSheetListOpen}
                className={cn(
                  controlChipClass,
                  "border-border-control bg-surface font-semibold text-content hover:bg-surface-subtle",
                )}
              >
                {isSheetListOpen ? (
                  <MapIcon size={16} strokeWidth={2} aria-hidden="true" />
                ) : (
                  <LayoutList size={16} strokeWidth={2} aria-hidden="true" />
                )}
                {isSheetListOpen ? t("sheet.showMap") : t("sheet.showList")}
              </button>
            </div>
          </div>

          {/* 선택한 장소 요약 — 모바일에서는 시트 안에 표시 */}
          <div
            className={cn(
              "min-h-0 flex-1 lg:hidden",
              sheetState !== "selected" && "hidden",
            )}
          >
            {previewCard}
          </div>

          {/*
            목록 머리 (시안): `{동네} 주변` → `{크기}과 갈 수 있는 곳 N` → [필터][빠른 필터].
            카테고리는 헤더의 `어디로?`, 내 위치는 지도 버튼이 맡는다.
          */}
          <div
            className={cn(
              "shrink-0 flex-col gap-3 border-b border-border px-4 pb-3 pt-1 lg:flex lg:pt-4",
              listOnlyFlex,
            )}
          >
            <div className="hidden items-start justify-between gap-2 lg:flex">
              <div className="min-w-0">
                {/* 대전 단독 공개 기간에는 기준점이 없으면 서비스 범위를 알린다. 조용한 정보라 경고 색을 쓰지 않는다. */}
                <p className="truncate text-sm text-content-muted">
                  {originLabel ?? t("list.serviceArea.notice")}
                </p>
                <h2 className="text-lg font-bold text-content">
                  {listTitle}{" "}
                  <span className="text-primary">{visiblePlaces.length}</span>
                </h2>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {listShareButton}
                <SortDropdown
                  value={sortOption}
                  onChange={setSortOption}
                  hasLocation={userLocation != null || hasLocationInUrl || searchOrigin.kind === "current"}
                />
              </div>
            </div>

            {/* 입력과 동시에 필터링되므로 별도 검색 버튼을 두지 않는다 */}
            <div className="relative">
              <Search
                size={16}
                strokeWidth={2}
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-content-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => changeSearchQuery(e.target.value)}
                placeholder={t("list.searchPlaceholder")}
                aria-label={t("list.searchPlaceholder")}
                className="h-11 w-full rounded-lg border border-border-control bg-surface pl-10 pr-4 text-sm text-content outline-none transition-colors placeholder:text-content-muted focus:border-primary focus:ring-2 focus:ring-ring"
              />
            </div>

            <QuickFilterChips
              filters={filters}
              onChangeFilters={setFilters}
              openNow={openNow}
              onToggleOpenNow={toggleOpenNow}
              showOpenNow={canFilterOpenNow}
            >
              <button
                type="button"
                onClick={openFilters}
                className={cn(
                  controlChipClass,
                  "rounded-full",
                  activeFilterCount > 0
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border-control bg-surface text-content hover:bg-surface-subtle",
                )}
              >
                <SlidersHorizontal className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                {t("list.filter")}
                {activeFilterCount > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold leading-none text-primary-foreground">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </QuickFilterChips>

            {/* 모바일 시트에서는 머리 대신 이 줄에 정렬을 둔다. */}
            <div className="flex justify-end lg:hidden">
              <SortDropdown
                value={sortOption}
                onChange={setSortOption}
                hasLocation={userLocation != null || hasLocationInUrl || searchOrigin.kind === "current"}
              />
            </div>
          </div>

          {/* 어떤 반려견 기준으로 배지가 붙었는지 밝히고, 한 번에 전체로 돌아갈 길을 둔다. */}
          {selectedDogs.length > 0 && (
            <div
              className={cn(
                "shrink-0 items-center justify-between gap-2 border-b border-border bg-primary-soft px-4 py-2 lg:flex",
                listOnlyFlex,
              )}
            >
              <p className="min-w-0 truncate text-sm font-semibold text-primary">
                {matchDogName
                  ? t("list.dogSelection.single", { name: matchDogName })
                  : t("list.dogSelection.multi", { count: selectedDogs.length })}
              </p>
              <button
                type="button"
                onClick={() =>
                  router.replace(
                    stripDogSelectionFromUrl(pathname, searchParams.toString()),
                    { scroll: false },
                  )
                }
                className="flex h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm font-semibold text-primary outline-none hover:bg-primary/10 focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X size={14} strokeWidth={2} aria-hidden="true" />
                {t("list.dogSelection.clear")}
              </button>
            </div>
          )}

          {locationDenied && (
            <p
              className={cn(
                "shrink-0 border-b border-border bg-warning-soft px-4 py-2 text-xs text-warning lg:block",
                listOnlyBlock,
              )}
            >
              {t("list.locationDenied")}
            </p>
          )}
          {locationBlocked && (
            <p
              className={cn(
                "shrink-0 border-b border-border bg-warning-soft px-4 py-2 text-xs text-warning lg:block",
                listOnlyBlock,
              )}
            >
              {t("list.locationBlocked")}
            </p>
          )}

          {/*
            서비스 범위 안내 (D-11). 목록이 비어 있으면 빈 상태가 같은 말과 같은 버튼을
            내놓으므로 배너는 접는다 — 한 화면에 `대전 장소 보기`가 두 개 뜨지 않게 한다.
          */}
          {outOfServiceArea && visiblePlaces.length > 0 && (
            <div
              className={cn(
                "shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-warning-soft px-4 py-2 lg:flex",
                listOnlyFlex,
              )}
            >
              <p className="min-w-0 text-xs text-warning">
                {t("list.serviceArea.outOfRange")}
              </p>
              <button
                type="button"
                onClick={clearLocation}
                className="inline-flex h-11 shrink-0 items-center rounded-md border border-warning px-3 text-xs font-semibold text-warning outline-none transition-colors hover:bg-warning/10 focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t("list.serviceArea.viewPlaces")}
              </button>
            </div>
          )}

          {/* 장소 목록 — 패널 안에서만 독립적으로 스크롤한다 */}
          <div
            className={cn("min-h-0 flex-1 overflow-y-auto lg:block", listOnlyBlock)}
          >
            {visiblePlaces.length > 0 ? (
              // 행 사이는 카드 테두리가 아니라 구분선으로 나눈다. 목록의 목적은 비교인데
              // 테두리 상자 여러 개는 비교할 내용을 각자의 상자 안에 가둔다 (DESIGN.md §6).
              <ul className="divide-y divide-border border-t border-border">
                {visiblePlaces.map((place) => (
                  <li
                    key={place.id}
                    ref={(node) => {
                      // 목록에서 빠진 카드는 지워 둔다. 남겨 두면 떼어낸 DOM을 잡고 있게 된다.
                      if (node) cardRefs.current.set(place.id, node);
                      else cardRefs.current.delete(place.id);
                    }}
                    onMouseEnter={() => setHoveredPlaceId(place.id)}
                    onMouseLeave={() => setHoveredPlaceId(null)}
                  >
                    <PlaceCard
                      place={place}
                      referenceDate={referenceDate}
                      onClick={() => handlePlaceSelect(place.id)}
                      isSelected={selectedPlaceId === place.id}
                      dogMatch={getDogMatch(place.id)}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-6 py-16 text-center">
                <EmptyIcon
                  className="mx-auto mb-3 h-6 w-6 text-content-muted"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <p className="text-sm text-content-secondary">{emptyState.message}</p>
                {emptyState.onAction && (
                  <button
                    type="button"
                    onClick={emptyState.onAction}
                    className="mt-4 inline-flex h-11 items-center rounded-lg border border-border-control bg-surface px-4 text-sm font-semibold text-content outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {emptyState.actionLabel}
                  </button>
                )}
              </div>
            )}
          </div>

          </div>

        </section>

        {/* 지도 — 남은 너비를 모두 쓰고, 선택이 바뀌어도 재마운트하지 않는다 */}
        <div className="relative min-h-0 flex-1">
          <MapPanel
            places={visiblePlaces}
            selectedPlaceId={selectedPlaceId}
            hoveredPlaceId={hoveredPlaceId}
            onSelectPlace={handleMarkerSelect}
            userLocation={userLocation}
            onRequestUserLocation={handleMyLocation}
            isLocating={isLocating}
          />
        </div>
      </main>

      <FilterModal
        key={filterSession}
        isOpen={isFilterOpen}
        filters={filters}
        onClose={() => setIsFilterOpen(false)}
        onApply={applyFilters}
        countFor={countFor}
      />
    </div>
  );
}
