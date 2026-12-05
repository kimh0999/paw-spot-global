import { getTranslations } from "next-intl/server";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { displayPlaceName, isSupportedLocale } from "@/lib/i18n/locale";
import {
  FILL_TARGETS,
  MIN_CONFIRMED_CORE_CONDITIONS,
  summarizeNeighborhoodFill,
  unlistedReason,
} from "@/lib/neighborhoods/fill-status";
import { getNeighborhoodFillData } from "@/lib/neighborhoods/fill-status-queries";
import { listNeighborhoods } from "@/lib/neighborhoods/queries";
import { mapCategory } from "@/lib/places/queries";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ n?: string }>;
}

const METERS_PER_KM = 1000;

function percentOf(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

export default async function NeighborhoodFillPage({ params, searchParams }: Props) {
  const [{ locale: rawLocale }, { n: neighborhoodId }] = await Promise.all([params, searchParams]);
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const [t, tCategory, neighborhoods, data] = await Promise.all([
    getTranslations({ locale, namespace: "admin.neighborhoodFill" }),
    getTranslations({ locale, namespace: "places.card.category" }),
    listNeighborhoods(locale),
    neighborhoodId ? getNeighborhoodFillData(neighborhoodId, locale) : Promise.resolve(null),
  ]);

  const summary = data ? summarizeNeighborhoodFill(data.publicPlaces, new Date()) : null;
  const sigungus = [...new Set(neighborhoods.map((option) => option.sigungu))];

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-content">{t("title")}</h1>
        <p className="mt-1 text-sm text-content-secondary">{t("description")}</p>
      </div>

      {/* GET 폼이라 고른 동네가 주소(?n=)에 남는다. 새로고침·공유해도 같은 화면이다. */}
      <form className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="n" className="text-sm font-medium">
            {t("neighborhoodLabel")}
          </label>
          <select id="n" name="n" defaultValue={neighborhoodId ?? ""} className="min-h-11 rounded border px-3 py-2">
            <option value="" disabled>
              {t("choose")}
            </option>
            {sigungus.map((sigungu) => (
              <optgroup key={sigungu} label={sigungu}>
                {neighborhoods
                  .filter((option) => option.sigungu === sigungu)
                  .map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <Button type="submit" className="min-h-11">
          {t("show")}
        </Button>
      </form>

      {neighborhoodId && !data && <p className="text-sm text-content-secondary">{t("notFound")}</p>}

      {data && summary && (
        <>
          <p className="text-sm text-content-secondary">
            {t("radius", { name: data.neighborhood.label, km: data.radiusMeters / METERS_PER_KM })}
          </p>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { key: "public", value: summary.publicCount, target: FILL_TARGETS.total },
              { key: "restaurant", value: summary.byCategory.restaurant, target: FILL_TARGETS.restaurant },
              { key: "cafe", value: summary.byCategory.cafe, target: FILL_TARGETS.cafe },
              { key: "travel", value: summary.byCategory.travel, target: FILL_TARGETS.travel },
            ].map((item) => (
              <div key={item.key} className="rounded-xl border border-border bg-surface px-4 py-3 shadow-sm">
                <p className="text-xs text-content-secondary">{t(`stats.${item.key}`)}</p>
                <p className="mt-1 text-2xl font-bold text-content">{item.value}</p>
                <p className="text-xs text-content-muted">{t("ofTarget", { target: item.target })}</p>
              </div>
            ))}
            {[
              // 공개 기준(핵심 3조건 중 2개 이상 확인)을 넘은 공개 장소. 목표는 100%다.
              { key: "coreConfirmed", value: summary.publicCount - summary.belowStandard.length },
              { key: "photo", value: summary.withPhoto },
              { key: "hours", value: summary.withHours },
              { key: "recheck", value: summary.needsRecheck },
            ].map((item) => (
              <div key={item.key} className="rounded-xl border border-border bg-surface px-4 py-3 shadow-sm">
                <p className="text-xs text-content-secondary">{t(`stats.${item.key}`)}</p>
                <p className="mt-1 text-2xl font-bold text-content">{item.value}</p>
                <p className="text-xs text-content-muted">
                  {t("percent", { percent: percentOf(item.value, summary.publicCount) })}
                </p>
              </div>
            ))}
          </div>

          {/* 반경 안 공개 장소 전체. 경계 근처 장소가 3km 안에 들어왔는지 이름으로 확인한다. */}
          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-content">{t("publicList.title")}</h2>
              <p className="text-sm text-content-secondary">{t("publicList.description")}</p>
            </div>
            {data.publicPlaces.length === 0 ? (
              <p className="text-sm text-content-muted">{t("publicList.empty")}</p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
                {data.publicPlaces.map((place) => {
                  const name = displayPlaceName(place, locale).primary;
                  return (
                    <li key={place.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                      <span>
                        <span className="font-medium text-content">{name}</span>
                        <span className="text-content-secondary">
                          {" · "}
                          {tCategory(place.category)}
                          {place.distanceMeters != null && (
                            <>
                              {" · "}
                              {t("distance", { meters: Math.round(place.distanceMeters) })}
                            </>
                          )}
                        </span>
                      </span>
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/admin/places/${place.id}/edit`} aria-label={t("editPlace", { name })}>
                          {t("edit")}
                        </Link>
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-content">{t("belowStandard.title")}</h2>
              <p className="text-sm text-content-secondary">
                {t("belowStandard.description", { min: MIN_CONFIRMED_CORE_CONDITIONS })}
              </p>
            </div>
            {summary.belowStandard.length === 0 ? (
              <p className="text-sm text-content-muted">{t("belowStandard.empty")}</p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
                {summary.belowStandard.map((place) => (
                  <li key={place.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="font-medium text-content">{place.nameKr}</span>
                    <span className="flex items-center gap-3">
                      <Badge variant="secondary">
                        {t("belowStandard.confirmed", { count: place.confirmedCoreConditions })}
                      </Badge>
                      <Button variant="outline" size="sm" asChild>
                        <Link href={`/admin/places/${place.id}/edit`} aria-label={t("editPlace", { name: place.nameKr })}>
                          {t("edit")}
                        </Link>
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold text-content">{t("unlisted.title")}</h2>
              <p className="text-sm text-content-secondary">{t("unlisted.description")}</p>
            </div>
            {data.unlistedPlaces.length === 0 ? (
              <p className="text-sm text-content-muted">{t("unlisted.empty")}</p>
            ) : (
              <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
                {data.unlistedPlaces.map((place) => {
                  const reason = unlistedReason(place);
                  return (
                    <li key={place.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                      <span>
                        <span className="font-medium text-content">{place.nameKr}</span>
                        <span className="text-content-secondary">
                          {" · "}
                          {tCategory(mapCategory(place.category))}
                          {" · "}
                          {t("distance", { meters: Math.round(place.distanceMeters) })}
                        </span>
                      </span>
                      <span className="flex items-center gap-3">
                        <Badge variant={reason === "noVerification" ? "destructive" : "secondary"}>
                          {t(`unlisted.reason.${reason}`)}
                        </Badge>
                        <Button variant="outline" size="sm" asChild>
                          <Link href={`/admin/places/${place.id}/edit`} aria-label={t("editPlace", { name: place.nameKr })}>
                            {t("edit")}
                          </Link>
                        </Button>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
