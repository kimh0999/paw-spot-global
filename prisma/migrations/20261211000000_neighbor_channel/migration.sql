-- 동네 이야기(채널, Phase 3) — docs/02-design/동네-반려인-채널.design.md §5.
-- **추가만 한다.** 새 테이블 3개(Post·Comment·ChannelReport)와 타입 1개(PostKind). 기존 테이블의 열·데이터는 바꾸지 않는다.
-- 신고 사유 타입은 후기 신고의 "ReviewReportReason"을 같이 쓴다.
--
-- Prisma 스키마에 없는 것(마이그레이션 diff에서 걸러 낼 것 — 이 저장소는 migrate dev가 아니라 SQL 직접 작성 + migrate deploy):
--   Post_body_length · Post_findCard_shape · Comment_body_length · ChannelReport_one_target CHECK,
--   ChannelReport_postId_reporterId_key · ChannelReport_commentId_reporterId_key 부분 유일 인덱스.
--
-- 되돌리기: DROP TABLE "ChannelReport"; DROP TABLE "Comment"; DROP TABLE "Post"; DROP TYPE "PostKind";

CREATE TYPE "PostKind" AS ENUM ('QUESTION', 'INFO', 'SHOWOFF');

CREATE TABLE "Post" (
  "id" TEXT NOT NULL,
  "regionId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "kind" "PostKind" NOT NULL,
  "body" TEXT NOT NULL,
  "placeId" TEXT,
  "findCard" JSONB,
  "editedAt" TIMESTAMP(3),
  "hiddenAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Post_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Post_body_length" CHECK (char_length("body") BETWEEN 1 AND 1000),
  -- 카드는 질문 글에만, 모양은 객체.
  CONSTRAINT "Post_findCard_shape" CHECK (
    "findCard" IS NULL OR ("kind" = 'QUESTION' AND jsonb_typeof("findCard") = 'object')
  )
);
CREATE INDEX "Post_regionId_createdAt_id_idx" ON "Post" ("regionId", "createdAt" DESC, "id");
CREATE INDEX "Post_placeId_idx" ON "Post" ("placeId");
CREATE INDEX "Post_authorId_createdAt_idx" ON "Post" ("authorId", "createdAt");
CREATE INDEX "Post_deletedAt_idx" ON "Post" ("deletedAt");
ALTER TABLE "Post" ADD CONSTRAINT "Post_regionId_fkey"
  FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Post" ADD CONSTRAINT "Post_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Post" ADD CONSTRAINT "Post_placeId_fkey"
  FOREIGN KEY ("placeId") REFERENCES "Place"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "Comment" (
  "id" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "authorId" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "hiddenAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Comment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Comment_body_length" CHECK (char_length("body") BETWEEN 1 AND 500)
);
CREATE INDEX "Comment_postId_createdAt_idx" ON "Comment" ("postId", "createdAt");
CREATE INDEX "Comment_authorId_createdAt_idx" ON "Comment" ("authorId", "createdAt");
CREATE INDEX "Comment_deletedAt_idx" ON "Comment" ("deletedAt");
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_authorId_fkey"
  FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 사유 타입은 후기 신고의 "ReviewReportReason"을 같이 쓴다(새 타입을 만들지 않는다).
CREATE TABLE "ChannelReport" (
  "id" TEXT NOT NULL,
  "postId" TEXT,
  "commentId" TEXT,
  "reporterId" TEXT NOT NULL,
  "reason" "ReviewReportReason" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  CONSTRAINT "ChannelReport_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ChannelReport_one_target" CHECK (num_nonnulls("postId", "commentId") = 1)
);
CREATE UNIQUE INDEX "ChannelReport_postId_reporterId_key"
  ON "ChannelReport" ("postId", "reporterId") WHERE "postId" IS NOT NULL;
CREATE UNIQUE INDEX "ChannelReport_commentId_reporterId_key"
  ON "ChannelReport" ("commentId", "reporterId") WHERE "commentId" IS NOT NULL;
CREATE INDEX "ChannelReport_resolvedAt_createdAt_idx" ON "ChannelReport" ("resolvedAt", "createdAt");
CREATE INDEX "ChannelReport_postId_idx" ON "ChannelReport" ("postId");
CREATE INDEX "ChannelReport_commentId_idx" ON "ChannelReport" ("commentId");
ALTER TABLE "ChannelReport" ADD CONSTRAINT "ChannelReport_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChannelReport" ADD CONSTRAINT "ChannelReport_commentId_fkey"
  FOREIGN KEY ("commentId") REFERENCES "Comment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ChannelReport" ADD CONSTRAINT "ChannelReport_reporterId_fkey"
  FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
