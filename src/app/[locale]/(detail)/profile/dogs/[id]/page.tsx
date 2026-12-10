import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";

import Header from "@/components/Header";
import DogVisitList from "@/components/dogs/monthly/DogVisitList";
import FirstStamps from "@/components/dogs/monthly/FirstStamps";
import DogGuidesSection from "@/components/guides/DogGuidesSection";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/auth/current-user";
import { todayInServiceZone, toDateColumn } from "@/lib/dates/service-day";
import { formatDogAge, type Translate } from "@/lib/dogs/age-label";
import { formatDogBreed } from "@/lib/dogs/breeds";
import {
  describeDogAge,
  earliestMonth,
  monthView,
  parseMonthParam,
  shiftMonth,
} from "@/lib/dogs/monthly";
import { getOwnedDog, getUserDogs } from "@/lib/dogs/queries";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { getViewerNickname } from "@/lib/reviews/queries";
import { noIndexMetadata } from "@/lib/seo/page-metadata";
import { listDogVisits } from "@/lib/visits/queries";

interface DogMonthlyPageProps {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

// loading.tsx 경계 밖((detail) 그룹)에 둔다 — 안에 있으면 notFound()가 404 대신 200으로 나간다.
/** 개인 기록 화면. 검색에 뜰 이유가 없다. */
export const metadata = noIndexMetadata;

/**
 * "이번 달 {이름}" — 반려견별 기록 화면(설계서 반려견-성장-기록 §9).
 * 본인 반려견만 열린다. 남의 반려견과 없는 id는 같은 404다.
 */
export default async function DogMonthlyPage({ params, searchParams }: DogMonthlyPageProps) {
  const [{ locale: rawLocale, id }, query] = await Promise.all([params, searchParams]);
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";

  // 로그인 뒤에도 보던 달로 돌아오게 한다. 형식만 거르고 범위는 아래 parseMonthParam이 정한다.
  const monthQuery = typeof query.month === "string" && /^\d{4}-\d{2}$/.test(query.month) ? `?month=${query.month}` : "";
  const user = await requireUser(locale, `/${locale}/profile/dogs/${id}${monthQuery}`);
  const dog = await getOwnedDog(user.id, id);
  if (!dog) notFound();

  const [t, tDogs, visits, myDogs, nickname] = await Promise.all([
    getTranslations({ locale, namespace: "dogs.monthly" }),
    getTranslations({ locale, namespace: "dogs" }),
    listDogVisits(user.id, dog.id),
    getUserDogs(user.id),
    getViewerNickname(user.id),
  ]);

  const today = todayInServiceZone(new Date());
  const thisMonth = today.slice(0, 7);
  const firstMonth = earliestMonth(visits);
  const month = parseMonthParam(query.month, today, firstMonth);
  const view = monthView(visits, month);

  const monthLabel = new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", timeZone: "UTC" }).format(
    toDateColumn(`${month}-01`),
  );
  const isThisMonth = month === thisMonth;
  const hasPrev = firstMonth !== null && month > firstMonth;
  const prevMonth = shiftMonth(month, -1);
  const nextMonth = shiftMonth(month, 1);

  const age = describeDogAge(dog, today);
  const sizeLabel = tDogs(`form.sizeOptions.${dog.size.toLowerCase()}`);
  const breedLabel = formatDogBreed(dog, locale);
  const profileLine = [sizeLabel, breedLabel, age ? formatDogAge(age, tDogs as Translate) : null]
    .filter(Boolean)
    .join(" · ");

  const monthHref = (target: string) =>
    target === thisMonth ? `/profile/dogs/${dog.id}` : `/profile/dogs/${dog.id}?month=${target}`;
  const navLinkClass =
    "inline-flex size-11 items-center justify-center rounded-lg text-content-secondary outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <>
      <Header />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-2xl space-y-8 px-4 py-8 sm:px-6">
        <div>
          <Link
            href="/profile/dogs"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-content-secondary hover:text-content"
          >
            <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
            {t("back")}
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-content">{dog.name}</h1>
          {profileLine && <p className="mt-1 text-sm text-content-secondary">{profileLine}</p>}
        </div>

        <DogGuidesSection
          dog={dog}
          user={user}
          locale={locale}
          today={today}
          expanded={query.guides === "all"}
          preservedQuery={monthQuery.slice(1)}
        />

        <nav aria-label={t("monthNav")} className="flex items-center justify-between gap-2">
          {hasPrev ? (
            <Link href={monthHref(prevMonth)} className={navLinkClass} aria-label={t("prevMonth")}>
              <ChevronLeft className="size-5" aria-hidden="true" />
            </Link>
          ) : (
            <span className="size-11" aria-hidden="true" />
          )}
          <p className="text-base font-bold text-content">
            {isThisMonth ? t("titleThisMonth", { name: dog.name }) : t("titleMonth", { month: monthLabel, name: dog.name })}
          </p>
          {isThisMonth ? (
            <span className="size-11" aria-hidden="true" />
          ) : (
            <Link href={monthHref(nextMonth)} className={navLinkClass} aria-label={t("nextMonth")}>
              <ChevronRight className="size-5" aria-hidden="true" />
            </Link>
          )}
        </nav>

        <FirstStamps
          firsts={view.firsts}
          title={isThisMonth ? t("firsts") : t("firstsMonth", { month: monthLabel })}
          emptyText={isThisMonth ? t("firstsEmpty") : t("firstsEmptyMonth", { month: monthLabel })}
          locale={locale}
        />
        <DogVisitList
          visits={view.visits}
          locale={locale}
          editContext={{
            dogs: myDogs.map((myDog) => ({ id: myDog.id, name: myDog.name })),
            currentDog: { id: dog.id, name: dog.name },
            month,
            today,
            nickname,
          }}
        />
      </main>
    </>
  );
}
