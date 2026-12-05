import { useTranslations } from "next-intl";

import NeighborhoodScene from "@/components/brand/NeighborhoodScene";
import { Link } from "@/i18n/navigation";

type HomeEmptyKind = "noPlaces" | "outsideRadius" | "noMatch";

interface HomeEmptyStateProps {
  kind: HomeEmptyKind;
  /** 빈 상태에서 벗어나는 링크. `noPlaces`에는 없다. */
  actionHref?: { pathname: "/"; query: Record<string, string> };
}

/**
 * 홈의 빈 상태 세 가지 (DESIGN.md v3.0 §5 Home).
 * - `noPlaces`: 공개 장소가 하나도 없다 → 브랜드 장면 + 안내 (장면을 쓰는 유일한 자리)
 * - `outsideRadius`: 반경 안에 없다 → `가까운 순으로 전체 보기`
 * - `noMatch`: 고른 크기·카테고리에 맞는 곳이 없다 → `조건 풀기`
 */
export default function HomeEmptyState({ kind, actionHref }: HomeEmptyStateProps) {
  const t = useTranslations("home.empty");

  return (
    <div className="mt-5 rounded-card border border-border bg-surface px-6 py-10 text-center">
      {kind === "noPlaces" && (
        <div className="mx-auto mb-6 aspect-[26/17] w-full max-w-md overflow-hidden rounded-card">
          <NeighborhoodScene />
        </div>
      )}
      <p className="text-base font-semibold text-content">{t(`${kind}.title`)}</p>
      <p className="mt-1 text-sm text-content-muted">{t(`${kind}.description`)}</p>
      {actionHref && (
        <Link
          href={actionHref}
          scroll={false}
          className="mt-5 inline-flex min-h-11 items-center rounded-lg border border-content px-5 text-sm font-semibold text-content outline-none transition-colors hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t(`${kind}.action`)}
        </Link>
      )}
    </div>
  );
}
