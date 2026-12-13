import { getTranslations } from "next-intl/server";
import { ChevronRight, MessagesSquare } from "lucide-react";

import { Link } from "@/i18n/navigation";
import { CHANNEL_ENABLED } from "@/lib/channel/constants";
import { countPlaceMentions } from "@/lib/channel/queries";
import type { SupportedLocale } from "@/lib/constants";

interface PlaceMentionsLinkProps {
  placeId: string;
  locale: SupportedLocale;
}

/**
 * 장소 상세의 `이웃 이야기에서 이 장소 언급 N개 ›`(설계 §4-6). 섹션이 아니라 한 줄 링크.
 * 스위치가 꺼져 있으면 조회도 하지 않는다. 0개면 그리지 않는다.
 */
export default async function PlaceMentionsLink({ placeId, locale }: PlaceMentionsLinkProps) {
  if (!CHANNEL_ENABLED) return null;
  const count = await countPlaceMentions(placeId);
  if (count === 0) return null;
  const t = await getTranslations({ locale, namespace: "channel" });

  return (
    <p className="mt-8 border-t border-border pt-6">
      <Link
        href={{ pathname: "/channel", query: { place: placeId } }}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm font-semibold text-content outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        <MessagesSquare size={16} strokeWidth={1.5} aria-hidden="true" />
        {t("placeMentions", { count })}
        <ChevronRight size={16} strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </p>
  );
}
