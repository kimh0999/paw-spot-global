import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import type { SupportedLocale } from "@/lib/constants";
import { checkedLabel, guideText } from "@/lib/guides/display";
import type { MatchedGuide } from "@/lib/guides/matching";
import type { GuideCandidate } from "@/lib/guides/queries";
import GuideReasonChips from "./GuideReasonChips";

interface DogGuideListProps {
  dogName: string;
  /** 보일 글. 자르기(3개·전체)는 부르는 쪽이 한다. */
  items: MatchedGuide<GuideCandidate>[];
  totalCount: number;
  locale: SupportedLocale;
  today: string;
  regionLabel: string | null;
  /** `모두 보기`·`접기` 링크. 둘 다 필요 없으면 null. */
  footerLink: { href: string; kind: "seeAll" | "seeLess" } | null;
}

/**
 * 반려견 화면의 맞춤 안내 목록(DESIGN.md §6 Dog Guide Card). 반려견 본인 화면이라 견종 이유도 보인다.
 * 글이 없으면 부르는 쪽이 그리지 않는다 — 빈 카드를 만들지 않는다.
 */
export default async function DogGuideList({
  dogName,
  items,
  totalCount,
  locale,
  today,
  regionLabel,
  footerLink,
}: DogGuideListProps) {
  const t = await getTranslations({ locale, namespace: "guides" });

  return (
    <section id="guides" aria-labelledby="dog-guides-title" className="scroll-mt-20">
      <div className="flex items-center justify-between gap-3">
        <h2 id="dog-guides-title" className="text-base font-bold text-content">
          {t("list.title", { name: dogName })} <span className="font-normal text-content-secondary">· {totalCount}</span>
        </h2>
        {footerLink && (
          <Link
            href={footerLink.href}
            scroll={false}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-content-secondary outline-none hover:text-content focus-visible:ring-2 focus-visible:ring-ring"
          >
            {t(`list.${footerLink.kind}`)}
          </Link>
        )}
      </div>

      <ul className="mt-2 divide-y divide-border rounded-card border border-border bg-surface">
        {items.map(({ guide, reasons }) => {
          const text = guideText(guide.row, locale);
          // 보이는 글만 판정을 통과하므로 확인한 날이 있다.
          const checked = guide.checkedAt ? checkedLabel(guide.checkedAt, today, locale) : null;
          return (
            <li key={guide.id}>
              <Link
                href={`/guides/${guide.id}`}
                className="block min-h-11 px-4 py-3 outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <p lang={text.isKoreanFallback ? "ko" : undefined} className="break-keep text-base font-bold text-content">
                  {text.title}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <GuideReasonChips reasons={reasons} locale={locale} regionLabel={regionLabel} />
                  {checked && (
                    <span className="text-xs tabular-nums text-content-secondary">
                      {checked.kind === "today" && t("checked.today")}
                      {checked.kind === "daysAgo" && t("checked.daysAgo", { days: checked.days })}
                      {checked.kind === "on" && t("checked.on", { date: checked.date })}
                    </span>
                  )}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
