import { getTranslations } from "next-intl/server";
import { ChevronRight, ExternalLink } from "lucide-react";
import type { DogGuide } from "@prisma/client";

import { Link } from "@/i18n/navigation";
import type { SupportedLocale } from "@/lib/constants";
import { fromDateColumn } from "@/lib/dates/service-day";
import { checkedLabel, guideText, splitParagraphs } from "@/lib/guides/display";
import type { GuideReason } from "@/lib/guides/matching";
import { readGuideSources } from "@/lib/guides/validation";
import { safeHttpUrl } from "@/lib/validation/url";
import GuideReasonChips from "./GuideReasonChips";

/** 로그인한 사람의 대표 반려견에게 맞을 때만 넘긴다. 견종 이유는 넘기기 전에 뺀다(DESIGN.md §6). */
export interface GuideAppliesTo {
  dogName: string;
  reasons: GuideReason[];
  regionLabel: string | null;
}

interface GuideDetailViewProps {
  guide: DogGuide;
  locale: SupportedLocale;
  today: string;
  appliesTo: GuideAppliesTo | null;
}

const outlineLinkClass =
  "inline-flex h-11 items-center gap-1 rounded-lg border border-border-control bg-surface px-4 text-sm font-semibold text-content outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring";

/** 공개 안내 상세(DESIGN.md §6 Guide Detail). 조회·공개 판정은 라우트가, 표현은 여기가 맡는다. */
export default async function GuideDetailView({ guide, locale, today, appliesTo }: GuideDetailViewProps) {
  const t = await getTranslations({ locale, namespace: "guides" });
  const text = guideText(guide, locale);
  // 상세는 보이는 글만 연다 — 보이는 글은 확인한 날이 있다(SQL CHECK·isGuideVisible).
  const checked = guide.checkedAt ? checkedLabel(fromDateColumn(guide.checkedAt), today, locale) : null;
  const sources = readGuideSources(guide.sources).flatMap((source) => {
    const href = safeHttpUrl(source.url);
    return href ? [{ label: source.label, href }] : [];
  });
  const placesHref = guide.linkQuery ? `/places?${guide.linkQuery}` : "/places";

  return (
    <main id="main-content" tabIndex={-1} className="bg-surface-page pb-16">
      <div className="mx-auto max-w-[720px] px-4 py-5 sm:px-6">
        <article className="rounded-card border border-border bg-surface p-5">
          <p className="text-xs text-content-secondary">{t(`category.${guide.category}`)}</p>
          <h1
            lang={text.isKoreanFallback ? "ko" : undefined}
            className="mt-1 break-keep text-2xl font-bold text-content sm:text-3xl"
          >
            {text.title}
          </h1>
          {checked && (
            <p className="mt-2 text-xs tabular-nums text-content-muted">
              {checked.kind === "today" && t("checked.today")}
              {checked.kind === "daysAgo" && t("checked.daysAgo", { days: checked.days })}
              {checked.kind === "on" && t("checked.on", { date: checked.date })}
            </p>
          )}
          {appliesTo && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-content">
                {t("detail.appliesTo", { name: appliesTo.dogName })}
              </span>
              <GuideReasonChips reasons={appliesTo.reasons} locale={locale} regionLabel={appliesTo.regionLabel} />
            </div>
          )}

          <div className="mt-5 border-t border-border pt-5">
            {/* 건강 글은 본문을 읽기 전에 "일반 안내"임을 먼저 알린다(계획 §6 V4). */}
            {guide.category === "LIFE_STAGE" && (
              <p className="mb-3 text-sm text-content-secondary">{t("detail.healthNote")}</p>
            )}
            {text.isKoreanFallback && (
              <p className="mb-3 text-xs text-content-muted">{t("detail.koreanSource")}</p>
            )}
            <div lang={text.isKoreanFallback ? "ko" : undefined} className="space-y-4 break-keep text-base text-content">
              {splitParagraphs(text.body).map((paragraph, index) => (
                <p key={index} className="whitespace-pre-line">
                  {paragraph}
                </p>
              ))}
            </div>

            {guide.link !== "NONE" && (
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href={guide.link === "PLACES" ? placesHref : "/vets"} className={outlineLinkClass}>
                  {guide.link === "PLACES" ? t("detail.linkPlaces") : t("detail.linkVets")}
                  <ChevronRight size={16} strokeWidth={2} aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>

          <section className="mt-5 border-t border-border pt-5">
            <h2 className="text-base font-bold text-content">{t("detail.sources")}</h2>
            <ul className="mt-2 space-y-1">
              {sources.map((source) => (
                <li key={source.href}>
                  <a
                    href={source.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-1 break-all text-sm text-content underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {source.label}
                    <ExternalLink size={14} strokeWidth={2} aria-hidden="true" />
                    <span className="sr-only">{t("detail.opensNewTab")}</span>
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-content-muted">{t("detail.policyNote")}</p>
          </section>
        </article>
      </div>
    </main>
  );
}
