import { getTranslations } from "next-intl/server";

import MetricsView from "@/components/admin/MetricsView";
import { getMetricsSummary } from "@/lib/analytics/metrics";
import { analyticsEnabled } from "@/lib/analytics/server";
import { prisma } from "@/lib/db/prisma";
import { displayPlaceName, isSupportedLocale } from "@/lib/i18n/locale";

interface Props {
  params: Promise<{ locale: string }>;
}

/** 관리자: 최근 7일 이용 숫자(docs/01-plan/측정-기반.plan.md §5). */
export default async function MetricsPage({ params }: Props) {
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const [t, summary] = await Promise.all([
    getTranslations({ locale, namespace: "admin.metrics" }),
    getMetricsSummary(),
  ]);

  const placeIds = [...new Set([...summary.topViewed, ...summary.topDirections].map((row) => row.placeId))];
  const places = placeIds.length
    ? await prisma.place.findMany({
        where: { id: { in: placeIds } },
        select: { id: true, nameKr: true, nameEn: true },
      })
    : [];
  const placeNames = Object.fromEntries(places.map((place) => [place.id, displayPlaceName(place, locale).primary]));

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-content">{t("title")}</h1>
        <p className="mt-1 text-sm text-content-secondary">{t("description")}</p>
        {!analyticsEnabled() && <p className="mt-2 text-sm text-content-secondary">{t("disabledNote")}</p>}
      </div>
      <MetricsView summary={summary} placeNames={placeNames} locale={locale} />
    </main>
  );
}
