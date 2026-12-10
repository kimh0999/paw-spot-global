import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";

import PostDetailView from "@/components/channel/PostDetailView";
import Header from "@/components/Header";
import { getCurrentUser } from "@/lib/auth/current-user";
import { CHANNEL_ENABLED } from "@/lib/channel/constants";
import { getPost, listComments } from "@/lib/channel/queries";
import { isSupportedLocale } from "@/lib/i18n/locale";
import { getRegion } from "@/lib/regions/queries";
import { getViewerNickname } from "@/lib/reviews/queries";
import { noIndexMetadata } from "@/lib/seo/page-metadata";

interface Props {
  params: Promise<{ locale: string; id: string }>;
}

/** 이웃이 쓴 글은 검색에 싣지 않는다(K3) — 쓰는 사람이 예상하지 못한다. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!CHANNEL_ENABLED) return noIndexMetadata;
  const { locale } = await params;
  if (!isSupportedLocale(locale)) return noIndexMetadata;
  const t = await getTranslations({ locale, namespace: "channel" });
  return { ...noIndexMetadata, title: t("nav") };
}

/**
 * 글 상세(설계 §4-2). 스위치가 꺼져 있거나, 지운 글·남의 숨긴 글이면 404.
 * `(detail)` 그룹 — loading 경계가 없어야 404가 404로 나간다.
 */
export default async function ChannelPostPage({ params }: Props) {
  if (!CHANNEL_ENABLED) notFound();
  const { locale: rawLocale, id } = await params;
  const locale = isSupportedLocale(rawLocale) ? rawLocale : "en";

  const user = await getCurrentUser();
  const post = await getPost(id, user?.id ?? null, locale);
  if (!post) notFound();

  const [t, comments, region, viewerNickname] = await Promise.all([
    getTranslations({ locale, namespace: "channel" }),
    listComments(post.id, user?.id ?? null),
    getRegion(post.regionId, locale),
    user ? getViewerNickname(user.id) : null,
  ]);

  return (
    <>
      <Header />
      <PostDetailView
        post={post}
        comments={comments}
        viewer={user ? { nickname: viewerNickname } : null}
        now={new Date().toISOString()}
        description={region ? t("title", { region: region.label }) : t("titleNoRegion")}
      />
    </>
  );
}
