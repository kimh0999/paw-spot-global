import { getTranslations } from "next-intl/server";

import type { SupportedLocale } from "@/lib/constants";
import { formatReasonMonth } from "@/lib/guides/display";
import type { GuideReason } from "@/lib/guides/matching";

interface GuideReasonChipsProps {
  reasons: GuideReason[];
  locale: SupportedLocale;
  /** 지역 이유에 넣을 지역 이름. 없으면 지역 칩을 빼고 보인다. */
  regionLabel: string | null;
}

const MONTHS_PER_YEAR = 12;

/**
 * 안내가 왜 보이는지(DESIGN.md §6 Dog Guide Card). 상태 색이 아닌 **중립 칩**이다 — 판정이 아니라 정보다.
 * 견종 이유를 뺄 자리(홈·상세)는 부르는 쪽이 `reasons`에서 거르고 넘긴다.
 */
export default async function GuideReasonChips({ reasons, locale, regionLabel }: GuideReasonChipsProps) {
  const t = await getTranslations({ locale, namespace: "guides.reason" });

  function label(reason: GuideReason): string | null {
    switch (reason.kind) {
      case "size":
        return t(`size.${reason.size}`);
      case "breedGroup":
        return t(`breedGroup.${reason.group}`);
      case "age":
        return reason.months >= MONTHS_PER_YEAR
          ? t("ageYears", { years: Math.floor(reason.months / MONTHS_PER_YEAR) })
          : t("ageMonths", { months: reason.months });
      case "birthday":
        if (reason.daysUntil === 0) return t("birthdayToday");
        return reason.daysUntil > 0
          ? t("birthdayIn", { days: reason.daysUntil })
          : t("birthdayAgo", { days: -reason.daysUntil });
      case "region":
        return regionLabel ? t("region", { region: regionLabel }) : null;
      case "month":
        return t("month", { month: formatReasonMonth(reason.month, locale) });
    }
  }

  const labels = reasons.map(label).filter((text): text is string => text !== null);
  if (labels.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-1.5">
      {labels.map((text) => (
        <li key={text} className="rounded-full bg-surface-subtle px-2.5 py-0.5 text-xs text-content-secondary">
          {text}
        </li>
      ))}
    </ul>
  );
}
