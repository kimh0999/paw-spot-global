import { getTranslations } from "next-intl/server";

import CategoryIcon from "@/components/places/CategoryIcon";
import { Link } from "@/i18n/navigation";
import { toDateColumn } from "@/lib/dates/service-day";
import type { MonthView, StampCategory } from "@/lib/dogs/monthly";
import type { SupportedLocale } from "@/lib/constants";
import { displayPlaceName } from "@/lib/i18n/locale";
import { mapCategory } from "@/lib/places/queries";
import type { DogVisit } from "@/lib/visits/queries";

interface FirstStampsProps {
  firsts: MonthView<DogVisit>["firsts"];
  title: string;
  /** 빈 상태 문구도 제목처럼 보는 달을 따른다. */
  emptyText: string;
  locale: SupportedLocale;
}

const STAMP_LABEL_KEY: Record<StampCategory, string> = {
  CAFE: "cafe",
  RESTAURANT: "restaurant",
  TRAVEL: "travel",
};

/** 이 달에 생긴 "처음" 도장(설계서 §9-1). 아이콘은 장식이고 뜻은 글자가 나른다. */
export default async function FirstStamps({ firsts, title, emptyText, locale }: FirstStampsProps) {
  const t = await getTranslations({ locale, namespace: "dogs.monthly" });
  const dayFormat = new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", timeZone: "UTC" });

  return (
    <section aria-labelledby="first-stamps-title">
      <h2 id="first-stamps-title" className="text-lg font-bold text-content">
        {title}
      </h2>
      {firsts.length === 0 ? (
        <p className="mt-2 text-sm text-content-secondary">{emptyText}</p>
      ) : (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {firsts.map(({ category, visit }) => {
            const name = displayPlaceName(visit.place, locale).primary;
            return (
              <li key={category} className="flex items-center gap-3 rounded-card bg-primary-soft p-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-surface" aria-hidden="true">
                  <CategoryIcon category={mapCategory(category)} className="size-5 text-primary" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-primary">
                    {t(`stamp.${STAMP_LABEL_KEY[category]}`)}
                  </span>
                  <span className="block truncate text-sm text-content">
                    {visit.place.isPublic ? (
                      <Link href={`/places/${visit.place.id}`} className="underline-offset-2 hover:underline">
                        {name}
                      </Link>
                    ) : (
                      name
                    )}
                    <span className="text-content-secondary"> · {dayFormat.format(toDateColumn(visit.visitedOn))}</span>
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
