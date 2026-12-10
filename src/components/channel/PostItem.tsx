import { useTranslations } from "next-intl";
import { MapPin, MessageCircle } from "lucide-react";

import ContentMenu from "@/components/channel/ContentMenu";
import FindCardLink from "@/components/channel/FindCardLink";
import PostMeta from "@/components/channel/PostMeta";
import type { ChannelViewer } from "@/components/channel/types";
import { Link } from "@/i18n/navigation";
import type { FeedPost } from "@/lib/channel/queries";
import { cn } from "@/lib/utils";

interface PostItemProps {
  post: FeedPost;
  viewer: ChannelViewer | null;
  /** `feed`: 본문 3줄 + 상세 링크 · 댓글 수. `detail`: 본문 전체. */
  mode: "feed" | "detail";
  now: string;
  /** 고치기 창 설명줄. */
  description: string;
}

/**
 * 글 한 개(설계 §4-1·§4-2). 행 전체를 링크로 만들지 않는다 — 카드·장소·메뉴가 행 안에 있어서.
 * 본문은 서식 없는 글(`whitespace-pre-line`), 링크로 바꾸지 않는다.
 */
export default function PostItem({ post, viewer, mode, now, description }: PostItemProps) {
  const t = useTranslations("channel");
  const isFeed = mode === "feed";

  const body = (
    <p className={cn("whitespace-pre-line break-words text-base text-content", isFeed && "line-clamp-3")}>{post.body}</p>
  );

  return (
    <article className="space-y-3 py-5">
      <div className="flex items-center justify-between gap-2">
        <PostMeta
          nickname={post.nickname}
          isOperator={post.isOperator}
          kind={post.kind}
          createdAt={post.createdAt}
          edited={post.edited}
          now={now}
        />
        <ContentMenu
          target={{ kind: "post", post, leaveAfterDelete: !isFeed }}
          viewer={viewer}
          description={description}
        />
      </div>

      {post.hiddenByAdmin && (
        <p className="rounded-lg bg-surface-subtle px-3 py-2 text-sm text-content-secondary">{t("hiddenNotice")}</p>
      )}

      {isFeed ? (
        <Link
          href={`/channel/${post.id}`}
          className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {body}
        </Link>
      ) : (
        body
      )}

      {post.findCard && <FindCardLink card={post.findCard} regionId={post.regionId} />}

      {post.place && (
        <Link
          href={`/places/${post.place.id}`}
          className="flex min-h-11 w-fit items-center gap-1 rounded-md text-sm font-semibold text-content outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MapPin size={16} strokeWidth={1.5} aria-hidden="true" />
          {post.place.name}
        </Link>
      )}

      {isFeed && (
        <Link
          href={`/channel/${post.id}`}
          className="flex min-h-11 w-fit items-center gap-1 rounded-md text-sm text-content-secondary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          <MessageCircle size={16} strokeWidth={1.5} aria-hidden="true" />
          {t("commentCount", { count: post.commentCount })}
        </Link>
      )}
    </article>
  );
}
