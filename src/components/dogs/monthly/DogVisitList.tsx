import { getTranslations } from "next-intl/server";

import VisitRowMenu from "@/components/dogs/monthly/VisitRowMenu";
import { VISITS_HEADING_ID } from "@/components/dogs/monthly/ids";
import CategoryIcon from "@/components/places/CategoryIcon";
import PlaceThumb from "@/components/places/PlaceThumb";
import { Link } from "@/i18n/navigation";
import { toDateColumn } from "@/lib/dates/service-day";
import { displayPlaceName } from "@/lib/i18n/locale";
import { mapCategory } from "@/lib/places/queries";
import type { SupportedLocale } from "@/lib/constants";
import type { DogVisit } from "@/lib/visits/queries";
import type { VisitEditContext } from "@/components/dogs/monthly/types";

interface DogVisitListProps {
  visits: DogVisit[];
  locale: SupportedLocale;
  editContext: VisitEditContext;
}

/** 이 달 다녀온 곳. 최근 날짜부터. 비공개가 된 장소는 이름만 남긴다(설계서 §9-1). */
export default async function DogVisitList({ visits, locale, editContext }: DogVisitListProps) {
  const [t, tCategory] = await Promise.all([
    getTranslations({ locale, namespace: "dogs.monthly" }),
    getTranslations({ locale, namespace: "places.card.category" }),
  ]);
  const dayFormat = new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", timeZone: "UTC" });

  return (
    <section aria-labelledby={VISITS_HEADING_ID}>
      <h2 id={VISITS_HEADING_ID} tabIndex={-1} className="text-lg font-bold text-content outline-none">
        {t("visits", { count: visits.length })}
      </h2>
      {visits.length === 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p className="text-sm text-content-secondary">{t("visitsEmpty")}</p>
          <Link href="/places" className="text-sm font-semibold text-primary underline-offset-2 hover:underline">
            {t("findPlaces")}
          </Link>
        </div>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-card border border-border bg-surface">
          {visits.map((visit) => {
            const category = mapCategory(visit.category);
            const name = displayPlaceName(visit.place, locale).primary;
            const hasReview = visit.review.tags.length > 0 || visit.review.note !== null;
            const reviewStatus = !hasReview
              ? null
              : visit.review.hidden
                ? "hidden"
                : visit.review.published
                  ? "public"
                  : "private";
            return (
              <li key={visit.id} className="flex items-center gap-3 p-3">
                {visit.place.thumbnailUrl ? (
                  <PlaceThumb
                    category={category}
                    src={visit.place.thumbnailUrl}
                    alt=""
                    attribution={visit.place.imageAttribution}
                    className="size-20 shrink-0 rounded-lg"
                  />
                ) : (
                  <span className="grid size-20 shrink-0 place-items-center rounded-lg bg-surface-subtle" aria-hidden="true">
                    <CategoryIcon category={category} className="size-6 text-content-muted" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-content">
                    {visit.place.isPublic ? (
                      <Link href={`/places/${visit.place.id}`} className="underline-offset-2 hover:underline">
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                  </p>
                  <p className="text-sm text-content-secondary">
                    {tCategory(category)} · {dayFormat.format(toDateColumn(visit.visitedOn))}
                  </p>
                  {/* 후기 상태 — 상태 색을 쓰지 않는다(이웃 후기 설계서 §3-3). */}
                  {reviewStatus && (
                    <p className="text-xs text-content-secondary">{t(`reviewStatus.${reviewStatus}`)}</p>
                  )}
                </div>
                <VisitRowMenu
                  visit={{
                    id: visit.id,
                    placeId: visit.place.id,
                    placeName: name,
                    visitedOn: visit.visitedOn,
                    dogIds: visit.dogIds,
                    otherDogNames: visit.otherDogNames,
                    review: {
                      id: visit.id,
                      visitedOn: visit.visitedOn,
                      dogIds: visit.dogIds,
                      ...visit.review,
                    },
                  }}
                  editContext={editContext}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
