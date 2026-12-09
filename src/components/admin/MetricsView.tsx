import { getTranslations } from "next-intl/server";

import type { MetricsSummary, MetricsTotals } from "@/lib/analytics/metrics";
import type { SupportedLocale } from "@/lib/constants";

interface MetricsViewProps {
  summary: MetricsSummary;
  /** 장소 id → 화면 이름. 지운 장소는 없다. */
  placeNames: Record<string, string>;
  /** 안내 id → 제목. 지운 안내는 없다. */
  guideTitles: Record<string, string>;
  locale: SupportedLocale;
}

const TOTAL_KEYS = ["visitors", "returning", "placeViews", "guideViews", "directions", "favorites", "visits", "reviews"] as const;

function diffLabel(current: number, previous: number): string {
  const diff = current - previous;
  return diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : "±0";
}

/** 관리자 측정 화면(측정 기반 계획 §5). 서버 조회와 나눠 fixture로 확인할 수 있게 둔다. */
export default async function MetricsView({ summary, placeNames, guideTitles, locale }: MetricsViewProps) {
  const t = await getTranslations({ locale, namespace: "admin.metrics" });
  const number = new Intl.NumberFormat(locale);

  function renderTotal(key: (typeof TOTAL_KEYS)[number]) {
    const current = summary.current[key as keyof MetricsTotals];
    return (
      <div key={key} className="rounded-card border border-border p-4">
        <dt className="text-sm text-content-secondary">{t(`totals.${key}`)}</dt>
        <dd className="mt-1 text-2xl font-bold text-content">{number.format(current)}</dd>
        {key !== "returning" && (
          <dd className="text-xs text-content-muted">
            {t("vsPrevious", { diff: diffLabel(current, summary.previous[key as keyof MetricsTotals]) })}
          </dd>
        )}
      </div>
    );
  }

  function renderRanking(title: string, rows: { label: string; count: number }[]) {
    return (
      <section className="rounded-card border border-border p-4">
        <h2 className="text-lg font-bold text-content">{title}</h2>
        {rows.length === 0 ? (
          <p className="mt-2 text-sm text-content-secondary">{t("empty")}</p>
        ) : (
          <ol className="mt-2 space-y-1 text-sm">
            {rows.map((row, index) => (
              <li key={`${row.label}-${index}`} className="flex justify-between gap-3">
                <span className="min-w-0 truncate text-content">
                  {index + 1}. {row.label}
                </span>
                <span className="shrink-0 tabular-nums text-content-secondary">{number.format(row.count)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    );
  }

  const placeRows = (rows: { placeId: string; count: number }[]) =>
    rows.map((row) => ({ label: placeNames[row.placeId] ?? t("deletedPlace"), count: row.count }));

  return (
    <div className="space-y-6">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{TOTAL_KEYS.map(renderTotal)}</dl>
      <p className="text-xs text-content-muted">{t("visitorNote")}</p>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-card border border-border p-4">
          <h2 className="text-lg font-bold text-content">{t("daily")}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {summary.daily.map((row) => (
              <li key={row.day} className="flex justify-between gap-3">
                <span className="text-content">{row.day}</span>
                <span className="tabular-nums text-content-secondary">{number.format(row.visitors)}</span>
              </li>
            ))}
          </ul>
        </section>
        {renderRanking(t("topViewed"), placeRows(summary.topViewed))}
        {renderRanking(t("topDirections"), placeRows(summary.topDirections))}
        {renderRanking(
          t("topGuides"),
          summary.topGuides.map((row) => ({ label: guideTitles[row.guideId] ?? t("deletedGuide"), count: row.count })),
        )}
        {renderRanking(
          t("zeroResultSearches"),
          summary.zeroResultSearches.map((row) => ({ label: `“${row.q}”`, count: row.count })),
        )}
      </div>
    </div>
  );
}
