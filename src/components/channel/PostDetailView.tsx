import { useTranslations } from "next-intl";
import { ChevronLeft } from "lucide-react";

import CommentForm from "@/components/channel/CommentForm";
import ContentMenu from "@/components/channel/ContentMenu";
import PostItem from "@/components/channel/PostItem";
import PostMeta from "@/components/channel/PostMeta";
import type { ChannelViewer } from "@/components/channel/types";
import { Link } from "@/i18n/navigation";
import type { ChannelComment, FeedPost } from "@/lib/channel/queries";

interface PostDetailViewProps {
  post: FeedPost;
  comments: ChannelComment[];
  viewer: ChannelViewer | null;
  now: string;
  /** 고치기 창 설명줄(지역 이야기 제목). */
  description: string;
}

/** 글 상세 + 댓글(설계 §4-2). 숨긴 글은 작성자만 열리고 댓글을 달 수 없다. */
export default function PostDetailView({ post, comments, viewer, now, description }: PostDetailViewProps) {
  const t = useTranslations("channel");

  return (
    <main id="main-content" tabIndex={-1} className="bg-surface-page pb-16">
      <div className="mx-auto max-w-[720px] px-4 py-5 sm:px-6">
        <Link
          href="/channel"
          className="inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold text-content-secondary outline-none hover:text-content focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronLeft size={16} strokeWidth={1.75} aria-hidden="true" />
          {t("back")}
        </Link>

        <div className="mt-2 rounded-card border border-border bg-surface px-5">
          <PostItem post={post} viewer={viewer} mode="detail" now={now} description={description} />

          <section aria-labelledby="comments-title" className="border-t border-border py-5">
            <h2 id="comments-title" className="text-lg font-bold text-content">
              {t("comments.title")} {comments.length > 0 && <span className="text-content-secondary">{comments.length}</span>}
            </h2>
            {comments.length === 0 ? (
              <p className="mt-3 text-sm text-content-muted">{t("comments.empty")}</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {comments.map((comment) => (
                  <li key={comment.id} className="space-y-1 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <PostMeta
                        nickname={comment.nickname}
                        isOperator={comment.isOperator}
                        createdAt={comment.createdAt}
                        now={now}
                      />
                      <ContentMenu
                        target={{ kind: "comment", id: comment.id, nickname: comment.nickname, isMine: comment.isMine }}
                        viewer={viewer}
                        description={description}
                      />
                    </div>
                    <p className="whitespace-pre-line break-words text-sm text-content">{comment.body}</p>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4">
              {post.hiddenByAdmin ? (
                <p className="text-sm text-content-muted">{t("comments.hiddenNoComments")}</p>
              ) : (
                <CommentForm postId={post.id} viewer={viewer} />
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
