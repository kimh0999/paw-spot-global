import { getTranslations } from "next-intl/server";

import type { SupportedLocale } from "@/lib/constants";
import { getRegion } from "@/lib/regions/queries";
import { listShareConditionKeys, type ListShareConditions } from "@/lib/seo/list-share";

export interface ListShareDescription {
  /** 실제로 있는 지역만 남긴 조건. 없는 지역 id는 여기서 빠진다. */
  conditions: ListShareConditions;
  region: string | null;
  /** 카테고리 이름 또는 `반려견 동반 장소`. */
  subject: string;
  conditionLabels: string[];
  /** `대전 · 카페 · 대형견 입장 가능`. 아무 조건도 없으면 null — 페이지 기본 제목을 쓴다. */
  title: string | null;
}

/** 공유 미리보기(제목·설명·이미지)에 쓰는 문구를 만든다. 메타데이터와 미리보기 이미지가 같이 쓴다. */
export async function describeListShare(
  locale: SupportedLocale,
  conditions: ListShareConditions,
): Promise<ListShareDescription> {
  const [t, tCategory, tSize, region] = await Promise.all([
    getTranslations({ locale, namespace: "seo.share" }),
    getTranslations({ locale, namespace: "places.card.category" }),
    getTranslations({ locale, namespace: "search.dog.size" }),
    conditions.regionId ? getRegion(conditions.regionId, locale) : null,
  ]);

  const { category, filters } = conditions;
  const subject = category === "all" ? t("subjectAll") : tCategory(category);
  const conditionLabels = listShareConditionKeys(filters).map((key) =>
    key === "size" && filters.dogSize !== "all" ? t("size", { size: tSize(filters.dogSize) }) : t(key),
  );
  const regionLabel = region?.label ?? null;
  const hasAnyCondition = regionLabel != null || category !== "all" || conditionLabels.length > 0;

  return {
    conditions: { ...conditions, regionId: region?.id ?? null },
    region: regionLabel,
    subject,
    conditionLabels,
    title: hasAnyCondition
      ? [regionLabel, subject, ...conditionLabels].filter(Boolean).join(" · ")
      : null,
  };
}
