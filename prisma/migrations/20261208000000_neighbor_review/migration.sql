-- 이웃 후기(Phase 2) — docs/02-design/이웃-후기.design.md §4.
-- **추가만 한다.** 기존 열·데이터는 바꾸지 않는다. 기존 행은 후기 없음·닉네임 없음으로 시작한다.
--
-- Prisma 스키마에 없는 것(마이그레이션 diff에서 걸러 낼 것):
--   User_nickname_shape CHECK, User_nickname_lower_key 함수 인덱스, PlaceVisit_review_shape CHECK.

-- 1) 닉네임: 2~12자 한글·영문·숫자·_, 대소문자 무시 유일.
ALTER TABLE "User" ADD COLUMN "nickname" TEXT;
ALTER TABLE "User" ADD CONSTRAINT "User_nickname_shape" CHECK (
  "nickname" IS NULL OR "nickname" ~ '^[가-힣A-Za-z0-9_]{2,12}$'
);
CREATE UNIQUE INDEX "User_nickname_lower_key" ON "User" (lower("nickname"));

-- 2) 방문 기록에 후기 열.
ALTER TABLE "PlaceVisit"
  ADD COLUMN "reviewNote" TEXT,
  ADD COLUMN "reviewTags" TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN "reviewPublishedAt" TIMESTAMP(3),
  ADD COLUMN "reviewHiddenAt" TIMESTAMP(3);
ALTER TABLE "PlaceVisit" ADD CONSTRAINT "PlaceVisit_review_shape" CHECK (
  ("reviewNote" IS NULL OR char_length("reviewNote") BETWEEN 1 AND 300)
  AND cardinality("reviewTags") <= 5
  -- 내용 없는 후기는 공개할 수 없다.
  AND ("reviewPublishedAt" IS NULL OR "reviewNote" IS NOT NULL OR cardinality("reviewTags") > 0)
);
CREATE INDEX "PlaceVisit_placeId_reviewPublishedAt_idx" ON "PlaceVisit" ("placeId", "reviewPublishedAt");

-- 3) 후기 신고.
CREATE TYPE "ReviewReportReason" AS ENUM ('SPAM', 'ABUSE', 'PRIVACY', 'OFF_TOPIC', 'OTHER');

CREATE TABLE "ReviewReport" (
  "id" TEXT NOT NULL,
  "visitId" TEXT NOT NULL,
  "reporterId" TEXT NOT NULL,
  "reason" "ReviewReportReason" NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),

  CONSTRAINT "ReviewReport_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ReviewReport_visitId_reporterId_key" ON "ReviewReport" ("visitId", "reporterId");
CREATE INDEX "ReviewReport_resolvedAt_createdAt_idx" ON "ReviewReport" ("resolvedAt", "createdAt");

ALTER TABLE "ReviewReport" ADD CONSTRAINT "ReviewReport_visitId_fkey"
  FOREIGN KEY ("visitId") REFERENCES "PlaceVisit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewReport" ADD CONSTRAINT "ReviewReport_reporterId_fkey"
  FOREIGN KEY ("reporterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
