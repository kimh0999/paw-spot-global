import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import ChannelFeedView, { type ChannelRegionState } from "@/components/channel/ChannelFeedView";
import Header from "@/components/Header";
import ChooseRegionButton from "@/components/search/ChooseRegionButton";
import { getCurrentUser } from "@/lib/auth/current-user";
import { CHANNEL_ENABLED } from "@/lib/channel/constants";
import { getChannelPlace, listFeed } from "@/lib/channel/queries";
import { resolveChannelRegion } from "@/lib/channel/region";
import { formatFeedCursor, parseFeedCursor, parsePostKindFilter } from "@/lib/channel/validation";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { getViewerNickname } from "@/lib/reviews/queries";
import { noIndexMetadata } from "@/lib/seo/page-metadata";

interface Props {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function single(value: string | string[] | undefined): string | null {
  return typeof value === "string" ? value : null;
}

/** 이웃 글은 검색에 싣지 않는다(K3). 꺼져 있으면 metadata도 없는 페이지와 같다. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!CHANNEL_ENABLED) return noIndexMetadata;
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return noIndexMetadata;
  const t = await getTranslations({ locale, namespace: "channel" });
  return { ...noIndexMetadata, title: t("nav") };
}

/**
 * 동네 이야기 피드(설계 §3·§4-1). **스위치가 꺼져 있으면 404**다.
 * `(detail)` 그룹에 둔다 — `(public)/loading.tsx` 아래면 스트리밍이 200을 먼저 보내 404가 되지 않는다.
 */
export default async function ChannelFeedPage({ params, searchParams }: Props) {
  if (!CHANNEL_ENABLED) notFound();
  const { locale: rawLocale } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";
  const query = await searchParams;

  const user = await getCurrentUser();
  const [t, { region, canChooseRegion }, viewerNickname] = await Promise.all([
    getTranslations({ locale, namespace: "channel" }),
    resolveChannelRegion(user?.id ?? null, locale),
    user ? getViewerNickname(user.id) : null,
  ]);

  const kind = parsePostKindFilter(single(query.kind));
  const placeId = single(query.place);
  const placeFilter = placeId ? await getChannelPlace(placeId, locale) : null;
  const before = parseFeedCursor(single(query.before));

  const { posts, nextCursor } =
    region || placeFilter
      ? await listFeed({ regionId: region?.id ?? null, placeId: placeFilter?.id ?? null, kind, before, viewerId: user?.id ?? null, locale })
      : { posts: [], nextCursor: null };

  // 장소로 거르면 지역 없이도 읽을 수 있다. 글쓰기는 지역이 정해져야 한다(글은 지역에 속한다).
  let regionState: ChannelRegionState = "ready";
  if (!region) regionState = placeFilter ? "browseOnly" : "missing";

  const moreParams = new URLSearchParams();
  if (kind) moreParams.set("kind", kind);
  if (placeFilter) moreParams.set("place", placeFilter.id);
  if (nextCursor) moreParams.set("before", formatFeedCursor(nextCursor));

  return (
    <>
      <Header />
      <ChannelFeedView
        title={region ? t("title", { region: region.label }) : t("titleNoRegion")}
        posts={posts}
        moreHref={nextCursor ? `/channel?${moreParams.toString()}` : null}
        kind={kind}
        placeFilter={placeFilter}
        regionState={regionState}
        regionAction={
          canChooseRegion ? (
            <ChooseRegionButton regionOnly>{t(region ? "changeRegion" : "chooseRegionAction")}</ChooseRegionButton>
          ) : null
        }
        viewer={user ? { nickname: viewerNickname } : null}
        now={new Date().toISOString()}
      />
    </>
  );
}
