import type { DogGuide, DogSize, GuideCategory, GuideLink } from "@prisma/client";

import { fromDateColumn } from "@/lib/dates/service-day";
import { readGuideSources, type GuideSource } from "@/lib/guides/validation";

/** 폼이 들고 있는 값. 숫자 칸은 입력 그대로 문자열로 두고 보낼 때 바꾼다. */
export interface DogGuideFormValues {
  id?: string;
  category: GuideCategory;
  status: "DRAFT" | "PUBLISHED";
  titleKo: string;
  bodyKo: string;
  titleEn: string;
  bodyEn: string;
  sources: GuideSource[];
  checkedAt: string;
  showFrom: string;
  showUntil: string;
  sizes: DogSize[];
  breedGroups: string[];
  ageFromMonths: string;
  ageUnderMonths: string;
  birthdayWindowDays: string;
  regionIds: string[];
  months: number[];
  link: GuideLink;
  linkQuery: string;
}

export type GuideTargetValues = Pick<
  DogGuideFormValues,
  "sizes" | "breedGroups" | "ageFromMonths" | "ageUnderMonths" | "birthdayWindowDays" | "regionIds" | "months"
>;

export const EMPTY_GUIDE_FORM: DogGuideFormValues = {
  category: "LAW",
  status: "DRAFT",
  titleKo: "",
  bodyKo: "",
  titleEn: "",
  bodyEn: "",
  sources: [],
  checkedAt: "",
  showFrom: "",
  showUntil: "",
  sizes: [],
  breedGroups: [],
  ageFromMonths: "",
  ageUnderMonths: "",
  birthdayWindowDays: "",
  regionIds: [],
  months: [],
  link: "NONE",
  linkQuery: "",
};

export function guideRowToFormValues(row: DogGuide): DogGuideFormValues {
  const date = (value: Date | null) => (value ? fromDateColumn(value) : "");
  const num = (value: number | null) => (value === null ? "" : String(value));
  return {
    id: row.id,
    category: row.category,
    status: row.status,
    titleKo: row.titleKo,
    bodyKo: row.bodyKo,
    titleEn: row.titleEn ?? "",
    bodyEn: row.bodyEn ?? "",
    sources: readGuideSources(row.sources),
    checkedAt: date(row.checkedAt),
    showFrom: date(row.showFrom),
    showUntil: date(row.showUntil),
    sizes: row.sizes,
    breedGroups: row.breedGroups,
    ageFromMonths: num(row.ageFromMonths),
    ageUnderMonths: num(row.ageUnderMonths),
    birthdayWindowDays: num(row.birthdayWindowDays),
    regionIds: row.regionIds,
    months: row.months,
    link: row.link,
    linkQuery: row.linkQuery ?? "",
  };
}

/**
 * 빈 칸은 null. 숫자가 아니면 입력 문자열을 그대로 보내 서버 검증이 거절하게 한다
 * (NaN은 JSON에서 null이 되어 "비움"으로 잘못 읽힌다).
 */
function toNullableNumber(value: string): number | string | null {
  if (value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : value;
}

/** 서버 액션으로 보낼 JSON. 모양 검증은 서버(`dogGuideInputSchema`)가 한다 — 모르는 키(`id`)는 버려진다. */
export function toGuidePayload(values: DogGuideFormValues): string {
  return JSON.stringify({
    ...values,
    // 추가만 하고 비워 둔 출처 줄은 보내지 않는다 — 초안 저장이 빈 줄 때문에 막히지 않게.
    sources: values.sources.filter((source) => source.label.trim() !== "" || source.url.trim() !== ""),
    ageFromMonths: toNullableNumber(values.ageFromMonths),
    ageUnderMonths: toNullableNumber(values.ageUnderMonths),
    birthdayWindowDays: toNullableNumber(values.birthdayWindowDays),
  });
}
