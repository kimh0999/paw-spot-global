import type { CurrentUser } from "@/lib/auth/current-user";
import type { SupportedLocale } from "@/lib/constants";
import { todayInServiceZone } from "@/lib/dates/service-day";
import { getGuideRegion } from "@/lib/guides/guide-region";
import { getDefaultGuideDog, getMatchedGuides, getVisibleGuides } from "@/lib/guides/queries";
import HomeGuideCard from "./HomeGuideCard";

interface HomeGuidesProps {
  user: CurrentUser | null;
  locale: SupportedLocale;
  className?: string;
}

/**
 * 홈의 맞춤 안내 자리. 대표 반려견(처음 등록한 반려견) 기준으로 센다.
 * **공개된 안내가 하나도 없으면 그리지 않는다** — 없는 안내를 약속하지 않는다.
 */
export default async function HomeGuides({ user, locale, className }: HomeGuidesProps) {
  const today = todayInServiceZone(new Date());
  const [dog, region] = await Promise.all([
    getDefaultGuideDog(user?.id),
    user ? getGuideRegion(user, locale) : Promise.resolve(null),
  ]);

  if (!dog) {
    const visible = await getVisibleGuides(today);
    if (visible.length === 0) return null;
    return (
      <div className={className}>
        <HomeGuideCard state={{ kind: "register" }} locale={locale} />
      </div>
    );
  }

  const matched = await getMatchedGuides(dog, region?.id ?? null, today);
  if (matched.length === 0) return null;
  return (
    <div className={className}>
      <HomeGuideCard
        state={{ kind: "dog", dogId: dog.id, dogName: dog.name, count: matched.length }}
        locale={locale}
      />
    </div>
  );
}
