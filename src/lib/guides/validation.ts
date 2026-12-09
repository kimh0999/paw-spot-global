import { z } from "zod";

import { isServiceDate } from "@/lib/dates/service-day";
import { isRegionIdShape } from "@/lib/regions/cookie";
import { parseListShareConditions, toListShareQuery } from "@/lib/seo/list-share";
import { httpUrlSchema } from "@/lib/validation/url";
import { isBreedGroup } from "./breed-groups";

/**
 * 관리자 안내 글 입력(계획 §4). 값 범위는 SQL CHECK도 막지만, 관리자에게 무엇이 틀렸는지 말하려고 여기서 먼저 본다.
 */

export const GUIDE_CATEGORIES = ["LAW", "TRANSPORT", "LIFE_STAGE", "SEASON", "REGION"] as const;
export const GUIDE_LINKS = ["NONE", "PLACES", "VETS"] as const;
export const GUIDE_SOURCES_MAX = 5;

/** 빈 문자열을 null로 본다. 폼은 빈 칸을 ""로 보낸다. */
const optionalText = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable();

const optionalDate = optionalText.refine((value) => value === null || isServiceDate(value), {
  message: "invalidDate",
});

export const guideSourceSchema = z.object({
  label: z.string().trim().min(1).max(100),
  url: z.string().trim().pipe(httpUrlSchema),
});
export type GuideSource = z.infer<typeof guideSourceSchema>;

const unique = <T>(values: T[]): T[] => [...new Set(values)];

/**
 * 장소 목록으로 가는 쿼리는 목록 공유 링크와 같은 규칙으로 다시 만든다 — 목록 화면이 읽는 키·값만 남는다(§6 V12).
 * 장소 목록이 아니면 쿼리를 두지 않는다.
 */
export function normalizeGuideLinkQuery(link: (typeof GUIDE_LINKS)[number], raw: string | null): string | null {
  if (link !== "PLACES" || !raw) return null;
  const params = new URLSearchParams(raw.replace(/^\?/, ""));
  const query = new URLSearchParams(toListShareQuery(parseListShareConditions(params)));
  // 기본값은 공유 쿼리에서 빠지지만, 대표 반려견이 있는 사람에게 크기 없는 주소는 그 크기로 열린다.
  // 관리자가 "전체"를 적었다면 그대로 남긴다(목록의 `size=all` 규칙, DESIGN.md v3.2).
  if (params.get("size") === "all") query.set("size", "all");
  const normalized = query.toString();
  return normalized === "" ? null : normalized;
}

export const dogGuideInputSchema = z
  .object({
    category: z.enum(GUIDE_CATEGORIES),
    status: z.enum(["DRAFT", "PUBLISHED"]),
    titleKo: z.string().trim().min(1).max(120),
    bodyKo: z.string().trim().min(1).max(5000),
    titleEn: optionalText.pipe(z.string().max(120).nullable()),
    bodyEn: optionalText.pipe(z.string().max(5000).nullable()),
    sources: z.array(guideSourceSchema).max(GUIDE_SOURCES_MAX),
    checkedAt: optionalDate,
    showFrom: optionalDate,
    showUntil: optionalDate,
    sizes: z.array(z.enum(["SMALL", "MEDIUM", "LARGE"])).transform(unique),
    breedGroups: z.array(z.string().refine(isBreedGroup, { message: "unknownBreedGroup" })).transform(unique),
    ageFromMonths: z.number().int().min(0).max(360).nullable(),
    ageUnderMonths: z.number().int().min(1).max(360).nullable(),
    birthdayWindowDays: z.number().int().min(1).max(60).nullable(),
    regionIds: z.array(z.string().refine(isRegionIdShape, { message: "invalidRegionId" })).transform(unique),
    months: z
      .array(z.number().int().min(1).max(12))
      .transform((values) => unique(values).sort((a, b) => a - b)),
    link: z.enum(GUIDE_LINKS),
    linkQuery: optionalText,
  })
  .superRefine((value, ctx) => {
    if (
      value.ageFromMonths !== null &&
      value.ageUnderMonths !== null &&
      value.ageFromMonths >= value.ageUnderMonths
    ) {
      ctx.addIssue({ code: "custom", path: ["ageUnderMonths"], message: "ageRange" });
    }
    if (value.showFrom && value.showUntil && value.showFrom > value.showUntil) {
      ctx.addIssue({ code: "custom", path: ["showUntil"], message: "showRange" });
    }
    // 영어는 선택이지만 제목만 있거나 본문만 있으면 화면이 반쪽 번역을 보인다.
    if ((value.titleEn === null) !== (value.bodyEn === null)) {
      ctx.addIssue({ code: "custom", path: ["titleEn"], message: "englishPair" });
    }
  })
  .transform((value) => ({ ...value, linkQuery: normalizeGuideLinkQuery(value.link, value.linkQuery) }));

export type DogGuideInput = z.infer<typeof dogGuideInputSchema>;

export type GuideSaveBlocker = "sources" | "checkedAt" | "checkedAtFuture";

/**
 * 저장을 막는 것. 확인한 날이 미래면 언제나 막고, 공개하려면 출처와 확인한 날이 있어야 한다(§4, V1).
 * 공개 조건은 SQL CHECK(`DogGuide_published_needs_source`)도 막는다 — 여기는 이유를 말해 주는 쪽이다.
 */
export function findGuideSaveBlockers(
  input: Pick<DogGuideInput, "status" | "sources" | "checkedAt">,
  today: string,
): GuideSaveBlocker[] {
  const blockers: GuideSaveBlocker[] = [];
  if (input.checkedAt !== null && input.checkedAt > today) blockers.push("checkedAtFuture");
  if (input.status === "PUBLISHED") {
    if (input.sources.length === 0) blockers.push("sources");
    if (input.checkedAt === null) blockers.push("checkedAt");
  }
  return blockers;
}

/** DB의 `sources`(JSON)를 읽는다. 모양이 어긋난 항목은 버린다. */
export function readGuideSources(value: unknown): GuideSource[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = guideSourceSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}
