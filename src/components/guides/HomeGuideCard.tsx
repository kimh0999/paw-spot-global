import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";

import { Link } from "@/i18n/navigation";
import type { SupportedLocale } from "@/lib/constants";

export type HomeGuideCardState =
  | { kind: "dog"; dogId: string; dogName: string; count: number }
  | { kind: "register" };

interface HomeGuideCardProps {
  state: HomeGuideCardState;
  locale: SupportedLocale;
}

/**
 * 홈의 맞춤 안내 한 줄 카드(DESIGN.md §6 Dog Guide Card). 대표 반려견이 있으면 그 아이 안내 수,
 * 없거나 비로그인이면 반려견 등록 안내. 공개된 안내가 없으면 부르는 쪽이 그리지 않는다.
 */
export default async function HomeGuideCard({ state, locale }: HomeGuideCardProps) {
  const t = await getTranslations({ locale, namespace: "guides.home" });
  const href = state.kind === "dog" ? `/profile/dogs/${state.dogId}#guides` : "/profile/dogs";
  const label = state.kind === "dog" ? t("dog", { name: state.dogName, count: state.count }) : t("register");

  return (
    <Link
      href={href}
      className="flex min-h-11 items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-3 text-sm font-semibold text-content outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="break-keep">{label}</span>
      <ChevronRight size={16} strokeWidth={2} aria-hidden="true" className="shrink-0 text-content-secondary" />
    </Link>
  );
}
