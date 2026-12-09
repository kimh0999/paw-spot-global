import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import type { CurrentUser } from "@/lib/auth/current-user";
import type { SupportedLocale } from "@/lib/constants";
import type { DogSummary } from "@/lib/dogs/queries";
import { getGuideRegion } from "@/lib/guides/guide-region";
import { getMatchedGuides } from "@/lib/guides/queries";
import DogGuideList from "./DogGuideList";

/** 반려견 화면에서 처음 보이는 글 수(계획 §3). */
export const DOG_GUIDES_PREVIEW_COUNT = 3;

interface DogGuidesSectionProps {
  dog: DogSummary;
  user: CurrentUser;
  locale: SupportedLocale;
  today: string;
  /** `?guides=all`로 전체를 펼쳤는가. */
  expanded: boolean;
  /** 펼치기·접기 링크가 지킬 나머지 쿼리(보던 달 등). 앞의 `?` 없이. */
  preservedQuery: string;
}

/** 반려견 화면의 맞춤 안내. 맞는 글이 없으면 아무것도 그리지 않는다. */
export default async function DogGuidesSection({
  dog,
  user,
  locale,
  today,
  expanded,
  preservedQuery,
}: DogGuidesSectionProps) {
  const region = await getGuideRegion(user, locale);
  const matched = await getMatchedGuides(dog, region?.id ?? null, today);
  if (matched.length === 0) return null;

  const t = await getTranslations({ locale, namespace: "guides.list" });
  const canExpand = matched.length > DOG_GUIDES_PREVIEW_COUNT;
  const basePath = `/profile/dogs/${dog.id}`;
  const withQuery = (extra: string) => {
    const query = [preservedQuery, extra].filter(Boolean).join("&");
    return `${basePath}${query ? `?${query}` : ""}#guides`;
  };
  function getFooterLink() {
    if (!canExpand) return null;
    if (expanded) return { href: withQuery(""), kind: "seeLess" as const };
    return { href: withQuery("guides=all"), kind: "seeAll" as const };
  }
  const footerLink = getFooterLink();

  return (
    <div className="space-y-2">
      <DogGuideList
        dogName={dog.name}
        items={expanded ? matched : matched.slice(0, DOG_GUIDES_PREVIEW_COUNT)}
        totalCount={matched.length}
        locale={locale}
        today={today}
        regionLabel={region?.label ?? null}
        footerLink={footerLink}
      />
      {/* 생일이 없으면 나이·생일 안내가 빠진다(계획 §2). 어디서 넣는지 알려 준다. */}
      {!dog.birthDate && (
        <p className="text-xs text-content-secondary">
          {t("birthdayHint")}{" "}
          <Link href="/profile/dogs" className="underline underline-offset-2">
            {t("birthdayHintLink")}
          </Link>
        </p>
      )}
    </div>
  );
}
