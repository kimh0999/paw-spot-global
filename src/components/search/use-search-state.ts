"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

import { usePathname, useRouter } from "@/i18n/navigation";
import { parsePlaceListParams } from "@/lib/places/place-list-params";
import type { DefaultDog } from "@/lib/dogs/queries";
import type { OriginSummary } from "@/lib/geo/origin";
import type { CategoryFilterValue, DogSizeFilter } from "@/types/place";

/** 검색 알약이 바꾸는 URL 파라미터. 목록 화면(`parsePlaceListParams`)과 같은 이름이다. */
const SIZE_PARAM = "size";
const CATEGORY_PARAM = "category";

/** 이 두 화면에서는 고른 값을 그 자리에서 반영한다. 다른 화면에서는 목록으로 간다. */
const DISCOVERY_PATHS = new Set(["/", "/places"]);

export const SEARCH_SIZE_OPTIONS = ["small", "medium", "large"] as const satisfies readonly DogSizeFilter[];
export const SEARCH_CATEGORY_OPTIONS = [
  "all",
  "restaurant",
  "cafe",
  "travel",
] as const satisfies readonly CategoryFilterValue[];

/**
 * 검색 알약의 상태는 **주소에만** 있다(src/CLAUDE.md §14.3). 크기·카테고리를 고르면
 * 홈·목록에서는 같은 화면의 주소를 바꾸고, 그 밖의 화면에서는 목록으로 이동한다.
 *
 * 크기 기본값은 대표 반려견의 크기다(`dog`). 기본값과 같은 값은 주소에서 빠지고,
 * 대표 반려견이 있을 때 `전체`를 고르면 `size=all`이 남는다 — 목록 화면과 같은 규칙이다.
 */
export function useSearchState(dog: DefaultDog | null = null) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const defaultSize: DogSizeFilter = dog?.size ?? "all";

  const { category, filters } = parsePlaceListParams(new URLSearchParams(searchParams.toString()), {
    dogSize: defaultSize,
  });

  function buildQuery(patch: { size?: DogSizeFilter; category?: CategoryFilterValue }) {
    const params = new URLSearchParams(searchParams.toString());
    const apply = (name: string, value: string | undefined, defaultValue: string) => {
      if (value === undefined) return;
      if (value === defaultValue) params.delete(name);
      else params.set(name, value);
    };
    apply(SIZE_PARAM, patch.size, defaultSize);
    apply(CATEGORY_PARAM, patch.category, "all");
    return params.toString();
  }

  function update(patch: { size?: DogSizeFilter; category?: CategoryFilterValue }) {
    const query = buildQuery(patch);
    if (DISCOVERY_PATHS.has(pathname)) {
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    } else {
      router.push(query ? `/places?${query}` : "/places");
    }
  }

  function goToResults() {
    const query = buildQuery({});
    router.push(query ? `/places?${query}` : "/places");
  }

  return { size: filters.dogSize, category, update, goToResults };
}

export type SearchOriginSummary = OriginSummary;

/** 우리 강아지 칸에 쓰는 문구. 대표 반려견 크기 그대로면 `이름 · 크기`, 아니면 고른 크기, 없으면 고르라고 말한다. */
export function useDogText(size: DogSizeFilter, dog: DefaultDog | null) {
  const t = useTranslations("search.dog");
  if (size === "all") return t("choose");
  const sizeLabel = t(`size.${size}`);
  return dog && dog.size === size ? t("named", { name: dog.name, size: sizeLabel }) : sizeLabel;
}

/** 동네 칸에 쓰는 문구. 기준점이 없으면 고르라고 말한다. */
export function useOriginText(origin: SearchOriginSummary) {
  const t = useTranslations("search");
  if (origin.kind === "current") return t("neighborhood.current");
  if (origin.kind === "neighborhood" && origin.label) return origin.label;
  return t("neighborhood.choose");
}
