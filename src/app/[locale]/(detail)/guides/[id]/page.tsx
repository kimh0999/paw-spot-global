import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getTranslations } from "next-intl/server";
import type { DogGuide } from "@prisma/client";

import GuideDetailView, { type GuideAppliesTo } from "@/components/guides/GuideDetailView";
import Header from "@/components/Header";
import { getCurrentUser } from "@/lib/auth/current-user";
import type { SupportedLocale } from "@/lib/constants";
import { todayInServiceZone } from "@/lib/dates/service-day";
import { guideDescription, guideText, hasEnglishText } from "@/lib/guides/display";
import { matchGuide } from "@/lib/guides/matching";
import { getDefaultGuideDog, getVisibleGuide, toGuideForMatching } from "@/lib/guides/queries";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { getRegion, getUserRegionId } from "@/lib/regions/queries";
import { noIndexMetadata } from "@/lib/seo/page-metadata";
import { absoluteUrl, alternatesFor, localeHref } from "@/lib/seo/site";

interface Props {
  params: Promise<{ locale: string; id: string }>;
}

/** metadata와 화면이 한 요청에서 같은 글을 두 번 읽지 않게 묶는다. */
const loadVisibleGuide = cache((id: string, today: string) => getVisibleGuide(id, today));

/**
 * 영어 글이 없는 안내는 영어 URL이 한국어 원문의 사본이다. 사본을 따로 색인시키지 않도록
 * 정본을 한국어 URL로 두고 hreflang에도 한국어만 건다(사이트맵도 한국어만 싣는다).
 */
function guideAlternates(locale: SupportedLocale, path: string, hasEnglish: boolean) {
  if (hasEnglish) return alternatesFor(locale, path);
  const ko = localeHref("ko", path);
  return { canonical: ko, languages: { ko, "x-default": ko } };
}

/** 화면과 같은 조회를 쓴다 — 보이지 않는 글은 metadata로도 새지 않는다. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  if (!isSupportedLocale(locale)) return noIndexMetadata;
  const guide = await loadVisibleGuide(id, todayInServiceZone(new Date()));
  if (!guide) return noIndexMetadata;

  const t = await getTranslations({ locale, namespace: "seo" });
  const text = guideText(guide, locale);
  const description = guideDescription(text.body);
  const path = `/guides/${guide.id}`;
  const title = `${text.title} · ${t("siteName")}`;

  return {
    title: text.title,
    description,
    alternates: guideAlternates(locale, path, hasEnglishText(guide)),
    openGraph: { type: "article", siteName: t("siteName"), locale, url: absoluteUrl(locale, path), title, description },
    twitter: { card: "summary", title, description },
  };
}

/**
 * 로그인한 사람의 대표 반려견에게 맞으면 이유를 붙인다. 견종 이유는 상세에서 보이지 않는다(DESIGN.md §6).
 * 지역은 계정에 저장한 지역만 본다 — 이 줄은 로그인한 사람에게만 보인다.
 */
async function findAppliesTo(guide: DogGuide, today: string, locale: SupportedLocale): Promise<GuideAppliesTo | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const [dog, regionId] = await Promise.all([getDefaultGuideDog(user.id), getUserRegionId(user.id)]);
  if (!dog) return null;

  const reasons = matchGuide(toGuideForMatching(guide), dog, regionId, today);
  if (!reasons) return null;
  const region = regionId && reasons.some((r) => r.kind === "region") ? await getRegion(regionId, locale) : null;
  return {
    dogName: dog.name,
    reasons: reasons.filter((reason) => reason.kind !== "breedGroup"),
    regionLabel: region?.label ?? null,
  };
}

/** 공개 안내 상세. 초안·확인 365일 초과·보이는 기간 밖은 404다(`(detail)` 그룹 — loading 경계 없음). */
export default async function GuideDetailPage({ params }: Props) {
  const { locale: rawLocale, id } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const today = todayInServiceZone(new Date());
  const guide = await loadVisibleGuide(id, today);
  if (!guide) notFound();

  const appliesTo = await findAppliesTo(guide, today, locale);

  return (
    <>
      <Header />
      <GuideDetailView guide={guide} locale={locale} today={today} appliesTo={appliesTo} />
    </>
  );
}
