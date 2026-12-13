import { useTranslations } from "next-intl";

import PostItem from "@/components/channel/PostItem";
import PostKindChips from "@/components/channel/PostKindChips";
import type { ChannelViewer } from "@/components/channel/types";
import WritePostButton from "@/components/channel/WritePostButton";
import { Link } from "@/i18n/navigation";
import type { PostKindValue } from "@/lib/channel/constants";
import type { ChannelPlace, FeedPost } from "@/lib/channel/queries";

/**
 * - `ready`: 지역이 정해졌다 — 지역 피드, 글쓰기 가능.
 * - `browseOnly`: 지역은 없지만 장소로 걸렀다 — 읽기만(글은 지역에 속하므로 쓰기는 막는다).
 * - `missing`: 지역이 둘 이상인데 아직 고르지 않았다 — 보여 줄 글이 없다.
 */
export type ChannelRegionState = "ready" | "browseOnly" | "missing";

interface ChannelFeedViewProps {
  title: string;
  posts: FeedPost[];
  /** 다음 묶음 주소(없으면 마지막 묶음). */
  moreHref: string | null;
  kind: PostKindValue | null;
  /** `?place=`로 거른 장소. */
  placeFilter: ChannelPlace | null;
  regionState: ChannelRegionState;
  /** `지역 고르기`·`지역 바꾸기` 버튼. 지역이 하나뿐이면 null(설계 §4-1). */
  regionAction: React.ReactNode;
  viewer: ChannelViewer | null;
  now: string;
}

/**
 * 동네 이야기 피드(설계 §4-1). 조회는 라우트가, 표현은 여기가 맡는다(임시 확인 페이지가 fixture로 그린다).
 * 빈 피드는 비어 있다고만 말한다 — 예시 글로 채우지 않는다(DESIGN §7).
 */
export default function ChannelFeedView({
  title,
  posts,
  moreHref,
  kind,
  placeFilter,
  regionState,
  regionAction,
  viewer,
  now,
}: ChannelFeedViewProps) {
  const t = useTranslations("channel");
  const needsRegion = regionState === "missing";

  return (
    <main id="main-content" tabIndex={-1} className="bg-surface-page pb-16">
      <div className="mx-auto max-w-[720px] px-4 py-5 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="break-keep text-2xl font-bold text-content sm:text-3xl">{title}</h1>
            <p className="mt-1 text-sm text-content-secondary">
              {t("subtitle")}
              {/* 장소로만 거른 화면에서도 지역을 고를 수 있게 — 장소 거르기를 풀지 않고 글쓰기를 열 수 있다. */}
              {!needsRegion && regionAction && <> · {regionAction}</>}
            </p>
          </div>
          {regionState === "ready" && <WritePostButton viewer={viewer} description={title} />}
        </div>

        {needsRegion ? (
          <p className="mt-8 rounded-card border border-border bg-surface p-8 text-center text-sm text-content-secondary">
            {t("chooseRegion")}
            {regionAction && <span className="mt-2 block">{regionAction}</span>}
          </p>
        ) : (
          <>
            {placeFilter ? (
              <p className="mt-5 flex flex-wrap items-center gap-x-2 text-sm text-content-secondary">
                {t("placeFilter", { place: placeFilter.name })}
                <Link
                  href="/channel"
                  className="inline-flex min-h-11 items-center font-semibold text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t("placeFilterClear")}
                </Link>
              </p>
            ) : (
              <div className="mt-5">
                <PostKindChips selected={kind} />
              </div>
            )}

            {posts.length === 0 ? (
              <p className="mt-8 rounded-card border border-border bg-surface p-8 text-center text-sm text-content-secondary">
                {kind ? t("emptyFiltered") : t("empty")}
              </p>
            ) : (
              <div className="mt-3 divide-y divide-border border-t border-border">
                {posts.map((post) => (
                  <PostItem key={post.id} post={post} viewer={viewer} mode="feed" now={now} description={title} />
                ))}
              </div>
            )}

            {moreHref && (
              <div className="mt-4 flex justify-center border-t border-border pt-4">
                <Link
                  href={moreHref}
                  className="inline-flex h-11 items-center rounded-lg px-4 text-sm font-semibold text-content outline-none hover:bg-surface-subtle focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t("more")}
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
