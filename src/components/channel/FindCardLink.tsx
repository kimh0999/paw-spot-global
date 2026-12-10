import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { findCardEntries, findCardHref } from "@/lib/channel/display";
import type { FindCard } from "@/lib/channel/validation";

interface FindCardLinkProps {
  card: FindCard;
  regionId: string;
}

/**
 * 조건으로 찾기 카드(설계 §4-4). 카드 전체가 하나의 링크. 판정이 아니므로 상태 색·아이콘을 쓰지 않는다.
 * 클릭은 `data-track`으로 센다(AnalyticsTracker).
 */
export default function FindCardLink({ card, regionId }: FindCardLinkProps) {
  const t = useTranslations("channel.findCard");
  const conditions = findCardEntries(card)
    .map(({ key, value }) => t(`values.${key}.${value}`))
    .join(" · ");

  return (
    <Link
      href={findCardHref(card, regionId)}
      data-track="channel_card_click"
      className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-card border border-border bg-surface px-4 py-3 outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-content-secondary">{t("title")}</span>
        <span className="block text-sm text-content">{conditions}</span>
      </span>
      <span className="inline-flex items-center gap-0.5 text-sm font-semibold text-primary">
        {t("go")}
        <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
      </span>
    </Link>
  );
}
