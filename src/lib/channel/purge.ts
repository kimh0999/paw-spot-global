import { purgeableCommentWhere, purgeCutoff } from "@/lib/channel/queries";
import { prisma } from "@/lib/db/prisma";

/**
 * 지운 지 30일이 지난 글·댓글을 실제로 지운다(C7a). 댓글 먼저, 그다음 글(신고는 Cascade).
 * 파기하는 글에 딸린 댓글은 지우지 않은 것도 함께 지운다 — Cascade에 맡기지 않고 직접 지워 수에 넣는다.
 * 개인정보처리방침 §3의 보관 기간을 지키는 경로다. 매일 자동 실행(`/api/cron/purge-channel`)과 관리자 버튼이 함께 쓴다.
 */
export async function purgeExpiredChannelContent(now: Date): Promise<{ posts: number; comments: number }> {
  const cutoff = purgeCutoff(now);
  const [comments, posts] = await prisma.$transaction([
    prisma.comment.deleteMany({ where: purgeableCommentWhere(cutoff) }),
    prisma.post.deleteMany({ where: { deletedAt: { lt: cutoff } } }),
  ]);
  return { posts: posts.count, comments: comments.count };
}
