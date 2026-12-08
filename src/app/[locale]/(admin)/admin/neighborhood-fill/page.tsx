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
import { findPublicPlacesWithoutRegion, getRegionFillData } from "@/lib/neighborhoods/fill-status-queries";
import { mapCategory } from "@/lib/places/queries";
import { listRegions } from "@/lib/regions/queries";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ r?: string }>;
}

function percentOf(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

/**
 * 지역 채우기 현황 (설계 `docs/02-design/시-단위-지역.design.md` §3-5).
 * 경로 이름(`neighborhood-fill`)은 관리자 북마크 때문에 이번에는 그대로 둔다.
 */
export default async function NeighborhoodFillPage({ params, searchParams }: Props) {
  const [{ locale: rawLocale }, { r: chosenRegionId }] = await Promise.all([params, searchParams]);
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const regions = await listRegions(locale);
  // 지역이 하나뿐이면 고르지 않아도 그 지역을 보여 준다.
  const regionId = chosenRegionId ?? (regions.length === 1 ? regions[0].id : undefined);
  const [t, tCategory, data, regionlessPlaces] = await Promise.all([
    getTranslations({ locale, namespace: "admin.neighborhoodFill" }),
    getTranslations({ locale, namespace: "places.card.category" }),
    regionId ? getRegionFillData(regionId, locale) : Promise.resolve(null),
    findPublicPlacesWithoutRegion(),
  ]);

  const summary = data ? summarizeNeighborhoodFill(data.publicPlaces, new Date()) : null;

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold text-content">{t("title")}</h1>
        <p className="mt-1 text-sm text-content-secondary">{t("description")}</p>
      </div>

      {/* GET 폼이라 고른 지역이 주소(?r=)에 남는다. 새로고침·공유해도 같은 화면이다. */}
      <form className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor="r" className="text-sm font-medium">
            {t("regionLabel")}
          </label>
          <select id="r" name="r" defaultValue={regionId ?? ""} className="min-h-11 rounded border px-3 py-2">
            <option value="" disabled>
              {t("choose")}
            </option>
            {regions.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" className="min-h-11">
          {t("show")}
        </Button>
      </form>

      {/* 지역이 없는 공개 장소는 어느 지역 현황에도 잡히지 않는다 — 지역을 고르기 전에도 보인다. */}
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold text-content">{t("withoutRegion.title")}</h2>
          <p className="text-sm text-content-secondary">{t("withoutRegion.description")}</p>
        </div>
        {regionlessPlaces.length === 0 ? (
          <p className="text-sm text-content-muted">{t("withoutRegion.empty")}</p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {regionlessPlaces.map((place) => (
              <li key={place.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <span>
                  <span className="font-medium text-content">{place.nameKr}</span>
                  <span className="text-content-secondary">
                    {" · "}
                    {tCategory(mapCategory(place.category))}
                  </span>
                </span>
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/admin/places/${place.id}/edit`} aria-label={t("editPlace", { name: place.nameKr })}>
                    {t("edit")}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {regionId && !data && <p className="text-sm text-content-secondary">{t("notFound")}</p>}

      {data && summary && (
        <>
          <p className="text-sm text-content-secondary">{t("scope", { name: data.region.label })}</p>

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

          {/* 지역 안 공개 장소 전체. 공개 화면에 실제로 나오는 곳을 이름으로 확인한다. */}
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
